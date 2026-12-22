// Run with Node 22 on macOS; no playback and no existing server is required.
// Usage: node scripts/audio-audition.mjs OUTPUT_DIRECTORY
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir, mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve, dirname, extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
if(!process.argv[2])throw Error('Specify an output directory');
const output=resolve(process.argv[2]);
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'octane-audio-'));
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Silent audio audition</title>');}
  if(path!=='/three.module.js'&&(!path.startsWith('/src/')||!['.js','.mjs'].includes(extname(path)))){res.writeHead(404);return res.end();}
  const target=resolve(repo,'.'+path);
  if(target!==repo+'/three.module.js'&&!target.startsWith(repo+'/src/')){res.writeHead(403);return res.end();}
  try{res.setHeader('Content-Type','text/javascript');res.setHeader('Access-Control-Allow-Origin','*');res.end(await readFile(target));}
  catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,
  '--no-first-run','--no-default-browser-check','http://127.0.0.1:'+server.address().port
],{stdio:'ignore'});
const browserExited=once(browser,'exit');
let ws;
try{
  let port;
  for(let i=0;i<80&&!port;i++){
    try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{await sleep(250);}
  }
  if(!port)throw Error('Chrome did not start');
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const tab=tabs.find(t=>t.type==='page'&&t.url.startsWith('http://127.0.0.1:'));
  if(!tab)throw Error('Audition page not found');
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await once(ws,'open');
  await sleep(750);
  async function evaluate(expression){
    const result=await new Promise((res,rej)=>{
      const timer=setTimeout(()=>rej(Error('Offline render timed out')),90000);
      ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id===1){clearTimeout(timer);res(m);}});
      ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
    });
    if(result.error||result.result.exceptionDetails)throw Error(JSON.stringify(result));
    return result.result.result.value;
  }
  const clips=await evaluate(`(async()=>{
    const {createAudio}=await import('http://127.0.0.1:${server.address().port}/src/render/audio.js');
    const {createEngineVoice,ENGINE_VOICES}=await import('http://127.0.0.1:${server.address().port}/src/render/audio/engine-voice.mjs');
    const rate=48000, seconds=11, frames=rate*seconds;
    const keys=[
      [0, .0,.03,0], [1,.0,.03,0], [1.2,.20,.88,4], [2.5,.86,.98,17],
      [3.0,.98,1,22], [3.14,.60,.15,22], [4.25,.96,.95,35],
      [4.40,.69,.12,35], [5.75,.96,1,47], [6.1,.88,.03,47],
      [7.5,.35,0,29], [7.65,.67,.18,28], [8.1,.42,.02,24],
      [9.5,.12,.02,10], [10.5,0,.02,0], [11,0,0,0]
    ];
    const at=(t,p)=>{
      let i=0;while(i+1<keys.length-1&&keys[i+1][0]<=t)i++;
      const a=keys[i],b=keys[i+1],u=Math.min(1,(t-a[0])/(b[0]-a[0]));
      const mix=n=>a[n]+(b[n]-a[n])*u;
      return {rpm:p.idle+mix(1)*(p.redline-p.idle),load:mix(2),speed:mix(3),shifting:(t>=3&&t<3.14)||(t>=4.25&&t<4.4)||(t>=7.5&&t<7.65)};
    };
    function level(a){
      const rms=Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
      const peak=a.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
      const gain=Math.min(.12/Math.max(rms,.0001),.84/Math.max(peak,.0001));
      return a.map(v=>v*gain);
    }
    function wav(a,b){
      const samples=new Float32Array(a.length+b.length+rate);
      samples.set(a);samples.set(b,a.length+rate);
      const bytes=new Uint8Array(44+samples.length*2),d=new DataView(bytes.buffer);
      const str=(i,s)=>{for(let k=0;k<s.length;k++)bytes[i+k]=s.charCodeAt(k)};
      str(0,'RIFF');d.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');
      d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
      d.setUint32(24,rate,true);d.setUint32(28,2*rate,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
      str(36,'data');d.setUint32(40,samples.length*2,true);
      for(let i=0;i<samples.length;i++)d.setInt16(44+i*2,Math.round(samples[i]*32767),true);
      let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return btoa(s);
    }
    const result={};
    for(const [kind,p] of Object.entries(ENGINE_VOICES)){
      const offline=new OfflineAudioContext(1,frames,rate), original=window.AudioContext;
      let clock=0;
      window.AudioContext=class {constructor(){return new Proxy(offline,{get(target,k){if(k==='currentTime')return clock;const v=Reflect.get(target,k,target);return typeof v==='function'?v.bind(target):v;}})}};
      const legacy=createAudio(true);
      try{
        legacy.start();
        if(!legacy.started)throw Error('Legacy audio failed to initialize');
        for(let frame=0;frame<frames;frame+=480){
          clock=frame/rate;const s=at(clock,p);
          legacy.update(s.speed,s.load,true,{top:kind==='mclaren'?95:60},0,{
            vehicleId:kind==='mclaren'?'f1_2026':'wrc_ford_puma_rally1',chassis:{speedMps:s.speed},input:{throttle:s.load},
            drivetrain:{rpm:s.rpm,normalizedRpm:s.rpm/p.redline,gear:1,isShifting:s.shifting},wheels:[]
          });
        }
      }finally{window.AudioContext=original;}
      const a=(await offline.startRendering()).getChannelData(0);
      const voice=createEngineVoice(kind,rate),b=new Float32Array(frames);
      for(let frame=0;frame<frames;frame++)b[frame]=voice.next(at(frame/rate,p));
      for(const arr of [a,b])for(let i=0;i<rate*.08;i++){
        const gain=i/(rate*.08);arr[i]*=gain;arr[arr.length-1-i]*=gain;
      }
      result[kind]=wav(level(a),level(b));
    }
    return result;
  })()`);
  for(const [kind,data] of Object.entries(clips)){
    const path=join(output,kind+'-engine-A-B.wav');
    await writeFile(path,Buffer.from(data,'base64'));
    console.log(path);
  }
}finally{
  ws?.close();
  browser.kill();
  await browserExited.catch(()=>{});
  server.close();
  await rm(profile,{recursive:true,force:true});
}
