import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
const dir=resolve(process.env.OCTANE_CACHE_GAME_DIR||'dist');
const root=await mkdtemp(join(tmpdir(),'octane-cache-game-'));
const requests=[];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp4':'video/mp4','.flac':'audio/flac','.ttf':'font/ttf'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=decodeURIComponent(u.pathname).replace(/^\/silly-race\//,'')||'index.html';
 try{
  const file=join(dir,p),info=await stat(file);if(!info.isFile())throw Error('not file');
  requests.push({path:p,method:req.method,bytes:req.method==='HEAD'?0:info.size,hash:u.searchParams.get('__octane_hash')});
  const body=await readFile(file);
  res.writeHead(200,{'Content-Type':types[extname(p)]||'application/octet-stream','Cache-Control':'public,max-age=600','Content-Length':body.length});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/silly-race/?demo=0&mute=1&lowfx=1&car=mclaren&track=lake';
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--window-size=960,540','--remote-debugging-port=19829','--user-data-dir='+join(root,'profile'),'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),api='http://127.0.0.1:19829';let ws;
try{
 for(let i=0;i<60;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(200);}
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
 ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let n=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 const wait=async expr=>{for(let i=0;i<240;i++){if(await ev(expr))return;if(errors.length)throw Error(errors.join('\n'));await sleep(250);}throw Error('timeout '+expr+' '+await ev('document.getElementById("loadStep")?.textContent'));};
 await send('Runtime.enable');await send('Page.enable');
 await wait("window.__game?.ready && window.__octaneCache?.controlled && !document.getElementById('startbtn').disabled");
 await sleep(1200);
 const cold=requests.slice(),coldAssets=cold.filter(r=>r.method==='GET'&&r.path.endsWith('.glb'));
 assert.ok(coldAssets.length>0,'actual model was requested');
 const count=p=>requests.filter(r=>r.path===p&&r.method==='GET').length;
 const before=new Map(coldAssets.map(r=>[r.path,count(r.path)]));
 await send('Page.reload');await wait("window.__game?.ready && window.__octaneCache?.controlled && !document.getElementById('startbtn').disabled");
 await sleep(1200);
 for(const [p,n] of before)assert.equal(count(p),n,'model downloaded again: '+p);
 const warm=requests.slice(cold.length);
 assert.deepEqual(errors,[]);
 console.log('GAME_CACHE_BROWSER_PASS',JSON.stringify({coldRequests:cold.length,coldBytes:cold.reduce((s,r)=>s+r.bytes,0),warmRequests:warm.length,warmBytes:warm.reduce((s,r)=>s+r.bytes,0),glbs:[...before.keys()]}));
}finally{ws?.close();chrome.kill();server.close();await sleep(500);try{await rm(root,{recursive:true,force:true});}catch{}}
