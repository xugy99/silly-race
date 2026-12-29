// Lightweight eight-client signaling and WebRTC test (no Three.js assets).
// Run against the local private server with appropriate STUN/TURN config.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const port=Number(process.env.OCTANE_DEBUG_PORT??19940),api='http://127.0.0.1:'+port;
const profile=mkdtempSync(join(tmpdir(),'peer-mesh-chrome-'));
const chrome=spawn(process.env.CHROME_BIN??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--no-proxy-server','--no-first-run','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const url=new URL('test/peer-transport-fixture.html',process.env.OCTANE_URL??'http://127.0.0.1:19910/').href;
const endpoint=process.env.OCTANE_WS??'ws://127.0.0.1:19911/ws',key=process.env.OCTANE_CREATOR_KEY;
const size=Number(process.env.OCTANE_GRID??8),expected=process.env.OCTANE_PEER_PATH??'Relay',tabs=[];
const config={edition:'arcade-balance-v1',track:'lake',mode:'fun',time:'day',weather:'clear',difficulty:'Normal',laps:1,grid:size,items:true,assist:true,spectate:true};
try{
 assert.ok(key,'test-only room creator key required');
 for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(200);}
 for(let i=0;i<size;i++){
  const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0,pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
  const ev=async expression=>{const result=await new Promise(resolve=>{const id=++seq;pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(result.result?.exceptionDetails)throw Error(JSON.stringify(result.result.exceptionDetails));return result.result.result.value;};
  for(let n=0;n<100;n++){if(await ev('typeof startPeer==="function"'))break;await sleep(100);}
  tabs.push({ws,ev});
 }
 const send=(tab,req)=>tab.ev('startPeer('+JSON.stringify(endpoint)+','+JSON.stringify(req)+')');
 await send(tabs[0],{type:'create',name:'Peer mesh test',password:'test',nick:'Driver 1',car:'comet',role:'player',config,creatorKey:key});
 let room;for(let i=0;i<100&&!room;i++){room=await tabs[0].ev('session.room?.room');await sleep(100);}assert.ok(room);
 await Promise.all(tabs.slice(1).map((t,i)=>send(t,{type:'join',room,password:'test',nick:'Driver '+(i+2),car:'comet',role:'player',config})));
 let status;
 for(let i=0;i<100;i++){
  status=await Promise.all(tabs.map(t=>t.ev('session.networkStatus')));
  if(status.every(s=>s.peers.length===size-1&&s.peers.every(p=>p.channel==='open'&&p.samples>=3)))break;
  await sleep(350);
 }
 const summary=status.map(s=>({links:s.peers.length,open:s.peers.filter(p=>p.channel==='open').length,selected:s.peers.filter(p=>p.path===expected).length}));
 console.log('PEER_MESH',JSON.stringify(summary));
 assert.ok(summary.every(s=>s.links===size-1&&s.open===size-1),'every authenticated pair exchanges poses');
 // AUTO may correctly prefer the WSS path when local relay RTT is worse.
 assert.ok(summary.some(s=>s.selected>0),'at least one measured peer path selected');
 await tabs[0].ev('session.forceServerOnly()');await sleep(1000);
 for(const t of tabs.slice(1))assert.ok(await t.ev('session.connected&&session.room.phase==="lobby"'),'WSS remains available');
 console.log('PEER_MESH_PASS',size,expected);
}finally{for(const t of tabs)t.ws.close();chrome.kill();await sleep(300);rmSync(profile,{recursive:true,force:true});}
