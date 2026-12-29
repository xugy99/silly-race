import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const port=Number(process.env.OCTANE_DEBUG_PORT||19792),api='http://127.0.0.1:'+port;
const profile=mkdtempSync(join(tmpdir(),'cartoon-items-chrome-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
 '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server',
 '--autoplay-policy=no-user-gesture-required','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
 const target=new URL(process.env.OCTANE_URL||'http://127.0.0.1:19793/index.html');
 const page=await(await fetch(api+'/json/new?'+encodeURIComponent(target),{method:'PUT'})).json();
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id){pending.get(msg.id)?.(msg);pending.delete(msg.id);}};
 const send=(method,params={})=>new Promise(r=>{const id=++seq;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 await send('Runtime.enable');
 await sleep(1000);
 const result=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
  const T=await import('./three.module.js');
  const {raceItems}=await import('./src/render/item-effects.js');
  const {createAudio}=await import('./src/render/audio.js');
  const scene=new T.Scene(),group=new T.Group();
  scene.add(group);
  const p={car:{kind:'comet',v:{exhaust:[0,.5,2],top:50,base:2.5,wheelX:.8},group},
   pos:new T.Vector3(),s:0,lat:0,yaw:0,speed:22,motion:{air:false},finished:false,idx:0};
  const track={length:600,kSmooth:[0],sToIdx:()=>0};
  const sounds=[],notices=[];
  const audio=createAudio(true);audio.start('comet');
  await audio.kawaiiReady;
  const played=[];
  const items=raceItems(scene,track,p,[],(s,lat,pos)=>pos.set(lat,0,s),(n)=>notices.push(n),()=>{},true,
    cue=>{sounds.push(cue);played.push(audio.itemSound(cue));},7);
  items.reset();
  const box=items.pickups.find(x=>x.type==='dual');
  p.s=box.s;p.lat=box.lat;p.pos.set(box.lat,0,box.s);
  const visible=()=>scene.children.filter(o=>o.name.startsWith('Arcade pickup ')&&o.visible).length;
  items.update(0,.016,false);const disabled=visible();
  items.update(.016,.016,true);const enabled=visible();
  const pickupCount=p.item.pickups;
  const activated=items.use(p);
  const hidden=(()=>{audio.setHidden(true);return audio.itemSound('pickup');})();
  audio.setHidden(false);audio.toggle();
  const muted=audio.itemSound('boost');
  items.update(.032,.016,false);const off=visible();
  await audio.ctx?.close();
  return {disabled,enabled,off,pickupCount,activated,sounds,played,hidden,muted,notices,loaded:audio.kawaiiBank.size,stats:audio.kawaiiStats};
 })()`});
 if(result.result?.exceptionDetails)throw Error(JSON.stringify(result.result.exceptionDetails));
 const out=result.result.result.value;
 assert.equal(out.disabled,0);assert.ok(out.enabled>0);assert.equal(out.off,0);
 assert.equal(out.pickupCount,1);assert.equal(out.activated,true);
 assert.deepEqual(out.sounds,['rare','boost']);assert.deepEqual(out.played,[true,true]);
 assert.equal(out.hidden,false);assert.equal(out.muted,false);
 assert.equal(out.loaded,14);assert.equal(out.stats.sampled,2);assert.equal(out.stats.fallback,0);
 console.log('CARTOON_ITEMS_BROWSER_PASS',JSON.stringify(out));
 ws.close();
}finally{chrome.kill();await sleep(500);try{rmSync(profile,{recursive:true,force:true});}catch{}}
