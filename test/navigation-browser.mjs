import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { COURSES } from '../src/tracks/courses.mjs';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { buildTrackData } from '../src/tracks/track-data.js';
import {createNavigationCamera,navigationCamera,projectPoint,NAV_WIDTH,NAV_HEIGHT} from '../src/ui/navigation-route.mjs';
import * as T from '../three.module.js';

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
async function inspect(key,sport=false){
  const course=COURSES[key],cfg=createRaceConfig();
  configureCourse(cfg,course);
  const track=buildTrackData(course,cfg);
  const url=new URL(base);url.search=new URLSearchParams({full:['lake','alpine'].includes(key)?'0':'1',
    car:key==='alpine'?'puma':key==='lake'?'mclaren':'mazda6',track:key,engine:sport?'simcade':'arcade',
    mode:sport?'sport':'fun',time:'day',weather:'clear',mute:'1',blur:'1',lowfx:'0',demo:'0',items:'0'}).toString();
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
    await evalJs('__game.start()');
    await wait("__game.mode==='racing' && __game.navigation.frame?.marker");
    await wait('__game.time>3.5');
    await evalJs("__game.setCamera('cockpit');__game.autopilot(false)");
    if(!['alpine','lake'].includes(key)){
      assert.ok(await evalJs('__game.navigation.frame.visibleRivals>0'),'nearby rivals shown at the grid');
    }
    const at=key==='alpine'?205:Math.round(track.N*.12);
    let startPose;
    if(sport){
      const p=track.pos[at],yaw=track.yaw[at];
      startPose={position:{x:p.x,y:p.y+.5,z:p.z},quaternion:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}};
      await evalJs(`__game.resetSdkPose(${JSON.stringify(startPose)})`);
    }else await evalJs(`__game.warp(${(at+.2)/track.N})`);
    await sleep(650);
    const nav=await evalJs('__game.navigation');
    assert.equal(nav.overviewPoints,overview);
    assert.ok(nav.frame.marker.every(Number.isFinite));
    assert.deepEqual(nav.frame.window,[-52,280]);
    function checkFraming(frame) {
      const f=frame.framing;
      assert.ok(f.coverage[0]>.8||f.coverage[1]>.72,JSON.stringify(f));
      assert.ok(f.bounds[0]>=.064&&f.bounds[1]>=.049&&f.bounds[2]<=.936&&f.bounds[3]<=.841);
      assert.equal(frame.markerSnap,true);
      const cam=createNavigationCamera(),p=new T.Vector3();
      navigationCamera(track,frame.s,cam,frame.heading,course.width+5);
      track.trackPose(frame.s,0,p);p.y+=.2;
      const expected=projectPoint(p,cam);
      assert.ok(Math.hypot(expected[0]-frame.marker[0],expected[1]-frame.marker[1])<.1,'arrow on centerline');
      assert.ok(frame.marker[0]>0&&frame.marker[0]<NAV_WIDTH&&frame.marker[1]>0&&frame.marker[1]<NAV_HEIGHT);
    }
    checkFraming(nav.frame);
    assert.equal(nav.frame.terrain,true,nav.frame.terrainError);
    await shot(key+(sport?'-sport':'')+'-cockpit');
    if(!sport){
      await evalJs('__game.warp(.998);__game.setCamera("chase")');
      await sleep(550);
      const seam=await evalJs('__game.navigation.frame');
      assert.ok(seam.marker.every(Number.isFinite));checkFraming(seam);
      assert.ok(seam.s>track.length*.99);
      await shot(key+'-finish-chase');
      if(key==='alpine'){
        const bend=track.kAbs.indexOf(Math.max(...track.kAbs));
        await evalJs(`__game.warp(${(Math.max(0,bend-6)+.2)/track.N});__game.setCamera("cockpit")`);
        await sleep(550);checkFraming(await evalJs('__game.navigation.frame'));await shot('alpine-hairpin-cockpit');
      }
    }
    if(sport){
      const measure=async on=>{
        await evalJs(`__game.setNavigationEnabled(true);__game.resetSdkPose(${JSON.stringify(startPose)});__game.autopilot(true)`);
        await sleep(650);
        const result=await evalJs(`new Promise(resolve=>{
        __game.setNavigationEnabled(${on});let last=performance.now(),start=last,frames=[];
        requestAnimationFrame(function loop(now){frames.push(now-last);last=now;if(now-start<4000)requestAnimationFrame(loop);
        else{frames=frames.slice(2).sort((a,b)=>a-b);resolve({fps:Math.round(1000*frames.length/frames.reduce((a,b)=>a+b,0)),p95:frames[Math.floor(frames.length*.95)],p99:frames[Math.floor(frames.length*.99)]});}})
      })`,true);
        await evalJs('__game.autopilot(false)');
        return result;
      };
      // Alternate order to reduce warm-up bias. No screenshot/recording during timing.
      const off=await measure(false),on=await measure(true),on2=await measure(true),off2=await measure(false);
      await evalJs('__game.setNavigationEnabled(true)');
      if(key==='alpine'){
        const yaw=track.yaw[at]+.45;
        const r=track.right[at],position={x:startPose.position.x+r.x*4.4,y:startPose.position.y,z:startPose.position.z+r.z*4.4};
        await evalJs(`__game.setTimeScale(.1);__game.resetSdkPose(${JSON.stringify({...startPose,position,quaternion:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}})})`);
        await sleep(450);
        const drift=await evalJs('__game.navigation.frame');checkFraming(drift);
        assert.ok(Math.abs(await evalJs('__game.player.lat'))>2,'test must actually place car off-center');
        assert.ok(Math.abs(Math.atan2(Math.sin(drift.heading-track.yaw[at]),Math.cos(drift.heading-track.yaw[at])))<.25,'map follows route heading, not slide yaw');
        await shot('alpine-offset-heading');
      }
      report.push({key,sport,overview,nav,performance:{off,on,on2,off2}});
    }else report.push({key,sport,overview,nav});
    assert.equal(errors.length,0,errors.join('\n'));
    assert.deepEqual(await evalJs('__game.errors'),[]);
    console.log(JSON.stringify(report.at(-1)));
  } finally {ws.close();await fetch(api+'/json/close/'+tab.id).catch(()=>{});}
}
try{
  await waitDevtools();
  for(const key of keys)await inspect(key);
  if(process.env.OCTANE_NAV_SPORT==='1')for(const key of ['alpine','lake'])await inspect(key,true);
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2));
  console.log('Navigation checks complete:',output);
} finally {chrome.kill();await sleep(350);rmSync(profile,{recursive:true,force:true});}
