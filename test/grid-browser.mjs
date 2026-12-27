import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const port=Number(process.env.OCTANE_DEBUG_PORT||19724),api='http://127.0.0.1:'+port;
const dir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'polo2009-test-'));
const profile=mkdtempSync(join(tmpdir(),'polo2009-chrome-'));mkdirSync(dir,{recursive:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server',
 '--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=1600,900',
 '--disable-frame-rate-limit','--disable-gpu-vsync','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cases=[['default',{},8],['override-11',{grid:'11'},11],['solo',{full:'0'},1],['override-5-alpine',{grid:'5',track:'alpine',car:'puma'},5]];
let result={};
async function boot(){for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)return;}catch{}await sleep(250);}throw Error('Chrome devtools unavailable');}
async function run([kind,overrides,total]){
 const u=new URL(process.env.OCTANE_URL||'http://127.0.0.1:8274/index.html');
 u.search=new URLSearchParams({car:'mclaren',track:'lake',mode:'sport',engine:'simcade',weather:'clear',time:'day',mute:'1',demo:'0',items:'0',laps:'1',blur:'1',lowfx:'0',...overrides});
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(u),{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),exceptions=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!m.params.entry.url?.endsWith('favicon.ico'))console.log('browser log',m.params.entry.text,m.params.entry.url);
 };
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,m=>m.error?j(Error(m.error.message)):r(m.result));ws.send(JSON.stringify({id,method,params}));});
 async function ev(expression,awaitPromise=false){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function wait(expr,ms=90000){const end=Date.now()+ms;while(Date.now()<end){if(await ev(expr))return;if(exceptions.length)throw Error(exceptions.join('\n'));if(await ev('Boolean(window.__errors?.length)'))throw Error(JSON.stringify(await ev('window.__errors')));await sleep(300);}throw Error('Timeout '+expr);}
 async function shot(name){const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(dir,kind+'-'+name+'.png'),Buffer.from(r.data,'base64'));}
 const key=(type,key,code,k)=>send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:k});


 try{
   await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,mobile:false,deviceScaleFactor:1});
   await wait("window.__game?.mode==='menu' && __game.vehicleArt==='"+(overrides.car||'mclaren')+"' && !document.querySelector('#startbtn').disabled",120000);
   assert.equal(await ev('__game.settings.gridSize'),total);
   await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await new Promise(r=>setTimeout(r,100));await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
   await wait("__game.mode==='racing'",150000);
   const state=await ev("({grid:__game.settings.gridSize,player:__game.vehicle.kind,ai:__game.ai,rank:__game.rank,muted:!__game.soundEnabled,course:__game.course})");
   assert.equal(state.grid,total);assert.equal(state.ai.length,total-1);assert.equal(new Set([state.player,...state.ai.map(a=>a.kind)]).size,total);assert.ok(state.rank>=1&&state.rank<=total);assert.ok(state.muted);assert.equal(state.course,overrides.track||'lake');await shot('grid');
   console.log('GRID_PASS',kind,total,state.rank,state.ai.map(a=>a.kind));return {total:state.grid,rank:state.rank,aiCount:state.ai.length,course:state.course};
 }finally{ws.close();await fetch(api+'/json/close/'+tab.id).catch(()=>{});}
}
try{await boot();for(const entry of cases){result[entry[0]]=await run(entry);writeFileSync(join(dir,'report.json'),JSON.stringify(result,null,2));}console.log('PASS',JSON.stringify(result),dir);}
finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
