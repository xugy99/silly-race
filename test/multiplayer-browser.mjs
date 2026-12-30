import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'octane-online-shots-'));mkdirSync(out,{recursive:true});
const chrome=process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root=process.env.OCTANE_URL||'http://127.0.0.1:19821/';
const endpoint=process.env.OCTANE_WS||'ws://127.0.0.1:19820/ws';
const caseTrack=process.env.OCTANE_TRACK||'lake',caseMode=process.env.OCTANE_MODE||'fun',caseA=process.env.OCTANE_CAR_A||'comet',caseB=process.env.OCTANE_CAR_B||'manta';
const uiOnly=process.env.OCTANE_UI_ONLY==='1',grid=Number(process.env.OCTANE_GRID||2);
const debugPort=Number(process.env.OCTANE_DEBUG_PORT||19822);
const creatorKey=process.env.OCTANE_CREATOR_KEY;if(!creatorKey)throw Error('Set OCTANE_CREATOR_KEY to the local server test key');
const clients=[];
async function make(port,car){
 const profile=mkdtempSync(join(tmpdir(),'octane-online-chrome-'));
 const proc=spawn(chrome,['--headless=new',...(process.env.OCTANE_LOCAL_IP_TEST==='1'?['--disable-features=WebRtcHideLocalIpsWithMdns','--allow-loopback-in-peer-connection']:[]),'--mute-audio','--no-proxy-server','--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--window-size=960,540','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 const item={proc,profile};clients.push(item);
 const api='http://127.0.0.1:'+port;
 for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(250);}
 const edition=port===debugPort+1?process.env.OCTANE_GUEST_EDITION:null;
 const u=new URL(root);u.search='?edition='+(edition||process.env.OCTANE_EDITION||'cartoon')+'&demo=0&mute=1&lowfx=1&mode='+caseMode+'&track='+caseTrack+'&car='+car;
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(u),{method:'PUT'})).json();const ws=new WebSocket(tab.webSocketDebuggerUrl);item.ws=ws;await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let n=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown'){errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);console.error('BROWSER EXCEPTION',errors.at(-1));}};
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 const wait=async (expr,t=120000)=>{const end=Date.now()+t;while(Date.now()<end){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(200);}throw Error('wait failed '+expr+' '+await ev('document.getElementById("netStatus")?.textContent')+' '+JSON.stringify(await ev('window.__errors')));};
 const click=id=>ev('document.getElementById('+JSON.stringify(id)+').click()');
 const set=(id,val)=>ev('document.getElementById('+JSON.stringify(id)+').value='+JSON.stringify(val));
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(out,name+'.png'),Buffer.from(r.result.data,'base64'));};
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:960,height:540,mobile:false,deviceScaleFactor:1});
 await wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await ev("window.virtualPad={connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[virtualPad]});");
 const tap=async n=>{await ev(`virtualPad.buttons[${n}]={pressed:true,value:1}`);await sleep(200);await ev(`virtualPad.buttons[${n}]={pressed:false,value:0}`);await sleep(200);};
 if(uiOnly){await click('nativeOnlineSetup');await wait("!document.getElementById('onlinePanel').classList.contains('hidden')");await click('netClose');await wait("document.getElementById('onlinePanel').classList.contains('hidden')");await click('nativeOnlineSetup');}
 else{await tap(2);await wait("!document.getElementById('onlinePanel').classList.contains('hidden')");await tap(1);await wait("document.getElementById('onlinePanel').classList.contains('hidden')");await tap(2);await wait("!document.getElementById('onlinePanel').classList.contains('hidden')");}await set('netEndpoint',endpoint);
 Object.assign(item,{send,ev,wait,click,set,shot,errors,tap});return item;
}
try{
 const a=await make(debugPort,caseA);await a.shot('online-connect');await a.set('netNick','Guang');await a.set('netName','Test GP');await a.set('netPassword','octane-test');await a.set('netGrid',String(grid));await a.set('netLaps','1');await a.set('netMode',caseMode);await a.set('netTrack',caseTrack);await a.ev("document.getElementById('netItems').checked="+(caseMode==='fun'));await a.click('netCreate');await a.wait("document.getElementById('netStatus').textContent.includes('Only the server owner')");await a.set('netCreatorKey','wrong');await a.click('netCreate');await a.wait("document.getElementById('netStatus').textContent.includes('only the server owner')");await a.set('netCreatorKey',creatorKey);await a.click('netCreate');await a.wait("!document.getElementById('netLobby').hidden");assert.equal(await a.ev("document.getElementById('netCreatorKey').value"),'');assert.equal(await a.ev('Object.values(localStorage).some(v=>v.includes('+JSON.stringify(creatorKey)+'))||Object.values(sessionStorage).some(v=>v.includes('+JSON.stringify(creatorKey)+'))'),false);
 const room=(await a.ev("document.getElementById('netRoom').textContent")).split(' / ').at(-1);console.log('room',room);
 const b=await make(debugPort+1,caseB);await b.set('netNick','Rival');await b.set('netCode',room);await b.set('netPassword','wrong');await b.click('netJoin');await b.wait("document.getElementById('netStatus').textContent.includes('incorrect')");
 // A rejected join leaves the socket open, so close/reload this test client's page.
 await b.ev('location.reload()');await b.wait("window.__game?.ready && !document.getElementById('startbtn').disabled");
 await b.click('nativeOnlineSetup');await b.set('netEndpoint',endpoint);await b.set('netNick','Rival');await b.set('netCode',room);await b.set('netPassword','octane-test');await b.click('netJoin');await b.wait("!document.getElementById('netLobby').hidden");
 await a.ev("(()=>{const e=document.getElementById('netCar');e.value='"+caseA+"';e.dispatchEvent(new Event('change'));})()");await b.ev("(()=>{const e=document.getElementById('netCar');e.value='"+caseB+"';e.dispatchEvent(new Event('change'));})()");await sleep(500);await a.click('netReady');await b.click('netReady');await a.wait("!document.getElementById('netStart').disabled");assert.equal(await a.ev('document.getElementById("netReadyProgress").value'),2);assert.equal(await b.ev('document.getElementById("netTrack").disabled'),true);await a.shot('online-lobby-host');await b.shot('online-lobby-guest');
 await a.click('netStart');
 await Promise.all([a.wait("__game.online?.ready && __game.mode==='racing'"),b.wait("__game.online?.ready && __game.mode==='racing'")]);
 assert.equal(await a.ev('__game.online.remote.length'),grid-1);assert.equal(await b.ev('__game.online.remote.length'),grid-1);
 console.log('race',JSON.stringify(await a.ev('__game.online')),JSON.stringify(await b.ev('__game.online')));
 const escape=async()=>{await a.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await a.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});};
 if(uiOnly)await escape();else await a.tap(9);await a.wait("!document.getElementById('paused').classList.contains('hidden')");
 assert.equal(await a.ev('__game.mode'),'racing');assert.equal(await a.ev("document.getElementById('pauseRestart').disabled"),true);
 if(uiOnly)await escape();else await a.tap(9);await a.wait("document.getElementById('paused').classList.contains('hidden')");
 console.log(uiOnly?'ONLINE_KEYBOARD_MENU_PAUSE_PASS':'ONLINE_CONTROLLER_MENU_PAUSE_PASS');
 if(caseA==='mclaren'&&caseMode!=='fun'&&await a.ev("__game.engine==='simcade'")){
   await a.tap(5);await a.wait("__game.driverTelemetry.aerodynamics.activeMode==='X_MODE'",5000);
   await a.tap(5);console.log('ONLINE_CONTROLLER_AERO_PASS');
 }
 if(process.env.OCTANE_FULL_LAP==='1'){
   const key={type:'keyDown',key:'b',code:'KeyB',windowsVirtualKeyCode:66};
   await a.send('Input.dispatchKeyEvent',key);await a.send('Input.dispatchKeyEvent',{...key,type:'keyUp'});
   await b.send('Input.dispatchKeyEvent',key);await b.send('Input.dispatchKeyEvent',{...key,type:'keyUp'});
   const until=Date.now()+240000;
   while(Date.now()<until){
     const pa=await a.ev('__game.player'),pb=await b.ev('__game.player');console.log('lap-run',pa.s,pb.s,pa.speed,pb.speed,pa.lap,pb.lap,await a.ev('__game.online.phase'));
     if(await a.ev("__game.online.phase==='results'")&&await b.ev("__game.online.phase==='results'"))break;
     await sleep(5000);
   }
   assert.equal(await a.ev('__game.online.phase'),'results');assert.equal(await b.ev('__game.online.phase'),'results');
   await a.shot('full-lap-results-a');await b.shot('full-lap-results-b');console.log('ONLINE_FULL_LAP_PASS');process.exitCode=0;
 }else{

 // Drive with real browser keyboard events, not replacing the simulation.
 const key={type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87};await a.send('Input.dispatchKeyEvent',key);await b.send('Input.dispatchKeyEvent',key);
 await sleep(3500);await a.send('Input.dispatchKeyEvent',{...key,type:'keyUp'});await b.send('Input.dispatchKeyEvent',{...key,type:'keyUp'});
 await a.wait('__game.player.speed>1',10000);await b.wait('__game.player.speed>1',10000);
 const x=await a.ev('__game.player'),y=await b.ev('__game.player'),ar=await a.ev('__game.online'),br=await b.ev('__game.online');
 const rb=ar.remote.find(r=>r.id===br.id),ra=br.remote.find(r=>r.id===ar.id);
 assert.ok(rb&&ra,'other human represented in both clients');
 assert.ok(Math.hypot(rb.x-y.x,rb.z-y.z)<18,'B pose matches A remote');assert.ok(Math.hypot(ra.x-x.x,ra.z-x.z)<18,'A pose matches B remote');
 await a.shot('online-driver-a');await b.shot('online-driver-b');
 if(process.env.OCTANE_P2P_TEST==='1'||process.env.OCTANE_P2P_TEST==='relay'){
  const expected=process.env.OCTANE_P2P_TEST==='relay'?'Relay':'Direct';
  await a.wait("__game.online.network.peers.some(p=>p.path==="+JSON.stringify(expected)+")",35000).catch(async e=>{console.log("P2P_DIAGNOSTIC",await a.ev("__game.online.network"),await b.ev("__game.online.network"));throw e;});
  await b.wait("__game.online.network.peers.some(p=>p.path==="+JSON.stringify(expected)+")",35000);
  console.log('P2P_'+expected.toUpperCase()+'_PASS',JSON.stringify(await a.ev('__game.online.network')),JSON.stringify(await b.ev('__game.online.network')));
  await a.shot('p2p-'+expected.toLowerCase());
  await a.ev('__game.forceOnlineServerOnly()');
  await b.wait("__game.online.network.peers.every(p=>p.path==='WSS')",10000);
  assert.equal(await a.ev('__game.online.phase'),'racing');assert.equal(await b.ev('__game.online.phase'),'racing');
  await a.shot('p2p-fallback');console.log('P2P_WSS_FALLBACK_PASS');
 }
 if(process.env.OCTANE_RESUME_TEST==='1'){const savedID=await b.ev('__game.online.id');await b.send('Page.reload',{});await b.wait("window.__game?.online?.ready && __game.online.role==='player' && __game.mode==='racing'",60000);assert.equal(await b.ev('__game.online.id'),savedID);console.log('EXPLICIT_EDITION_RESUME_PASS');}
 if(process.env.OCTANE_SIMPLE!=='1'){
 if(!uiOnly){await a.send('Input.dispatchKeyEvent',{type:'keyDown',key:'f',code:'KeyF',windowsVirtualKeyCode:70});await a.send('Input.dispatchKeyEvent',{type:'keyUp',key:'f',code:'KeyF',windowsVirtualKeyCode:70});await a.wait('__game.player.item.uses>0',10000);await a.shot('online-item');}
 const spectator=await make(debugPort+2,'comet');await spectator.set('netNick','Observer');await spectator.set('netCode',room);await spectator.set('netPassword','octane-test');await spectator.click('netWatch');await spectator.wait("__game.online?.role==='spectator' && __game.online.ready && __game.mode==='racing'");
 assert.equal(await spectator.ev("getComputedStyle(document.querySelector('.cartoonSpectatorBanner')).display"),'block');
 for(const view of ['chase','cockpit','close','trackside','free']){await spectator.ev("(()=>{const e=document.getElementById('onlineView');e.value='"+view+"';e.dispatchEvent(new Event('change'));})()");await sleep(500);await spectator.shot('spectator-'+view);}
 await spectator.ev("(()=>{const e=document.getElementById('onlineTarget');e.selectedIndex=1;e.dispatchEvent(new Event('change'));})()");await sleep(500);await spectator.shot('spectator-switch');assert.deepEqual(spectator.errors,[]);
 if(!uiOnly){const savedID=await b.ev('__game.online.id');await b.send('Page.reload',{});await b.wait("window.__game?.online?.ready && __game.online.role==='player' && __game.mode==='racing'",55000);assert.equal(await b.ev('__game.online.id'),savedID);await b.shot('online-reconnect');}}
 console.log('pose-match',JSON.stringify({a:x.speed,b:y.speed,aRemoteError:Math.hypot(rb.x-y.x,rb.z-y.z),bRemoteError:Math.hypot(ra.x-x.x,ra.z-x.z)}));
 }assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);console.log('MULTIPLAYER_BROWSER_PASS',out);
}finally{for(const c of clients){c.ws?.close();c.proc.kill();}await sleep(500);for(const c of clients)try{rmSync(c.profile,{recursive:true,force:true});}catch{}}
