import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { COURSES } from '../src/tracks/courses.mjs';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { buildTrackData } from '../src/tracks/track-data.js';
import {projectCircuit,circuitPoint} from '../src/ui/minimap.js';

const base=process.env.OCTANE_URL||'http://127.0.0.1:8123/index.html';
const port=Number(process.env.OCTANE_DEBUG_PORT||19398);
const output=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'octane-navigation-'));
const keys=(process.env.OCTANE_NAV_TRACKS||Object.keys(COURSES).join(',')).split(',');
const profile=mkdtempSync(join(tmpdir(),'octane-navigation-chrome-'));
mkdirSync(output,{recursive:true});
const chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check',
  '--no-proxy-server','--enable-unsafe-swiftshader','--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
  '--window-size=1600,900', '--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const api='http://127.0.0.1:'+port;
const report=[];
async function waitDevtools(){
  for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)return;}catch{}await sleep(250);}
  throw Error('Chrome devtools unavailable');
}
async function inspect(key){
  const course=COURSES[key],cfg=createRaceConfig();
  configureCourse(cfg,course);
  const track=buildTrackData(course,cfg);
  const url=new URL(base);
  url.search=new URLSearchParams({car:'comet',track:key,grid:'8',laps:'3',mute:'1',blur:'1',
    lowfx:process.env.CARTOON_LOWFX||'0',items:'1'}).toString();
  const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+m.params.exceptionDetails.exception?.description);
  };
  function send(method,params={}){return new Promise((r,j)=>{const id=++seq;pending.set(id,m=>m.error?j(Error(m.error.message)):r(m.result));ws.send(JSON.stringify({id,method,params}));});}
  async function evalJs(expression,awaitPromise=false){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  }
  async function wait(expr,ms=90000){
    const end=Date.now()+ms;
    while(Date.now()<end){if(await evalJs(expr))return;await sleep(300);}
    throw Error(key+' timed out: '+expr+' '+JSON.stringify(errors));
  }
  async function shot(name){
    const r=await send('Page.captureScreenshot',{format:'png'});
    writeFileSync(join(output,name+'.png'),Buffer.from(r.data,'base64'));
  }
  try{
    await send('Runtime.enable');await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,mobile:false,deviceScaleFactor:1});
    await wait("window.__game?.mode==='menu' && !document.querySelector('#startbtn').disabled");
    assert.equal(await evalJs('__game.course'),key);
    const overview=await evalJs('__game.navigation.overviewPoints');
    assert.equal(overview,Math.ceil(track.N/6)); // garage and legacy instrument contract
    const points=projectCircuit(track);
    function checkFrame(frame){
      assert.equal(frame.loopPoints,track.N);
      assert.ok(Math.hypot(frame.finish[0]-points[0][0],frame.finish[1]-points[0][1])<1e-6);
      const expected=circuitPoint(points,track,frame.s);
      assert.ok(Math.hypot(frame.marker[0]-expected[0],frame.marker[1]-expected[1])<.01);
      assert.equal(frame.visibleRivals,7);
      assert.equal(new Set(frame.dots.map(d=>d.color)).size,7);
      for(const {x,y,s} of frame.dots){
        const [a,b]=circuitPoint(points,track,s);
        assert.ok(Math.hypot(x-a,y-b)<34);
        assert.ok(x>5&&x<187&&y>5&&y<123);
      }
    }
    await evalJs('__game.start()');
    await wait("__game.mode==='countdown' && document.getElementById('loading').classList.contains('hidden')");
    assert.equal(await evalJs('__game.ai.length'),7);
    checkFrame(await evalJs('__game.navigation.frame'));
    assert.equal(await evalJs('document.getElementById("navigationTerrain")'),null);
    await evalJs('__game.setTimeScale(4)');
    await wait("__game.mode==='racing'");
    await evalJs('__game.autopilot(true)');
    await wait('__game.speed>24');
    await evalJs('__game.setTimeScale(.1)');
    const nav=await evalJs('__game.navigation');
    assert.equal(nav.overviewPoints,overview);
    checkFrame(nav.frame);
    assert.deepEqual(await evalJs(`[lapval.textContent,gear.textContent===String(__game.player.gear),
      speed.textContent===String(Math.round(__game.speed*3.6)),shiftLights.childElementCount,
      itemHud.offsetWidth>0,!!document.getElementById('hint')?.offsetWidth,!!speedo.offsetWidth,
      assist.getBoundingClientRect().top>=raceStats.getBoundingClientRect().top&&
      assist.getBoundingClientRect().bottom<=raceStats.getBoundingClientRect().bottom]`),
      ['1/3',true,true,9,true,false,true,true]);
    await shot(key+'-chase');
    if(key==='lake'){
      for(const [width,height] of [[640,360],[844,390],[1600,900]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
        await evalJs('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))',true);
        const [screenBounds,...boxes]=await evalJs(`['screen','topleft','raceStats','minimap','speedo','itemHud','assist']
          .map(id=>document.getElementById(id).getBoundingClientRect().toJSON())`);
        for(const r of boxes){
          assert.ok(r.width>0&&r.height>0&&r.top>=screenBounds.top&&r.left>=screenBounds.left&&
            r.right<=screenBounds.right&&r.bottom<=screenBounds.bottom,JSON.stringify(r));
        }
        const [badge,stats,map,dial,items]=boxes;
        assert.ok(Math.max(badge.right,stats.right)<map.left&&items.right<dial.left);
        if(width<1600)await shot(key+'-chase-'+width);
      }
    }
    await evalJs('__game.setCamera("cockpit")');
    await sleep(350);
    checkFrame(await evalJs('__game.navigation.frame'));
    assert.equal(await evalJs('speedo.offsetWidth'),0);
    await shot(key+'-cockpit');
    await evalJs('__game.autopilot(false);__game.warp(.998);__game.setCamera("chase")');
    await wait('__game.navigation.frame.s>'+track.length*.99);
    const seam=await evalJs('__game.navigation.frame');
    checkFrame(seam);
    await shot(key+'-finish-chase');
    if(key==='alpine'){
      const bend=track.kAbs.indexOf(Math.max(...track.kAbs));
      await evalJs(`__game.warp(${(Math.max(0,bend-6)+.2)/track.N});__game.setCamera("cockpit")`);
      await sleep(550);checkFrame(await evalJs('__game.navigation.frame'));await shot('alpine-hairpin-cockpit');
    }
    const timing=[];
    if(process.env.OCTANE_NAV_PERF==='1'&&['lake','alpine'].includes(key)){
      // Alternate order to limit warm-up bias. Do not capture during measurement.
      for(const on of [false,true,true,false]){
        await evalJs(`__game.setNavigationEnabled(${on});__game.setCamera("chase");__game.warp(.18)`);
        await sleep(600);
        const sample=await evalJs(`new Promise(resolve=>{
          let start,last,frames=[];
          requestAnimationFrame(function loop(now){
            if(last)frames.push(now-last);else start=now;
            last=now;
            if(now-start<4000)return requestAnimationFrame(loop);
            frames.sort((a,b)=>a-b);
            resolve({fps:1000*frames.length/(now-start),p95:frames[Math.floor(frames.length*.95)],p99:frames[Math.floor(frames.length*.99)]});
          });
        })`,true);
        timing.push({on,...sample});
      }
      await evalJs('__game.setNavigationEnabled(true)');
    }
    report.push({key,overview,nav,timing});
    assert.equal(errors.length,0,errors.join('\n'));
    assert.deepEqual(await evalJs('__game.errors'),[]);
    console.log(JSON.stringify(report.at(-1)));
  } finally {ws.close();await fetch(api+'/json/close/'+tab.id).catch(()=>{});}
}
try{
  await waitDevtools();
  for(const key of keys)await inspect(key);
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2));
  console.log('Navigation checks complete:',output);
} finally {chrome.kill();await sleep(350);rmSync(profile,{recursive:true,force:true});}
