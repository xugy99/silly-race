import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,readFile,writeFile,rm,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,extname} from 'node:path';
import {buildManifest} from '../scripts/cache/build-manifest.mjs';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const root=await mkdtemp(join(tmpdir(),'octane-cache-browser-')),profile=join(root,'profile');
const fixture=`<!doctype html><html><head><link rel="stylesheet" href="./game.css"></head><body><div id="loadStep"></div><script type="importmap">{"imports":{"three":"./three.module.js"}}</script><script type="module" src="./game.js"></script></body></html>`;
async function version(name){
 const dir=join(root,name);await mkdir(dir,{recursive:true});
 const files={'index.html':fixture,'game.css':'body{color:white}', 'three.module.js':'export const noop=1;',
 'game.js':"import {version} from './dep.mjs';window.fixture={version, common:await (await fetch('./car.glb')).text(), changed:await (await fetch('./livery.bin')).text()};",
 'dep.mjs':`export const version='${name}';`,'car.glb':'unchanged vehicle geometry','livery.bin':'livery '+name,'on-demand.bin':'late '+name};
 for(const [p,v] of Object.entries(files))await writeFile(join(dir,p),v);
 for(const [src,out] of [['boot.mjs','octane-cache-boot.mjs'],['worker.js','octane-cache-worker.js']])await copyFile(new URL('../scripts/cache/'+src,import.meta.url),join(dir,out));
 return {dir,manifest:await buildManifest(dir)};
}
const a=await version('v1'),b=await version('v2');
let current=a,offline=false,broken=false;
const requests=[];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 let path=decodeURIComponent(url.pathname).replace(/^\/silly-race\//,'')||'index.html';
 requests.push({path,hash:url.searchParams.get('__octane_hash'),release:current.manifest.release});
 if(offline){res.writeHead(503);res.end('offline');return;}
 try{
  const body=broken&&path==='on-demand.bin'?Buffer.from('tampered'):await readFile(join(current.dir,path));
  res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'public,max-age=600','Content-Length':body.length});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/silly-race/';
const proc=spawn(chrome,['--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--remote-debugging-port=19828','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const api='http://127.0.0.1:19828';const tabs=[];
async function open(){
 const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});tabs.push(ws);
 let n=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
 const send=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(JSON.stringify(m.result.exceptionDetails));return m.result.result.value;};
 const wait=async expr=>{for(let i=0;i<120;i++){if(await ev(expr))return;await sleep(250);}throw Error('timeout '+expr+' '+await ev('document.getElementById("loadStep")?.textContent'));};
 return {ev,send,wait};
}
const count=path=>requests.filter(x=>x.path===path).length;
try{
 for(let i=0;i<60;i++){try{if((await fetch(api+'/json/version')).ok)break;}catch{}await sleep(200);}
 const old=await open();await old.wait("window.fixture?.version==='v1'&&window.__octaneCache?.controlled");
 assert.equal(await old.ev('fixture.common'),'unchanged vehicle geometry');assert.equal(await old.ev('fixture.changed'),'livery v1');
 assert.equal(count('car.glb'),1);assert.equal(count('livery.bin'),1);
 await old.send('Page.reload');await old.wait("window.fixture?.version==='v1'&&window.__octaneCache?.controlled");
 assert.equal(count('car.glb'),1);assert.equal(count('livery.bin'),1);
 const oldDep=count('dep.mjs');
 current=b;
 const next=await open();await next.wait("window.fixture?.version==='v2'&&window.__octaneCache?.controlled");
 assert.equal(await next.ev('fixture.changed'),'livery v2');assert.equal(count('car.glb'),1);assert.equal(count('livery.bin'),2);assert.equal(count('dep.mjs'),oldDep+1);
 assert.equal(await old.ev("fetch('./livery.bin').then(r=>r.text())"),'livery v1');
 // Unknown response bytes must never enter the content cache.
 broken=true;assert.equal(await next.ev("fetch('./on-demand.bin').then(r=>r.status)"),503);
 broken=false;assert.equal(await next.ev("fetch('./on-demand.bin').then(r=>r.text())"),'late v2');
 await next.send('Page.reload');await next.wait("window.fixture?.version==='v2'&&window.__octaneCache?.controlled");
 assert.equal(count('car.glb'),1);assert.equal(count('livery.bin'),2);
 const prevRequests=count('car.glb');offline=true;
 await next.send('Page.reload');await next.wait("window.fixture?.version==='v2'&&window.__octaneCache?.controlled");
 assert.equal(count('car.glb'),prevRequests);
 console.log('CACHE_BROWSER_PASS cold/warm/v2/old-tab/tampered/offline',JSON.stringify({unchangedCarNetworkRequests:count('car.glb'),liveryNetworkRequests:count('livery.bin'),moduleRequests:count('dep.mjs')}));
}finally{
 for(const ws of tabs)ws.close();proc.kill();server.close();await sleep(500);try{await rm(root,{recursive:true,force:true});}catch{}
}
