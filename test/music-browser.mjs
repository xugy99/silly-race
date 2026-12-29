// Actual Web game smoke, isolated muted Chromium (no speaker or desktop output).
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {MUSIC_TRACKS} from '../src/render/audio/music.mjs';
const port=Number(process.env.OCTANE_DEBUG_PORT||19932),api='http://127.0.0.1:'+port;
const target=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19931/index.html');
for(const [key,value] of Object.entries({demo:'0',mute:'0',items:'on',car:'comet',track:'lake',laps:'1',grid:'1',lowfx:'1',blur:'0'}))target.searchParams.set(key,value);
assert.ok((await fetch(target)).ok,'game server unavailable');
const profile=mkdtempSync(join(tmpdir(),'silly-music-chrome-'));
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--autoplay-policy=user-gesture-required','--no-first-run','--no-default-browser-check','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-size=1280,720','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(target),{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let n=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 const wait=async expr=>{for(let i=0;i<320;i++){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(250);}throw Error('Timeout '+expr+' '+JSON.stringify(await ev('window.__game?.music')));};
 const key=async(code,k,v)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:v});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:v});};
 const click=id=>ev('document.getElementById('+JSON.stringify(id)+').click()');
 const choose=(id,value)=>ev("(()=>{const e=document.getElementById("+JSON.stringify(id)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change'));})()");
 const requests=()=>ev("performance.getEntriesByType('resource').filter(e=>e.name.includes('/assets/audio/music/')).map(e=>new URL(e.name).pathname.split('/').at(-1))");
 await send('Runtime.enable');await send('Page.enable');
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await wait("__game.menuPreview?.course==='lake' && !__game.menuPreview.loading");
 assert.equal(await ev('__game.music.unlocked'),false);
 assert.deepEqual(await requests(),[]);
 await key('KeyZ','z',90);
 await wait("__game.music.playing && __game.music.key==='menu'");
 assert.deepEqual(await requests(),['menu.mp3']);
 await click('nativeMenu');await click('nativeMainOptions');
 await choose('nativeMusic','0');await wait('!__game.music.playing&&__game.music.volume===0');
 assert.equal(await ev('__game.soundEnabled'),true);
 assert.equal(await ev("localStorage.getItem('octane.musicVolume')"),'0');
 await choose('nativeMusic','7');await wait('__game.music.playing&&__game.music.volume===.7');
 await click('nativeOptionsBack');
 await ev('__game.start()');
 await wait("__game.mode==='racing'&&__game.music.playing&&__game.music.key==='lake'");
 assert.deepEqual(await requests(),['menu.mp3','lake.mp3']);
 const pre=await ev('__game.music.offset');
 await key('KeyP','p',80);await wait("__game.mode==='paused'&&!__game.music.playing");
 const paused=await ev('__game.music.offset');assert.ok(paused>=pre);
 await sleep(400);assert.equal(await ev('__game.music.offset'),paused);
 await choose('pauseMusic','3');assert.equal(await ev('__game.music.volume'),.3);
 await key('KeyP','p',80);await wait("__game.mode==='racing'&&__game.music.playing");
 assert.ok(await ev('__game.music.offset')>=paused);
 await key('KeyM','m',77);await wait('!__game.soundEnabled&&!__game.music.playing');
 await key('KeyM','m',77);await wait('__game.soundEnabled&&__game.music.playing');
 // All 10 final packaged files decode in the actual browser AudioContext.
 // Deliberately perform this only after proving the game lazily requested 2 assets.
 const decoded=await ev("(async()=>{const ctx=new AudioContext();const files="+JSON.stringify(Object.values(MUSIC_TRACKS).map(x=>x.file))+";const out=[];for(const name of files){const r=await fetch('./assets/audio/music/'+name);if(!r.ok)throw Error(name);const b=await ctx.decodeAudioData(await r.arrayBuffer());out.push({name,duration:b.duration,channels:b.numberOfChannels});}await ctx.close();return out;})()");
 assert.equal(decoded.length,10);for(const x of decoded){assert.ok(x.duration>25&&x.duration<50&&x.channels===2,x.name);}
 assert.deepEqual(errors,[]);
 await send('Page.navigate',{url:new URL(target.href.replace('mute=0','mute=1')).href});
 await wait("window.__game?.ready&&__game.music.volume===.3");
 await key('KeyZ','z',90);
 await wait('__game.music.unlocked');
 await sleep(500);assert.equal(await ev('__game.music.playing'),false);
 assert.deepEqual(await requests(),[]);
 console.log('MUSIC_FULL_GAME_PASS',JSON.stringify({paused,decoded,globalMute:true,persisted:true,lazy:true}));ws.close();
}finally{chrome.kill();await sleep(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
