import assert from 'node:assert/strict';
import {cartoonRacerNames} from '../src/vehicles/cartoon-names.mjs';

import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const port=Number(process.env.OCTANE_DEBUG_PORT||19781),api='http://127.0.0.1:'+port;
const dir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'kawaii-menu-shots-'));
const target=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19780/index.html');
for(const [key,value] of Object.entries({demo:'0',mute:'0',items:'on',car:'comet',track:'lake',laps:'1'}))target.searchParams.set(key,value);
if(!target.searchParams.has('lowfx'))target.searchParams.set('lowfx','0');
// Fail before starting Chrome if the isolated server is unavailable.
assert.ok((await fetch(target)).ok,'temporary server must serve the game');
const profile=mkdtempSync(join(tmpdir(),'kawaii-menu-chrome-'));mkdirSync(dir,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--autoplay-policy=no-user-gesture-required','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=1280,720','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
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
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,mobile:false,deviceScaleFactor:1});
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.course==='lake' && __game.menuPreview?.car==='comet' && !__game.menuPreview.loading");

 await click('nativeMenu');
 await wait("__game.kawaiiAudio.loaded===14");
 await shot('02-main');
 await click('nativeMainOptions');await shot('options');
 await click('nativeGraphicsPage');await shot('graphics');
 await click('nativeGraphicsBack');await click('nativeOptionsBack');
 await click('nativeTrackPage');await shot('circuit');
 assert.equal(await ev("document.querySelectorAll('#nativeDetailStrip button').length"),9);
 await click('nativeMenu');
 await click('nativeQuit');await shot('01-title');
 await click('nativeTitleStart');await click('nativeCarPage');await shot('03-choose-car');
 assert.equal(await ev("document.querySelectorAll('#nativeDetailStrip button[aria-pressed=true]').length"),1);
 assert.equal(await ev("document.querySelectorAll('#nativeDetailStrip .racerBadge').length"),9);
 const heroNames=Object.values(cartoonRacerNames);
 const garageText=await ev("document.getElementById('nativeDetailStrip').innerText");
 for(const name of heroNames) assert.ok(garageText.toLowerCase().includes(name.toLowerCase()),name);
 assert.doesNotMatch(garageText,/\p{Script=Han}/u);
 assert.equal(await ev("document.getElementById('nativeDetailTitle').textContent"),cartoonRacerNames.comet.toUpperCase());

 await click('cartoonDetailContinue');await shot('04-race-setup');
 await click('nativeOnlineSetup');await wait("!document.getElementById('onlinePanel').classList.contains('hidden')");await shot('05-online-connect');
 const onlineNames=await ev("Array.from(document.getElementById('netCar').options).map(o=>o.textContent)");
 for(const name of heroNames) assert.ok(onlineNames.includes(name),name);
 assert.doesNotMatch(onlineNames.join(' '),/\p{Script=Han}/u);
 await click('netClose');await wait("document.getElementById('onlinePanel').classList.contains('hidden')");
 const before=await ev('__game.kawaiiAudio.sampled');
 await click('nativeConfigure');await shot('06-race-rules');
 assert.equal(await ev("document.querySelector('.cartoonEventTrack .courseShot:not([hidden])')?.dataset.course"),'lake');
 await choose('gridCount','8');await click('startbtn');
 await wait("__game.mode==='racing' && document.getElementById('countnum').classList.contains('hidden')");
 const after=await ev('__game.kawaiiAudio');
 assert.equal(after.loaded,14);assert.ok(after.sampled>=before+4,JSON.stringify({before,after}));
 assert.deepEqual(errors,[]);console.log('KAWAII_FULL_GAME_PASS',JSON.stringify({before,after,dir}));ws.close();

}finally{chrome.kill();await sleep(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
