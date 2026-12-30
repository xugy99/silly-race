import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19795),api='http://127.0.0.1:'+port;
const shotDir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'cockpit-grip-shots-'));
const profile=mkdtempSync(join(tmpdir(),'cockpit-grip-browser-'));
mkdirSync(shotDir,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--window-size=960,540','--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding',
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
 const wait=async expr=>{for(let i=0;i<480;i++){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(250);}throw Error('Timeout '+expr+' state '+JSON.stringify(await ev("({err:document.getElementById('err')?.textContent,stage:document.getElementById('loadStep')?.textContent,mode:window.__game?.mode})")));};
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'jpeg',quality:88,fromSurface:true});writeFileSync(join(shotDir,name+'.jpg'),Buffer.from(r.result.data,'base64'));};
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:960,height:540,mobile:false,deviceScaleFactor:1});

 const base=new URL(process.env.OCTANE_URL||'http://127.0.0.1:8123/');
 const navigate=async params=>{
   errors=[];
   const url=new URL(base);
   url.search=params;
   await send('Page.navigate',{url:url.href});
   await wait('location.href==='+JSON.stringify(url.href)+' && document.readyState==="complete"');
 };
 for (const entry of (process.env.OCTANE_CARS||'cartoon:comet,cartoon:manta,cartoon:rose,cartoon:ember,cartoon:abyss,cartoon:star,cartoon:polo2009,cartoon:mazda6,cartoon:pelican,simulation:mclaren,simulation:puma,simulation:f1,simulation:ferrari,simulation:golf,simulation:mazda6,simulation:polo2009,simulation:polo,simulation:skoda,simulation:van,simulation:truck').split(',')) {
 const [edition,car]=entry.includes(':')?entry.split(':'):['simulation',entry];const label=edition+'-'+car;
 const params=new URLSearchParams({edition,car,track:'lake',mute:'1',demo:'0',grid:process.env.OCTANE_GRID||'1',laps:'1',lowfx:process.env.OCTANE_LOWFX||'1',engine:'simcade',mode:'simulation',time:'day',weather:'clear'});
 await navigate(params);await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.car===__game.vehicle.kind && !__game.menuPreview.loading");
 assert.equal(await ev('__game.vehicle.kind'),car);
 await ev('__game.start()');await wait("__game.mode==='racing'");await ev('__game.autopilot(false);__game.setCamera("cockpit")');
 const capture=async(stage)=>{await shot(label+'-'+stage);const state=await ev(`(()=>{const g=__game.vehicleGroup;g.updateMatrixWorld(true);const names=['Export_SteeringWheel','Export_Cockpit','Export_Body','Mazda6 steering wheel','Mazda6 left grip','Mazda6 right grip','Steering_Wheel','McLaren steering wheel','Rally steering wheel','Puma steering wheel',__game.vehicle.kind+' steering wheel'];return {speed:__game.speed,steer:__game.driverTelemetry?.assists?.effectiveSteerDeg,nodes:names.map(n=>{const x=g.getObjectByName(n);return x?[n,x.parent?.name,x.rotation.toArray(),x.position.toArray(),x.matrixWorld.toArray()]:null}).filter(Boolean),pose:g.userData.steeringGrip??null}})()`);console.log(label,stage,JSON.stringify(state)); assert.ok(state.pose,`${label}: missing steering grip diagnostics`);if(state.pose){assert.equal(state.pose.hands.length,2);assert.ok(state.pose.hands.every(h=>Number.isFinite(h.angle)&&Number.isFinite(h.rimError)));assert.ok(state.pose.hands.some(h=>h.release<.001&&h.rimError<.006),JSON.stringify(state.pose));if(state.pose.kind==='road')assert.ok(state.pose.hands.every(h=>Math.abs(h.angle)<86*Math.PI/180));}return state;};
 await sleep(800);const neutral=await capture('neutral');assert.ok(Math.abs(neutral.pose.wheelAngle)<.1,JSON.stringify(neutral.pose));
 const key=async(type,code,k)=>send('Input.dispatchKeyEvent',{type,key:code,code,windowsVirtualKeyCode:k});
 await key('keyDown','ArrowLeft',37); await sleep(900); const left=await capture('left');if(left.pose)assert.ok(Math.abs(left.pose.wheelAngle)>.10,JSON.stringify(left.pose)); await key('keyUp','ArrowLeft',37);
 await key('keyDown','ArrowRight',39);await sleep(1250);const right=await capture('right');if(right.pose){assert.ok(left.pose.wheelAngle*right.pose.wheelAngle<0,JSON.stringify(right.pose));if(['comet','manta','rose','ember','abyss','star','f1'].includes(car)){assert.ok([left,right].every(v=>Math.abs(v.pose.wheelAngle)>1.50&&Math.abs(v.pose.wheelAngle)<=1.65+1e-6),`${label}: F1 yoke lock mismatch`);}if(edition==='simulation'&&['mazda6','polo2009'].includes(car)){assert.ok(Math.abs(right.pose.wheelAngle)>2*Math.PI,JSON.stringify(right.pose));assert.ok(right.pose.hands.every(h=>h.release<.005&&h.rimError<.006),JSON.stringify(right.pose));}}if(process.env.OCTANE_HANDBRAKE==='1'&&['mazda6','polo2009','puma','polo','skoda'].includes(car)){
    const brake=type=>send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
    await brake('keyDown');await sleep(850);const pulled=await capture('handbrake-held');
    assert.ok(pulled.pose.hands[0].release<.001&&pulled.pose.hands[0].rimError<.006,JSON.stringify(pulled.pose));
    assert.ok(pulled.pose.hands[1].release>.7,JSON.stringify(pulled.pose));
    await brake('keyUp');await sleep(850);const released=await capture('handbrake-released');
    assert.ok(released.pose.hands.every(h=>h.release<.005&&h.rimError<.006),JSON.stringify(released.pose));
  }
  await key('keyUp','ArrowRight',39);await sleep(300);await key('keyDown','ArrowUp',38);await sleep(2200);await key('keyDown','ArrowLeft',37);await sleep(350);const moving=await capture('moving-left');assert.ok(moving.speed>1,`${label}: vehicle did not drive`);await key('keyUp','ArrowLeft',37);await key('keyUp','ArrowUp',38);assert.deepEqual(errors,[]);if(process.env.OCTANE_VERIFY_CHASE==='1'){await ev('__game.setCamera("chase")');await sleep(500);await shot(label+'-chase');if(car==='star')assert.ok(await ev("__game.vehicleGroup.getObjectByName('Star cockpit-only trim obstruction').visible"),'Star external trim restored');}console.log('COCKPIT PASS',label);
 }
 ws.close();
}finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
