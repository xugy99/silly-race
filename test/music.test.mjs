import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readdirSync,statSync,readFileSync} from 'node:fs';
import {COURSES} from '../src/tracks/courses.mjs';
import {createMusic,musicScene,MUSIC_TRACKS,MUSIC_VOLUME_KEY,readMusicVolume} from '../src/render/audio/music.mjs';
const assets=new URL('../assets/audio/music/',import.meta.url);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const storage=(value=null)=>({value,getItem(k){assert.equal(k,MUSIC_VOLUME_KEY);return this.value;},setItem(k,v){assert.equal(k,MUSIC_VOLUME_KEY);this.value=v;}});
function fake({gate=false,store=storage(),fetchError=false}={}){
  const calls=[],sources=[],gains=[],pending=[];
  const ctx={state:'suspended',currentTime:0,destination:{},resume(){this.state='running';return Promise.resolve();},
    createGain(){const gain={values:[],setValueAtTime(v){this.values.push(v);},setTargetAtTime(v){this.values.push(v);},cancelScheduledValues(){}};gains.push(gain);return {gain,connect(){},disconnect(){}};},
    createBufferSource(){const node={loop:false,start(_at,offset){this.offset=offset;this.active=true;},stop(){this.active=false;this.onended?.();},connect(){},disconnect(){}};sources.push(node);return node;},
    async decodeAudioData(bytes){return {duration:36,bytes};}
  };
  const fetcher=(url,{signal})=>{
    const file=url.pathname.split('/').at(-1);calls.push({file,signal});
    if(fetchError)return Promise.resolve({ok:false,status:404});
    if(gate)return new Promise(resolve=>pending.push(()=>resolve({ok:true,arrayBuffer:async()=>file})));
    return Promise.resolve({ok:true,arrayBuffer:async()=>file});
  };
  const m=createMusic({getContext:()=>ctx,fetcher,storage:store});
  return {m,ctx,calls,sources,gains,store,pending};
}
test('exactly one distinct compressed original loop per course plus menu',()=>{
  const keys=['menu',...Object.keys(COURSES)].sort();
  assert.deepEqual(Object.keys(MUSIC_TRACKS).sort(),keys);
  const files=readdirSync(assets).sort();assert.deepEqual(files,keys.map(k=>k+'.mp3').sort());
  const hashes=new Set();
  for(const file of files){
    const p=new URL(file,assets);
    assert.ok(statSync(p).size>250000&&statSync(p).size<1_500_000,file);
    const b=readFileSync(p);assert.ok(b.toString('ascii',0,3)==='ID3'||b[0]===255,file);
    hashes.add(b.toString('base64',100,5000));
  }
  assert.equal(hashes.size,10);
});
test('music scene policy excludes loading, hidden cinema, boot/results and online or offline pause',()=>{
  assert.deepEqual(musicScene('menu','cape'),{key:'menu',audible:true});
  for(const key of Object.keys(COURSES)){
    assert.deepEqual(musicScene('racing',key),{key,audible:true});
    assert.deepEqual(musicScene('countdown',key),{key,audible:true});
    assert.deepEqual(musicScene('paused',key),{key,audible:false});
    assert.deepEqual(musicScene('online-wait',key),{key,audible:false});
    assert.deepEqual(musicScene('racing',key,{onlinePaused:true}),{key,audible:false});
    assert.deepEqual(musicScene('racing',key,{loading:true}),{key,audible:false});
  }
  for(const mode of ['boot','finished'])assert.equal(musicScene(mode,'lake').key,null);
  assert.equal(musicScene('racing','lake',{filming:true}).key,null);
  assert.equal(musicScene('menu','lake',{cinema:true}).key,null);
});
test('gesture lazily fetches only active menu/track; pause and mute preserve offset; result releases music',async()=>{
  const {m,ctx,calls,sources,gains}=fake();
  m.update(musicScene('menu','cape'),true,false);await settle();assert.equal(calls.length,0);
  m.activate();await settle();assert.deepEqual(calls.map(x=>x.file),['menu.mp3']);
  assert.equal(m.status().playing,true);assert.equal(sources[0].loop,true);
  for(let i=0;i<10;i++)m.update(musicScene('menu','lake'),true,false);
  assert.equal(calls.length,1);
  ctx.currentTime=2;m.update(musicScene('countdown','cape'),true,false);await settle();
  assert.deepEqual(calls.map(x=>x.file),['menu.mp3','cape.mp3']);assert.equal(m.status().key,'cape');
  assert.equal(sources[0].active,false);
  ctx.currentTime=7;m.update(musicScene('paused','cape'),true,false);assert.equal(m.status().playing,false);assert.equal(m.status().offset,5);
  m.update(musicScene('racing','cape'),true,false);assert.equal(m.status().playing,true);assert.equal(sources.at(-1).offset,5);
  ctx.currentTime=8;m.update(musicScene('racing','cape'),false,false);assert.equal(m.status().playing,false);
  m.update(musicScene('racing','cape'),true,false);assert.equal(sources.at(-1).offset,6);
  m.update(musicScene('racing','cape'),true,true);assert.equal(m.status().playing,false);
  m.update(musicScene('racing','cape'),true,false);assert.equal(m.status().playing,true);
  assert.equal(calls.length,2);assert.ok(gains.some(x=>x.values.includes(0)));
  m.update(musicScene('finished','cape'),true,false);assert.equal(m.status().playing,false);assert.equal(m.status().duration,0);
});
test('zero volume persists and avoids fetch; volume changes independently of engine level',async()=>{
  const store=storage('0');const {m,calls}=fake({store});assert.equal(readMusicVolume(store),0);
  m.update(musicScene('menu','lake'),true,false);m.activate();await settle();assert.equal(calls.length,0);
  m.setVolume(.7);await settle();assert.equal(store.value,'0.7');assert.equal(m.status().playing,true);
  m.setVolume(0);assert.equal(m.status().playing,false);assert.equal(store.value,'0');
  m.setVolume(.3);assert.equal(m.status().playing,true);assert.equal(calls.length,1);assert.equal(m.volume,.3);
});
test('aborts stale downloads during transition and never plays stale result',async()=>{
  const {m,calls,pending,sources}=fake({gate:true});
  m.update(musicScene('menu','lake'),true,false);m.activate();await settle();assert.equal(calls.length,1);
  m.update(musicScene('racing','neon'),true,false);await settle();
  assert.equal(calls[0].signal.aborted,true);assert.equal(calls.length,2);
  pending[0]();await settle();assert.equal(sources.length,0);
  pending[1]();await settle();assert.equal(sources.length,1);assert.equal(sources[0].buffer.bytes,'neon.mp3');
});
test('failed asset does not spin in frame loop or disrupt gameplay; next trusted gesture can retry',async()=>{
  const {m,calls}=fake({fetchError:true});
  m.update(musicScene('menu','lake'),true,false);m.activate();await settle();assert.match(m.status().error,/404/);
  for(let i=0;i<100;i++)m.update(musicScene('menu','lake'),true,false);
  assert.equal(calls.length,1);m.activate();await settle();assert.equal(calls.length,2);
});
test('global launch mute prevents playback and music fetch even after a gesture',async()=>{
  const {m,calls}=fake();m.update(musicScene('menu','lake'),false,false);m.activate();await settle();
  assert.equal(calls.length,0);assert.equal(m.status().playing,false);assert.equal(m.status().unlocked,true);
  m.update(musicScene('menu','lake'),true,false);await settle();assert.equal(calls.length,1);assert.equal(m.status().playing,true);
});
