const expected=document.querySelector('meta[name="octane-release"]')?.content;
const base=new URL('.',location.href);
const status=message=>{const node=document.getElementById('loadStep');if(node)node.textContent=message;};
const timeout=(promise,ms)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('cache initialization timed out')),ms))]);
async function manifest(){
 const url=new URL('version.json',base);url.searchParams.set('check',String(Date.now()));
 const response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error('Version check failed ('+response.status+')');
 const data=await response.json();
 if(data.schema!==1||!data.release||!data.files)throw Error('Invalid release manifest');
 return data;
}
async function pin(data){
 if(!('serviceWorker' in navigator)||!('caches' in window)||!isSecureContext)return false;
 const registration=await timeout(navigator.serviceWorker.register(new URL('octane-cache-worker.js',base),{scope:base.pathname,updateViaCache:'none'}),10000);
 await timeout(navigator.serviceWorker.ready,10000);
 if(!navigator.serviceWorker.controller)await timeout(new Promise(resolve=>{
  navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});
  if(navigator.serviceWorker.controller)resolve();
 }),10000);
 const controller=navigator.serviceWorker.controller||registration.active;
 if(!controller)return false;
 await timeout(new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  channel.port1.onmessage=e=>{channel.port1.close();e.data?.ok?resolve():reject(Error(e.data?.error||'Cannot pin release'));};
  controller.postMessage({type:'PIN_RELEASE',manifest:data},[channel.port2]);
 }),10000);
 return true;
}
async function styles(){
 const links=[...document.querySelectorAll('link[data-octane-style]')];
 await Promise.all(links.map(link=>new Promise((resolve,reject)=>{
  link.onload=resolve;link.onerror=()=>reject(Error('Stylesheet could not load'));link.href=link.dataset.octaneStyle;
 })));
}
async function boot(){
 status('Checking game version…');
 let data;
 try{data=await manifest();}catch(e){
  // If the version endpoint is unavailable, the versioned module URLs in
  // this HTML remain valid; an installed worker can still serve pinned assets.
  console.warn('Version check unavailable',e.message);
  try{data=JSON.parse(document.getElementById('octane-build-manifest')?.textContent||'null');}catch{}
 }
 if(data&&data.release!==expected){
  const url=new URL(location.href);
  if(url.searchParams.get('__octane_release')===data.release)throw Error('New release is still propagating. Reload in a moment.');
  url.searchParams.set('__octane_release',data.release);location.replace(url);return;
 }
 if(data){
  try{window.__octaneCache={release:data.release,controlled:await pin(data)};}
  catch(e){console.warn('Local cache unavailable',e.message);window.__octaneCache={release:data.release,controlled:false};}
 }
 const url=new URL(location.href);if(url.searchParams.has('__octane_release')){url.searchParams.delete('__octane_release');history.replaceState(null,'',url);}
 await styles();
 await import('./game.js');
}
boot().catch(error=>{status(error.message+' — reload to retry');console.error(error);});
