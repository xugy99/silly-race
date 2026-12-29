import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19795),api='http://127.0.0.1:'+port;
const shotDir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'cartoon-race-shots-'));
const profile=mkdtempSync(join(tmpdir(),'cartoon-race-chrome-'));
mkdirSync(shotDir,{recursive:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding',
 ...(process.env.CARTOON_BENCH==='1'?['--disable-frame-rate-limit','--disable-gpu-vsync']:[]),
 '--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const roster=['comet','manta','rose','ember','abyss','star','polo2009','mazda6','pelican'];
const courses=(process.env.CARTOON_COURSES||'lake').split(',');
const hero=process.env.CARTOON_CAR||'comet',grid=Number(process.env.CARTOON_GRID||8);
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
 const wait=async expr=>{for(let i=0;i<480;i++){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(250);}throw Error('Timeout '+expr+' state '+JSON.stringify(await ev("({err:document.getElementById('err')?.textContent,stage:document.getElementById('loadStep')?.textContent,mode:window.__game?.mode})")));};
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(shotDir,name+'.png'),Buffer.from(r.result.data,'base64'));};
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,mobile:false,deviceScaleFactor:1});
 for(let j=0;j<courses.length;j++){
  const course=courses[j],car=hero==='rotate'?roster[j%roster.length]:hero;
  const url=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19794/index.html');
  url.search=new URLSearchParams({mute:'1',car,track:course,laps:'1',grid:String(grid),items:process.env.CARTOON_ITEMS||'1',lowfx:process.env.CARTOON_LOWFX||'0',demo:'0',engine:'simcade',mode:'simulation',weather:'rain'}).toString();
  errors=[];const start=performance.now();await send('Page.navigate',{url:url.toString()});
  await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
  await wait("__game.menuPreview?.course===__game.course && __game.menuPreview?.car===__game.vehicle.kind && !__game.menuPreview.loading");
  assert.equal(await ev('__game.vehicle.kind'),car);
  assert.deepEqual(await ev('__game.vehicleOptions'),roster);
  assert.equal(await ev('__game.engine'),'arcade');assert.equal(await ev('__game.settings.weather'),'clear');assert.equal(await ev('__game.settings.time'),'day');
  if(process.env.CARTOON_FINISH==='1'){
   assert.equal(grid,1,'Use CARTOON_GRID=1 for matched vehicle portraits');
   await wait('__game.menuPreview.placement');
   const setup=await ev('__game.menuPreview');
   await shot(car+'-menu');
   await ev('__game.start()');
   await wait("__game.mode==='racing' && document.getElementById('countnum').classList.contains('hidden')");
   const poses=[];
   async function portrait(label, fraction, camera){
    await ev(`__game.warp(${fraction});__game.setCamera('${camera}')`);
    await ev('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))');
    await shot(car+'-'+label);
    const pose=await ev(`({view:__game.cameraView,model:__game.vehicleGroup.matrixWorld.toArray(),
      speed:__game.speed,stats:__game.renderStats,mesh:__game.vehicleVisibleStats,buffer:__game.renderBuffer})`);
    assert.equal(pose.speed,0);
    poses.push(pose);
   }
   await portrait('chase',0,'chase');
   await portrait('close',.18,'close');
   await portrait('cockpit',.18,'cockpit');
   if(car==='comet'){
    await portrait('bend1',.29,'chase');
    await portrait('bend2',.65,'chase');
   }
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({car,course,setup,poses}));
   continue;
  }
  await shot(course+'-'+car+'-setup');
  if(car==='pelican'){
   await ev("document.getElementById('nativeGarage').click()");
   await wait("document.getElementById('menu').dataset.page==='garage'");
   await sleep(500);await shot(course+'-'+car+'-garage');
  }
  const garageMs=performance.now()-start;await ev('__game.start()');await wait("__game.mode==='racing'");
  await ev('__game.autopilot(true);__game.setCamera("chase")');
  await sleep(3500);await shot(course+'-'+car+'-race');
  assert.equal(await ev('__game.ai.length'),grid-1);
  if(grid===8){
   const lineup=await ev('[__game.vehicle.kind,...__game.ai.map(a=>a.kind)]');
   assert.equal(new Set(lineup).size,8);assert.ok(lineup.every(k=>roster.includes(k)));
  }
  const result=await ev('({vehicle:__game.vehicle,art:__game.vehicleArt,speed:__game.speed,settings:__game.settings,ai:__game.ai.map(a=>({kind:a.kind,art:a.art})),fps:__game.player.fps,stats:__game.vehicleVisibleStats,wheels:__game.vehicleWheelCount,pickups:__game.itemPickups})');
  assert.ok(result.speed>0);assert.equal(result.wheels,car==='pelican'?2:car==='star'?6:4);
  if(car==='pelican')assert.ok(await ev('Number.isFinite(__game.player.bike?.angle) && Math.abs(__game.player.bike.angle-.52)>1'));
  console.log('CARTOON_RACE_PASS',course,car,JSON.stringify({garageMs:Math.round(garageMs),...result}));
  if(process.env.CARTOON_COCKPIT==='1'){await ev('__game.setCamera("cockpit")');await sleep(800);await shot(course+'-'+car+'-cockpit');}
  if(process.env.CARTOON_LAP==='1'){
   await ev('__game.setCamera("chase")');
   // No screenshots while timing the remainder of the lap. These are
   // animation frame intervals, not a measurement of monitor refresh.
   const timing=await ev(`new Promise(resolve=>{
     const start=performance.now(),frames=[];
     let last;
     requestAnimationFrame(function sample(now){
       if(last)frames.push(now-last);
       last=now;
       if(__game.mode!=='finished'&&now-start<120000)return requestAnimationFrame(sample);
       frames.sort((a,b)=>a-b);
       resolve({fps:1000*frames.length/frames.reduce((a,b)=>a+b,0),frames:frames.length,
         p95:frames[Math.floor(frames.length*.95)],p99:frames[Math.floor(frames.length*.99)]});
     });
   })`);
   assert.equal(await ev('__game.lap'),1);
   await wait("__game.mode==='finished'&&!document.getElementById('results').classList.contains('hidden')");
   await shot(course+'-'+car+'-finish');
   console.log('CARTOON_LAP_PASS',course,car,await ev('__game.player.lapTimes'),timing);
  }
  assert.deepEqual(errors,[]);
 }
 console.log('CARTOON_BROWSER_OK',shotDir);ws.close();
}finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
