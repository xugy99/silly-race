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
 const car=process.env.OCTANE_CAR||'mclaren',mode=process.env.OCTANE_MODE||'fun';target.searchParams.set('car',car);target.searchParams.set('mode',mode);
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent('about:blank'),{method:'PUT'})).json();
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

 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[]})"});
 await send('Page.navigate',{url:target.toString()});
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.course==='lake' && __game.menuPreview?.car===__game.vehicle.kind && !__game.menuPreview.loading");
 const art=car==='comet'?'comet-review-v32':'manta-review-v34';
 await ev("__game.select("+JSON.stringify(car)+")");
 await wait("__game.vehicleArt==="+JSON.stringify(art)+" && __game.menuPreview?.car==="+JSON.stringify(car)+" && !__game.menuPreview?.loading && !document.getElementById('startbtn').disabled");

 assert.equal(await ev('__game.vehicleArt'),art);
 assert.ok(await ev("!!__game.vehicleGroup.getObjectByName('Export_Body')"));
 await shot(car+'-garage');
 await ev('__game.start()');await wait("__game.mode==='racing'");
 assert.equal(await ev('__game.vehicleArt'),art);
 await ev('__game.autopilot(true);__game.setCamera("chase")');
 await sleep(3500);await shot(car+'-chase');
 await ev('__game.setCamera("cockpit")');await sleep(1000);
 if(!await ev('__game.mirror'))await key('KeyV',86);
 await sleep(750);
 await shot(car+'-cockpit');
 assert.ok(await ev("__game.vehicleGroup.getObjectByName('Export_Cockpit').visible"));
 if(process.env.OCTANE_FULL_LAP==='1'){
  await ev('__game.setCamera("chase")');
  const end=Date.now()+240000;
  let result;
  while(Date.now()<end){
   result=await ev('({lap:__game.player.lap,lapTimes:__game.player.lapTimes,rescues:__game.rescue?.count??0,mode:__game.mode})');
   if(result.lap>=1&&result.lapTimes.length)break;
   if(errors.length)throw Error(errors.join('\n'));
   await sleep(500);
  }
  assert.ok(result.lap>=1&&result.lapTimes.length,JSON.stringify(result));
  assert.equal(await ev('__game.vehicleArt'),art);
  await shot(car+'-finish');
  console.log('PIG_FULL_LAP_PASS',car,JSON.stringify(result));
 }
 assert.deepEqual(errors,[]);
 console.log('PIG_BROWSER_PASS',car,art,dir);
 ws.close();
}finally{chrome.kill();await sleep(400);try{rmSync(profile,{recursive:true,force:true})}catch{}}
