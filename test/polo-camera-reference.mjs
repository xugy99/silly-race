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
const cases=process.env.REFERENCE_CASES?.split(',')||['mazda6','polo2009'];
let result={};
async function boot(){for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)return;}catch{}await sleep(250);}throw Error('Chrome devtools unavailable');}
async function run(kind){
 const u=new URL(process.env.OCTANE_URL||'http://127.0.0.1:8274/index.html');
 u.search=new URLSearchParams({full:'1',car:kind,track:'lake',mode:'sport',engine:'simcade',weather:'clear',time:'day',mute:'1',demo:'0',items:'0',laps:'1',blur:'1',lowfx:'0'});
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
  await wait("window.__game?.mode==='menu' && __game.vehicleArt==='"+kind+"' && !document.querySelector('#startbtn').disabled",120000);
  await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await wait("__game.mode==='racing'",150000);await ev("__game.setCamera('cockpit');__game.autopilot(false)");
  const perf=()=>ev(`new Promise(resolve=>{const t=[],start=performance.now();let last=start;requestAnimationFrame(function frame(now){t.push(now-last);last=now;if(now-start<10000)return requestAnimationFrame(frame);const a=t.slice(2).sort((a,b)=>a-b);resolve({fps:a.length*1000/a.reduce((x,y)=>x+y,0),p95:a[Math.floor(a.length*.95)],p99:a[Math.floor(a.length*.99)],samples:a.length});});})`,true);
  assert.equal(await ev('__game.ai.length'),7);assert.equal(await ev('__game.settings.gridSize'),8);await sleep(1800);const staticView=await ev('__game.cameraView');await shot('neutral-cockpit');
  const startPerf=process.env.REFERENCE_PERF==='1'?await perf():null;
  await ev('__game.autopilot(true)');await wait('__game.player.raceS>850',90000);
  const openView=await ev('__game.cameraView'),speed=await ev('__game.speed*3.6');await shot('open-track-cockpit');
  const movingPerf=process.env.REFERENCE_PERF==='1'?await perf():null;
  let lapResult=null;
  if(process.env.REFERENCE_FULL_LAP==='1'){
    await ev("__game.restart();__game.autopilot(true);__game.setCamera('cockpit')");await wait("__game.mode==='racing'",30000);
    await ev(`window.gridLapFrames={running:true,times:[]};let prevFrame=performance.now();requestAnimationFrame(function frame(t){if(!gridLapFrames.running)return;gridLapFrames.times.push(t-prevFrame);prevFrame=t;requestAnimationFrame(frame);})`);
    const deadline=Date.now()+330000;let last=-1;
    while(Date.now()<deadline){const p=await ev('__game.player');if(Math.floor(p.raceS/250)!==last){last=Math.floor(p.raceS/250);console.log('GRID_LAP',kind,Math.round(p.raceS),Math.round(p.speed*3.6),await ev('__game.rank'));}
      if(p.lap>=1&&p.lapTimes.length){await shot('finish');const frames=await ev(`(()=>{gridLapFrames.running=false;const a=gridLapFrames.times.slice(2).sort((x,y)=>x-y);return {fps:a.length*1000/a.reduce((a,b)=>a+b,0),p95:a[Math.floor(a.length*.95)],p99:a[Math.floor(a.length*.99)],samples:a.length};})()`);
        await wait("__game.mode==='finished'&&!document.querySelector('#results').classList.contains('hidden')",10000);
        const resultUI=await ev("({text:document.querySelector('#resultsummary').textContent,rows:document.querySelectorAll('#resultstable tr').length,playerRank:document.querySelector('#resultstable tr.me td').textContent})");
        assert.equal(resultUI.rows,9);assert.ok(resultUI.text.startsWith('You finished '+resultUI.playerRank+' of 8 '),JSON.stringify(resultUI));
        lapResult={lap:p.lapTimes[0],rank:await ev('__game.rank'),frames,eligible:await ev('__game.fixedClock?.eligible'),barriers:await ev('__game.barrierHitCount'),rescue:await ev('__game.rescue'),resultUI};break;
      }if(exceptions.length)throw Error(exceptions.join('\n'));await sleep(1200);
    }
    if(!lapResult)throw Error('8-car lap did not finish: '+JSON.stringify(await ev('__game.player')));
  }
  console.log('CAMERA_REFERENCE',kind,JSON.stringify({staticView,openView,speed,startPerf,movingPerf,lapResult,aiCount:await ev('__game.ai.length'),renderBuffer:await ev('__game.renderBuffer')}));
  return {staticView,openView,speed,startPerf,movingPerf,lapResult,aiCount:await ev('__game.ai.length'),renderBuffer:await ev('__game.renderBuffer')};
 }finally{ws.close();await fetch(api+'/json/close/'+tab.id).catch(()=>{});}
}
try{await boot();for(const kind of cases){result[kind]=await run(kind);writeFileSync(join(dir,'report.json'),JSON.stringify(result,null,2));}console.log('PASS',JSON.stringify(result),dir);}
finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
