import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19795),api='http://127.0.0.1:'+port;
const shotDir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'edition-shots-'));
const profile=mkdtempSync(join(tmpdir(),'edition-browser-'));
mkdirSync(shotDir,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--window-size=960,540','--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
 '--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
 const tab=await(await fetch(api+'/json/new?about:blank',{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let n=0;const pending=new Map();let errors=[];
 ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
  // Three.js reports shader compile failures through console.error. They
  // can leave the scene running with invisible cars and no JS exception.
  if(m.method==='Runtime.consoleAPICalled' && m.params.type==='error'){
   errors.push(m.params.args.map(a=>a.value??a.description).join(' '));
  }
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!m.params.entry.url?.endsWith('favicon.ico'))errors.push(m.params.entry.text+' '+m.params.entry.url);
 };
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 // Observe Chrome's actual presentation clock. A ready loading label can
 // coexist with a stopped countdown when the renderer stops producing frames.
 const stateProbe=`(()=>{
   const gl=document.querySelector('canvas.game')?.getContext('webgl2');
   const info=gl?.getExtension('WEBGL_debug_renderer_info');
   return {err:document.getElementById('err')?.textContent,stage:document.getElementById('loadStep')?.textContent,
     loading:!document.getElementById('loading')?.classList.contains('hidden'),
     mode:window.__game?.mode,time:window.__game?.time,visibility:document.visibilityState,
     clock:document.timeline?.currentTime,render:window.__game?.renderStats,contextLost:gl?.isContextLost(),
     gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)};
 })()`;
 const wait=async (expr,seconds=120)=>{
   for(let i=0;i<seconds*4;i++){
     if(await ev(expr))return;
     if(errors.length)throw Error(errors.join('\n'));
     if(expr==="__game.mode==='racing'"&&[60,240].includes(i))console.log('Waiting for race',await ev(stateProbe));
     await sleep(250);
   }
   const state=await ev(stateProbe);
   console.error('Browser timeout',expr,state);
   await shot('timeout-'+(state.mode||'boot')).catch(()=>{});
   throw Error('Timeout '+expr+' state '+JSON.stringify(state));
 };
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'jpeg',quality:88,fromSurface:true});writeFileSync(join(shotDir,name+'.jpg'),Buffer.from(r.result.data,'base64'));};
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:960,height:540,mobile:false,deviceScaleFactor:1});

 const base=new URL(process.env.OCTANE_URL||'http://127.0.0.1:8123/');
 const navigate=async params=>{
   errors=[];
   const url=new URL(base);
   url.search=params;
   await send('Page.bringToFront');
   await send('Page.navigate',{url:url.href});
   await wait('location.href==='+JSON.stringify(url.href)+' && document.readyState==="complete"');
 };
 for(const query of ['mute=1&lowfx=1','edition=invalid&mute=1&lowfx=1']){
   await navigate(query);
   await wait('window.__game?.ready');
   assert.equal(await ev('__game.edition'),'cartoon');
   assert.equal(await ev('__game.vehicle.kind'),'comet');
 }
 for(const id of ['cartoon','simulation','modern']){
  const car=id==='simulation'?'mclaren':'comet';
  const params=new URLSearchParams({edition:id,mute:'1',car,track:'lake',laps:'1',grid:'3',items:'1',lowfx:'1',demo:'0',engine:'simcade',mode:'simulation',weather:'rain',server:'ws://127.0.0.1:8080/ws',p2p:'off',time:'day'});
  await navigate(params);
  await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
  await wait("__game.menuPreview?.course===__game.course && __game.menuPreview?.car===__game.vehicle.kind && !__game.menuPreview.loading");
  console.log(id,await ev('({edition:__game.edition,vehicle:__game.vehicle.kind,engine:__game.engine,settings:__game.settings,music:__game.music,errors:window.__errors})'));
  assert.equal(await ev('__game.vehicle.kind'),car);
  assert.equal(await ev('__game.music!==null'),id==='cartoon');
  assert.equal(await ev('__game.edition'),id);
  console.log('Before start',id,await ev(stateProbe));
  await ev('__game.start()');
  await wait("__game.mode==='racing'");
  await ev('__game.autopilot(true);__game.setCamera("chase")');
  await wait("__game.speed>4");
  await wait('__game.time>2');
  await shot(id);
  const state=await ev('({engine:__game.engine,settings:__game.settings,music:__game.music,options:__game.vehicleOptions,errors:window.__errors})');
  assert.equal(state.engine,id==='simulation'?'simcade':'arcade');
  assert.equal(state.settings.mode,id==='simulation'?'simulation':'fun');
  assert.equal(state.settings.weather,id==='simulation'?'rain':'clear');
  assert.equal(state.settings.time,'day');
  assert.equal(state.settings.gridSize,3);
  assert.equal(await ev('__game.ai.length'),2);
  assert.equal(state.settings.items,id!=='simulation');
  assert.equal(state.options.includes('mclaren'),id==='simulation');
  assert.equal(state.music===null,id!=='cartoon');
  assert.deepEqual(state.errors,[]);
  await send('Runtime.evaluate',{expression:"document.querySelector('.garageReturn').click()"});
  await wait("window.__game?.ready && __game.mode==='menu'");
  assert.equal(await ev('__game.edition'),id);
  const restored=new URL(await ev('location.href'));
  assert.equal(restored.pathname,base.pathname);
  for(const key of ['edition','car','track','weather','mode','p2p','server','engine']){
    assert.equal(restored.searchParams.get(key),params.get(key),key);
  }
  console.log('RACE AND GARAGE PASS',id,shotDir);
  assert.deepEqual(errors,[]);
 }
 if(process.env.OCTANE_MODERN_REVIEW==='1'){
   const {review}=await import('./modern-review.mjs');
   try{
     await review({ev,wait,navigate,send,shot,shotDir,stateProbe,check:()=>assert.deepEqual(errors,[])});
   }catch(error){
     await shot('review-failure').catch(()=>{});
     throw error;
   }
 }
 ws.close();
}finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
