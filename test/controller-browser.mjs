import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19781),api='http://127.0.0.1:'+port;
const dir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'native-menu-shots-'));
const profile=mkdtempSync(join(tmpdir(),'native-menu-chrome-'));mkdirSync(dir,{recursive:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=960,540','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<60;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
 const target=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19780/index.html');target.search='?demo=0&mute=1&car=mclaren&track=lake&lowfx=1&laps=1&grid=1';
 const car=process.env.OCTANE_CAR||'mclaren',mode=process.env.OCTANE_MODE||'sport';target.searchParams.set('car',car);target.searchParams.set('mode',mode);
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(target),{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let n=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!m.params.entry.url?.endsWith('favicon.ico'))errors.push(m.params.entry.text+' '+m.params.entry.url);};
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 const wait=async expr=>{for(let i=0;i<360;i++){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(250);}throw Error('Timeout '+expr);};
 const click=id=>ev('document.getElementById('+JSON.stringify(id)+').click()');
 const choose=(id,value)=>ev("(()=>{const e=document.getElementById("+JSON.stringify(id)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change'));})()");
 const key=async(code,k)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:code,code,windowsVirtualKeyCode:k});await send('Input.dispatchKeyEvent',{type:'keyUp',key:code,code,windowsVirtualKeyCode:k});};
 const shot=async name=>{await sleep(300);const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(dir,name+'.png'),Buffer.from(r.result.data,'base64'));console.log(name);};
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:960,height:540,mobile:false,deviceScaleFactor:1});
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.course==='lake' && __game.menuPreview?.car===__game.vehicle.kind && !__game.menuPreview.loading");
 await ev("window.virtualPad={connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[virtualPad]});");
 if(process.env.OCTANE_RAW_BETOP==='1')await ev(`Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
   const p=virtualPad, buttonOrder=[12,13,14,15,9,8,10,11,4,5,null,0,1,2,3];
   return [{id:'045e-028e-[BETOP (GAME FOR WINDOWS)]',index:0,mapping:'',connected:true,
     buttons:buttonOrder.map(i=>i===null?{value:0,pressed:false}:p.buttons[i]),
     axes:[p.axes[0],-p.axes[1],0,0,2*p.buttons[6].value-1,2*p.buttons[7].value-1]}];
 }})`);

 async function tap(n){
   await ev(`virtualPad.buttons[${n}]={pressed:true,value:1}`);await sleep(180);
   await ev(`virtualPad.buttons[${n}]={pressed:false,value:0}`);await sleep(180);
 }
 const page=(name)=>wait(`document.getElementById('menu').dataset.page==='${name}'`);
 await tap(4);await page('options');
 await tap(13);await tap(15);
 assert.equal(await ev("document.activeElement.id"),'nativeAssist');
 assert.equal(await ev("document.getElementById('nativeAssist').value"),'on');
 await tap(15);assert.equal(await ev("document.getElementById('nativeAssist').value"),'off');
 await tap(5);await page('graphics');await tap(13);assert.equal(await ev("document.activeElement.id"),'nativeScale');
 await tap(15);await tap(1);await page('options');await tap(1);await page('setup');
 await tap(5);await page('garage');await tap(1);await page('setup');
 await tap(0);await page('event');
 for(let i=0;i<36&&await ev('document.activeElement.id')!=='startbtn';i++)await tap(13);
 assert.equal(await ev("document.activeElement.id"),'startbtn');
 await tap(0);await wait("__game.mode==='racing'");
 const assist=await ev('__game.player.assist');await tap(14);assert.notEqual(await ev('__game.player.assist'),assist);await tap(14);
 if(process.env.OCTANE_DRIVE_ONLY==='1'){
   const physical=await ev("__game.engine==='simcade'");
   if(physical&&process.env.OCTANE_RAW_BETOP==='1'){
     await ev("virtualPad.buttons[7]={pressed:true,value:.75};virtualPad.axes[0]=.37");
     await wait("__game.driverTelemetry.input.throttle>.70&&__game.driverTelemetry.input.steering>.3");
     await ev("virtualPad.buttons[7]={pressed:false,value:0};virtualPad.axes[0]=0");
     await wait("__game.driverTelemetry.input.throttle<.1");
   }
   if(physical){
     // Both telemetry buttons open directly from hidden, matching UE.
     await tap(13);await wait("!document.getElementById('playerTelemetry').classList.contains('hidden')&&document.getElementById('playerTelemetry').dataset.detail==='true'");
     await tap(12);await wait("document.getElementById('playerTelemetry').dataset.detail==='false'");
     await tap(12);await wait("document.getElementById('playerTelemetry').classList.contains('hidden')");
     // Actual held gamepad button through the app -> physical driver, not keyboard dispatch.
     await ev("virtualPad.buttons[0]={pressed:true,value:1}");
     await wait("__game.driverTelemetry.input.handbrake>.5");
     if(car==='mclaren')assert.equal(await ev("__game.driverTelemetry.aerodynamics.activeMode"),'Z_MODE');
     await ev("virtualPad.buttons[0]={pressed:false,value:0}");
     await wait("__game.driverTelemetry.input.handbrake<.1");
     await tap(5);
     if(car==='mclaren')await wait("__game.driverTelemetry.aerodynamics.activeMode==='X_MODE'");
     else assert.equal(await ev("document.body.textContent.includes('ACTIVE AERO NOT AVAILABLE')"),true);
   } else {
     const lap=await ev('__game.player.lap'),time=await ev('__game.player.time||__game.time');
     await tap(8);assert.equal(await ev('__game.player.lap'),lap);
     assert.ok(await ev('__game.time')>=time,'recovery must not restart the race');
   }
   await tap(9);await wait("__game.mode==='paused'");
   await tap(9);await wait("__game.mode==='racing'");
   assert.deepEqual(errors,[]);console.log('CONTROLLER_DRIVE_PASS',car,mode);ws.close();
 } else {
 const cam=await ev('__game.cameraView.position');await tap(3);assert.notDeepEqual(await ev('__game.cameraView.position'),cam);
 await tap(9);await wait("__game.mode==='paused'");
 await shot('controller-pause');
 for(let i=0;i<20&&await ev('document.activeElement.id')!=='pauseGraphics';i++)await tap(13);
 assert.equal(await ev('document.activeElement.id'),'pauseGraphics');await tap(0);
 await wait("document.getElementById('paused').classList.contains('graphics')");
 await tap(13);assert.equal(await ev('document.activeElement.id'),'pauseScale');await tap(15);
 await shot('controller-graphics');
 await tap(1);await wait("!document.getElementById('paused').classList.contains('graphics')");await tap(9);await wait("__game.mode==='racing'");
 assert.deepEqual(errors,[]);console.log('CONTROLLER_BROWSER_PASS',dir);ws.close();
 }
}finally{chrome.kill();await sleep(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
