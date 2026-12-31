import {spawn} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const port=Number(process.env.OCTANE_DEBUG_PORT||19488);
const captureURL=new URL(process.env.OCTANE_URL||'http://127.0.0.1:8123/index.html?full=1&car=f1&track=cape&mute=1&demo=0');
// Only Simulation plays the live opening film. The test's expected cast must
// be resolved under the same edition as the browser, not Node's Cartoon default.
captureURL.searchParams.set('edition','simulation');
captureURL.searchParams.set('cinemaCapture','1');
globalThis.location=captureURL;
const {tour,routes,reelSeconds,titleSeconds}=await import('../src/cinema/screenplay.mjs');
delete globalThis.location;
const url=captureURL.href;
const output=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'octane-cinematic-'));
const profile=mkdtempSync(join(tmpdir(),'octane-cinematic-browser-'));
mkdirSync(output,{recursive:true});
const record=process.env.OCTANE_FILM_RECORD==='1';
const automatic=process.env.OCTANE_FILM_DEFAULT==='1';
const chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server',
  '--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows','--window-size=1280,720','--remote-debugging-port='+port,
  '--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const api='http://127.0.0.1:'+port;
const frames=[],error=[];
let ws;
try{
  let tab;
  for(let i=0;i<100;i++){try{tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();if(tab.webSocketDebuggerUrl)break;}catch{}await sleep(200);}
  assert.ok(tab?.webSocketDebuggerUrl,'DevTools startup');
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let seq=0;const pending=new Map();
  function send(method,params={}){return new Promise((r,j)=>{const id=++seq;pending.set(id,m=>m.error?j(Error(m.error.message)):r(m.result));ws.send(JSON.stringify({id,method,params}));});}
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    if(m.method==='Runtime.exceptionThrown')error.push(m.params.exceptionDetails.text+' '+m.params.exceptionDetails.exception?.description);
    if(m.method==='Page.screencastFrame'){
      const {data,metadata,sessionId}=m.params;
      send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
      const name='frame-'+String(frames.length).padStart(5,'0')+'.jpg';
      writeFileSync(join(output,name),Buffer.from(data,'base64'));
      frames.push({name,time:metadata.timestamp*1000});
    }
  };
  async function evalJs(expression,awaitPromise=false){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  }
  async function wait(expr,ms=90000){
    const end=Date.now()+ms;
    while(Date.now()<end){if(await evalJs(expr))return;await sleep(300);}
    throw Error('Timed out: '+expr+' '+JSON.stringify(error));
  }
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,mobile:false,deviceScaleFactor:1});
  await wait(automatic?"window.__game?.mode==='demo'":"window.__game?.mode==='menu' && !document.querySelector('#startbtn').disabled");
  const before=await evalJs('[__game.vehicle.kind,__game.course,__game.settings]');
  if(record)await send('Page.startScreencast',{format:'jpeg',quality:78,maxWidth:1280,maxHeight:720,everyNthFrame:2});
  await evalJs(`(()=>{
    window.__filmTest={seen:{},start:Date.now(),first:null,final:null,holds:0,holdTimes:{},childErrors:[]};
    const state=window.__filmTest;
    let last=performance.now();
    function sample(now){
      const frame=document.querySelector('#movie.playing');
      const g=frame?.contentWindow?.__game,take=g?.cinema;
      const dt=Math.min(150,now-last);last=now;
      if(take){
        if(!state.first)state.first=Date.now();
        if(take.holding){state.holds+=dt;state.holdTimes[take.track]=(state.holdTimes[take.track]||0)+dt;}
        if(!take.done&&!take.holding){
          const actor=g.vehicle.kind===take.car?g.player:g.ai.find(p=>p.kind===take.car);
          const old=state.seen[take.index];
          const uses=actor?.special?.uses||actor?.uses||actor?.item?.uses||0;
          if(!old)state.seen[take.index]={track:take.track,car:take.car,rig:take.rig,start:Date.now(),
             art:g.vehicle.kind===take.car?g.vehicleArt:actor?.art||'procedural',last:Date.now(),used:false,maxSpeed:0,minRate:99,maxRate:0,beat:take.beat};
          const row=state.seen[take.index];
          row.last=Date.now();row.used=row.used||!!(take.fired&&uses);
          row.maxSpeed=Math.max(row.maxSpeed,actor?.speed||0);row.minRate=Math.min(row.minRate,take.rate);row.maxRate=Math.max(row.maxRate,take.rate);
          if(g.errors.length)state.childErrors.push(...g.errors);
        }
      }
      if(document.querySelector('#curtain.finale:not([hidden])')&&!state.final)state.final=Date.now();
      if(state.final&&__game.mode==='menu'&&!document.querySelector('iframe.chapter')){state.finish=Date.now();return;}
      if(Date.now()-state.start>160000){state.timeout=true;return;}
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
    if(!${automatic})document.getElementById('watchDemo').click();
  })()`);
  if(process.env.OCTANE_FILM_STILLS==='1'){
    for(const car of ['skoda','polo']){
      await wait(`window.__filmTest && Object.values(__filmTest.seen).some(s=>s.car==='${car}')`,90000);
      const frame=await send('Page.captureScreenshot',{format:'png'});
      writeFileSync(join(output,car+'.png'),Buffer.from(frame.data,'base64'));
    }
  }
  await wait('window.__filmTest?.finish||window.__filmTest?.timeout',170000);
  if(record)await send('Page.stopScreencast');
  const report=await evalJs('window.__filmTest');
  writeFileSync(join(output,'timeline.json'),JSON.stringify(report,null,2));
  writeFileSync(join(output,'frames.json'),JSON.stringify(frames));
  console.log('Film summary:',JSON.stringify({seconds:(report.final-report.first)/1000,loading:(report.first-report.start)/1000,holds:report.holds/1000,holdTimes:report.holdTimes,shots:Object.keys(report.seen).length,childErrors:report.childErrors.slice(0,5),frames:frames.length}));
  assert.ok(report.finish,'Film did not return to garage');
  const plan=routes.flatMap(key=>tour[key].map(shot=>({...shot,key})));
  assert.equal(Object.keys(report.seen).length,plan.length);
  for(const [i,s] of plan.entries()){
    const v=report.seen[i];
    assert.ok(v,'Missing shot '+i);
    assert.deepEqual([v.track,v.car,v.rig,v.used],[s.key,s.car,s.rig,!!s.action],'Shot '+i);
    if(['mclaren','puma','skoda','polo','mazda6'].includes(s.car))assert.equal(v.art,s.car,'Imported hero rendered');
    if(s.beat==='impact'){assert.equal(v.minRate,0,'Impact freeze not rendered');assert.ok(v.maxRate>s.rate);}
    if(s.beat==='slow')assert.ok(v.minRate<s.rate*.35,'Slow-motion ramp not rendered');
  }
  assert.deepEqual(report.childErrors,[]);
  assert.deepEqual(error,[]);
  assert.deepEqual(await evalJs('[__game.vehicle.kind,__game.course,__game.settings]'),before);
  // Verify the user can skip even while the next reel is loading.
  await evalJs("document.getElementById('watchDemo').click()");
  await wait("__game.mode==='demo'",3000);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait("__game.mode==='menu'&&!document.querySelector('iframe.chapter')",3000);
  assert.deepEqual(await evalJs('[__game.vehicle.kind,__game.course,__game.settings]'),before);
  console.log('All 36 cinematic shots, render errors, skip and garage restoration passed:',output);
  assert.ok(report.final-report.first>=reelSeconds*1000-1000);
  assert.ok(report.finish-report.first<(reelSeconds+titleSeconds)*1000+2800,'Playback exceeded the 30-second edit by more than 2.8 seconds');
  assert.ok(Math.max(...Object.values(report.seen).map(t=>t.last-t.start))<1900,'A visible take stalled longer than 1.9 seconds');
  console.log('Full cinematic timing passed:',output);
} finally {ws?.close();chrome.kill();await sleep(350);rmSync(profile,{recursive:true,force:true});}
