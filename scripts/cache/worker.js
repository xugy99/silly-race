/* Static same-origin resources only. Never intercept WebSocket or room/auth requests. */
const scope=new URL(self.registration.scope);
const NS='octane-cache-v1:'+scope.pathname;
const CONTENT=NS+':content',META=NS+':meta';
const hashRE=/^[a-f0-9]{64}$/;
const releaseRE=/^[a-f0-9]{24}$/;
const metaKey=name=>new URL('__octane_meta__/'+name,scope).href;
const pins=new Map(),manifests=new Map(),inflight=new Map();
let serial=Promise.resolve();
const read=async key=>{const r=await (await caches.open(META)).match(metaKey(key));return r?await r.json():null;};
const write=async(key,value)=>{const c=await caches.open(META);await c.put(metaKey(key),new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}}));};
const usable=m=>m?.schema===1&&releaseRE.test(m.release)&&m.files&&typeof m.files==='object'&&Object.entries(m.files).every(([path,v])=>path&&!path.startsWith('/')&&!path.split('/').includes('..')&&hashRE.test(v.hash)&&Number.isSafeInteger(v.size)&&v.size>=0);
async function remember(m){if(!usable(m))throw Error('Invalid manifest');manifests.set(m.release,m);await write('manifest/'+m.release,m);}
async function manifestFor(clientId){
 let release=pins.get(clientId);
 if(!release&&clientId){release=await read('pin/'+clientId);if(release)pins.set(clientId,release);}
 if(!release)release=await read('latest');
 if(!release)return null;
 if(manifests.has(release))return manifests.get(release);
 const m=await read('manifest/'+release);if(m)manifests.set(release,m);return m;
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Retain the active tabs, current release and immediately previous release.
async function prune(){
 const meta=await caches.open(META),content=await caches.open(CONTENT);
 const active=new Set((await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(c=>c.id));
 const keep=new Set([await read('latest'),await read('previous')].filter(Boolean));
 for(const key of await meta.keys()){
  const url=new URL(key.url),prefix=new URL('__octane_meta__/pin/',scope).pathname;
  if(!url.pathname.startsWith(prefix))continue;
  const id=url.pathname.slice(prefix.length);
  if(active.has(id)){const r=await read('pin/'+id);if(r)keep.add(r);}
  else{pins.delete(id);await meta.delete(key);}
 }
 const permitted=new Set();
 for(const release of keep){const m=manifests.get(release)||await read('manifest/'+release);if(m)for(const [p,v] of Object.entries(m.files))permitted.add(resourceURL(p,v.hash));}
 // Cache eviction is opportunistic, never a reason to fail initialization.
 if(permitted.size)for(const request of await content.keys())if(!permitted.has(request.url)&&!inflight.has(request.url))await content.delete(request);
 for(const key of await meta.keys()){
  const prefix=new URL('__octane_meta__/manifest/',scope).pathname,path=new URL(key.url).pathname;
  if(path.startsWith(prefix)){const release=path.slice(prefix.length);if(!keep.has(release)){manifests.delete(release);await meta.delete(key);}}
 }
}
self.addEventListener('message',e=>{
 if(e.data?.type!=='PIN_RELEASE'||!e.source?.id)return;
 const port=e.ports[0],m=e.data.manifest,id=e.source.id;
 const job=serial.catch(()=>{}).then(async()=>{
  await remember(m);pins.set(id,m.release);await write('pin/'+id,m.release);
  if(!await read('latest'))await write('latest',m.release);
 });
 serial=job.then(()=>{port?.postMessage({ok:true});return prune().catch(()=>{});},err=>port?.postMessage({ok:false,error:err.message}));
 e.waitUntil(serial);
});
async function latest(request){
 try{
  const response=await fetch(request,{cache:'no-store'});
  if(!response.ok)throw Error('Version request failed');
  const m=await response.clone().json();await remember(m);
  const last=await read('latest');if(last&&last!==m.release)await write('previous',last);
  await write('latest',m.release);return response;
 }catch(error){
  const release=await read('latest'),m=release&&await read('manifest/'+release);
  if(m)return new Response(JSON.stringify(m),{headers:{'Content-Type':'application/json'}});
  throw error;
 }
}
async function navigation(request){
 const cache=await caches.open(META),key=metaKey('index');
 try{
  const response=await fetch(request,{cache:'no-store'});
  if(!response.ok)throw Error('Navigation failed');
  // Store only canonical HTML, never the query string (room code, etc).
  try{await cache.put(key,response.clone());}catch{}
  return response;
 }catch(error){const old=await cache.match(key);if(old)return old;throw error;}
}
function resourceURL(path,hash){
 const u=new URL(path.split('/').map(encodeURIComponent).join('/'),scope);
 u.searchParams.set('__octane_hash',hash);return u.href;
}
async function verified(path,hash){
 const key=resourceURL(path,hash),store=await caches.open(CONTENT);
 const cached=await store.match(key);if(cached)return cached;
 if(!inflight.has(key)){
  inflight.set(key,(async()=>{
   const response=await fetch(key,{cache:'no-store',credentials:'same-origin'});
   if(!response.ok||response.status!==200)throw Error('Resource unavailable: '+path);
   const bytes=await response.arrayBuffer();
   const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(actual!==hash)throw Error('Release resource changed: '+path+'; reload from the menu');
   const headers=new Headers(response.headers);for(const h of ['content-encoding','transfer-encoding','vary','content-range'])headers.delete(h);
   headers.set('content-length',String(bytes.byteLength));
   const valid=new Response(bytes,{status:200,headers});
   try{await store.put(key,valid.clone());}catch{/* quota or private mode: serve checked data without persistence */}
   return valid;
  })().finally(()=>inflight.delete(key)));
 }
 return (await inflight.get(key)).clone();
}
async function ranged(response,range){
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match)return response;
 const bytes=await response.arrayBuffer(),size=bytes.byteLength;
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
 const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
 if(start> end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 const headers=new Headers(response.headers);headers.set('Content-Range',`bytes ${start}-${end}/${size}`);headers.set('Accept-Ranges','bytes');headers.set('Content-Length',String(end-start+1));
 return new Response(bytes.slice(start,end+1),{status:206,headers});
}
async function head(event,path){
 const manifest=await manifestFor(event.clientId),info=manifest?.files[path];
 if(!info)return fetch(event.request);
 const cached=await (await caches.open(CONTENT)).match(resourceURL(path,info.hash));
 const headers=new Headers(cached?.headers||{});
 if(!headers.has('Content-Type')){
  const mime={glb:'model/gltf-binary',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',js:'text/javascript',mjs:'text/javascript',json:'application/json',css:'text/css'};
  headers.set('Content-Type',mime[path.split('.').at(-1)]||'application/octet-stream');
 }
 headers.set('Content-Length',String(info.size));
 return new Response(null,{status:200,headers});
}
async function asset(event,path,url){
 // Explicit hash URLs from the generated import map remain valid for the
 // requesting document even when another tab starts a newer release.
 const explicit=url.searchParams.get('__octane_hash');
 const manifest=await manifestFor(event.clientId);
 const hash=hashRE.test(explicit||'')?explicit:manifest?.files[path]?.hash;
 if(!hash)return fetch(event.request);
 try{
  const response=await verified(path,hash),range=event.request.headers.get('Range');
  return range?ranged(response,range):response;
 }catch(error){console.warn(error.message);return new Response(error.message,{status:503,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});}
}
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(!['GET','HEAD'].includes(r.method)||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 const path=decodeURIComponent(u.pathname.slice(scope.pathname.length));
 if(r.method==='HEAD'){if(path)e.respondWith(head(e,path));return;}
 if(path==='version.json'){e.respondWith(latest(r));return;}
 if(r.mode==='navigate'&&(path===''||path==='index.html')){e.respondWith(navigation(r));return;}
 if(path.startsWith('__octane_meta__')||path==='octane-cache-worker.js')return;
 if(path)e.respondWith(asset(e,path,u));
});
