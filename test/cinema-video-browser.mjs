import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const base=process.env.OCTANE_VIDEO_URL||'http://127.0.0.1:8123/?mute=1';
const port=Number(process.env.OCTANE_DEBUG_PORT||19489);
const output=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'octane-video-'));mkdirSync(output,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'octane-video-chrome-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=1280,720','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const waitMs=ms=>new Promise(r=>setTimeout(r,ms)),api='http://127.0.0.1:'+port;let ws;
try{
 let tab;for(let i=0;i<80;i++){try{tab=await(await fetch(api+'/json/new?'+encodeURIComponent('about:blank'),{method:'PUT'})).json();if(tab.webSocketDebuggerUrl)break;}catch{}await waitMs(200);}
 ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map(),errors=[];ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+m.params.exceptionDetails.exception?.description);};
 function send(method,params={}){return new Promise((r,j)=>{const i=++id;pending.set(i,m=>m.error?j(Error(m.error.message)):r(m.result));ws.send(JSON.stringify({id:i,method,params}));});}
 async function ev(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
 async function wait(expr,ms=90000){let until=Date.now()+ms;while(Date.now()<until){if(await ev(expr))return;await waitMs(100);}throw Error('Timeout '+expr+' '+JSON.stringify(errors));}
 async function shot(name){const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(output,name+'.png'),Buffer.from(r.data,'base64'));}
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,mobile:false,deviceScaleFactor:1});
 // Delay only the movie payload at the network layer so the loading UI can be exercised.
 await send('Network.enable');
 await send('Network.setCacheDisabled',{cacheDisabled:true});
 const started=Date.now();
 await send('Page.navigate',{url:base});
 await wait("window.__game?.mode==='demo'");
 if(process.env.OCTANE_SLOW_TRAILER==='1')await wait("(()=>{const p=parseInt(document.getElementById('curtain').style.getPropertyValue('--demo-progress'));return p>10&&p<90&&!document.querySelector('.demo-video')})()");
 const loading=await ev("({label:document.querySelector('.demo-loading')?.textContent,progress:document.getElementById('curtain').style.getPropertyValue('--demo-progress'),reels:document.querySelectorAll('iframe.chapter').length})");
 assert.equal(loading.reels,0);
 await shot('loading');
 await wait("document.querySelector('.demo-video.playing')?.currentTime>0.2");
 const info=await ev("(()=>{const v=document.querySelector('.demo-video');return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,muted:v.muted,src:v.src,ready:v.readyState,time:v.currentTime}})()");
 assert.ok(info.duration>=29&&info.duration<=31.1,JSON.stringify(info));assert.ok(info.width>=720);assert.equal(info.muted,true);assert.ok(info.src.startsWith('blob:'));
 await wait("document.querySelector('.demo-video')?.currentTime>4");
 await shot('playing');
 const first=Date.now();
 await wait("document.querySelector('.demo-video')?.currentTime>27");
 const quality=await ev("(()=>{const q=document.querySelector('.demo-video').getVideoPlaybackQuality();return {total:q.totalVideoFrames,dropped:q.droppedVideoFrames,corrupted:q.corruptedVideoFrames}})()");
 await wait("__game.mode==='menu'&&!document.querySelector('.demo-video')",40000);
 assert.equal(await ev("document.getElementById('menu').inert"),false);
 await ev("document.getElementById('watchDemo').click()");
 await wait("document.querySelector('.demo-video.playing')");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait("__game.mode==='menu'&&!document.querySelector('.demo-video')",3000);
 assert.deepEqual(errors,[]);
 assert.ok(quality.total>0);assert.ok(quality.dropped/quality.total<.03,JSON.stringify(quality));
 const result={loading,info,quality,initialMs:first-started,playedToEnd:true,skipped:true,noLiveIframes:true};
 writeFileSync(join(output,'report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{ws?.close();chrome.kill();await waitMs(350);rmSync(profile,{recursive:true,force:true});}
