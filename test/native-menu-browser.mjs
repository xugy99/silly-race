import assert from 'node:assert/strict';
import {COURSES} from '../src/tracks/courses.mjs';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19781),api='http://127.0.0.1:'+port;
const dir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'native-menu-shots-'));
const target=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19780/index.html');
for(const [key,value] of Object.entries({demo:'0',mute:'1',items:'off',car:'mclaren',track:'lake',laps:'1'}))target.searchParams.set(key,value);
if(!target.searchParams.has('lowfx'))target.searchParams.set('lowfx','1');
// Fail before starting Chrome if the isolated server is unavailable.
assert.ok((await fetch(target)).ok,'temporary server must serve the game');
const profile=mkdtempSync(join(tmpdir(),'native-menu-chrome-'));mkdirSync(dir,{recursive:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=1920,1080','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<60;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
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
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,mobile:false,deviceScaleFactor:1});
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.course==='lake' && __game.menuPreview?.car==='mclaren' && !__game.menuPreview.loading");
 await shot('01-setup-mclaren');
 const matrix=process.env.OCTANE_MENU_MATRIX==='1',measurements=[];
 const cars=process.env.OCTANE_MENU_CARS?.split(',')||(matrix?await ev('__game.vehicleOptions'):['mclaren','puma','polo2009','mazda6','golf']);
 const courses=process.env.OCTANE_MENU_COURSES?.split(',')||(matrix?Object.keys(COURSES):['lake','city']);
 for(const course of courses){
  await ev('__game.selectCourse('+JSON.stringify(course)+')');
  await wait('__game.menuPreview.course==='+JSON.stringify(course)+'&&!__game.menuPreview.loading');
  for(const car of cars){
   const started=Date.now();await ev('__game.select('+JSON.stringify(car)+')');
   await wait('__game.menuPreview.car==='+JSON.stringify(car)+'&&!document.getElementById("carStage").hasAttribute("aria-busy")');
   const selectionMs=Date.now()-started;
   await shot('matrix-'+course+'-'+car);
   const timing=await ev('new Promise(resolve=>{const times=[];let last=performance.now();function frame(now){times.push(now-last);last=now;if(times.length<61)requestAnimationFrame(frame);else{times.shift();times.sort((a,b)=>a-b);resolve({p50:times[30],p95:times[57],p99:times[59]});}}requestAnimationFrame(frame);})');
   const state=await ev('__game.menuPreview');assert.equal(state.course,course);assert.equal(state.car,car);
   measurements.push({course,car,selectionMs,timing,state});
   writeFileSync(join(dir,'menu-measurements.json'),JSON.stringify({resolution:[1920,1080],url:target.href,measurements},null,2));
  }
 }
 writeFileSync(join(dir,'menu-measurements.json'),JSON.stringify({resolution:[1920,1080],url:target.href,measurements},null,2));
 if(process.env.OCTANE_MENU_MATRIX_ONLY!=='1'){
 await ev("__game.selectCourse('lake');__game.select('mclaren')");
 await wait("__game.menuPreview.course==='lake'&&__game.menuPreview.car==='mclaren'&&!__game.menuPreview.loading");
 await click('nativeMenu');await shot('11-main-menu');await click('nativeQuit');await shot('12-title');await click('nativeTitleStart');
 await click('nativeCarPage');await shot('13-car-mclaren-lake');await key('Escape',27);
 await click('nativeMenu');await click('nativeTrackPage');await shot('14-track-lake');await key('Escape',27);
 await click('nativeOptions');await shot('15-driving-options');await click('nativeGraphicsPage');await shot('16-graphics-options');await choose('nativeScale','1');await click('nativeGraphicsBack');await click('nativeOptionsBack');await key('Enter',13);await shot('17-race-config-lake');await click('nativeEventBack');
 await ev("__game.select('mazda6')");await wait("__game.menuPreview?.car==='mazda6'&&!__game.menuPreview.loading&&!document.getElementById('carStage').hasAttribute('aria-busy')");await shot('02-setup-mazda6');
 await click('nativeTrackNext');await wait("__game.menuPreview.course===__game.course&&!__game.menuPreview.loading");await shot('03-circuit-changed');
 await click('nativeGarage');await shot('04-garage');await key('Escape',27);
 await click('nativeTrackCurrent');await shot('05-circuit');await key('Escape',27);
 await click('nativeOptions');await shot('06-options');await click('nativeGraphicsPage');await choose('nativeScale','1');await click('nativeGraphicsBack');await click('nativeOptionsBack');
 await key('Enter',13);await wait("document.getElementById('menu').dataset.page==='event'");await shot('07-configure');
 await choose('gridCount','3');assert.equal(await ev('__game.settings.gridSize'),3);
 const chosen=await ev('({car:__game.vehicle.kind,course:__game.course})');
 await click('startbtn');await wait("__game.mode==='racing'");assert.equal(await ev('__game.ai.length'),2);assert.deepEqual(await ev('({car:__game.vehicle.kind,course:__game.course})'),chosen);await shot('08-race');
 await key('KeyP',80);await wait("__game.mode==='paused'");await shot('09-pause');
 await click('pauseGraphics');await choose('pauseScale','0.75');assert.equal(await ev('__game.renderBuffer.pixelRatio'),.75);await shot('10-graphics');await click('pauseGraphicsBack');await click('pauseResume');await wait("__game.mode==='racing'");
 }
 assert.deepEqual(errors,[]);console.log('NATIVE_MENU_PASS',dir);ws.close();
}finally{chrome.kill();await sleep(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
