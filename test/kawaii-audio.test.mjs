import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {KAWAII_CUES,loadKawaiiBank,playKawaiiCue} from '../src/render/audio/kawaii-bank.mjs';
const root=new URL('../assets/audio/kawaii/',import.meta.url);
test('approved kawaii cue files are compact, mono 48kHz and all mapped',()=>{
  const expected=new Set(Object.values(KAWAII_CUES).map(c=>c.file));
  assert.equal(expected.size,14);
  assert.deepEqual(new Set(readdirSync(root).filter(s=>s.endsWith('.wav'))),expected);
  let total=0;
  for(const file of expected){
    const bytes=readFileSync(new URL(file,root));total+=bytes.length;
    assert.equal(bytes.toString('ascii',0,4),'RIFF');
    assert.equal(bytes.toString('ascii',8,12),'WAVE');
    assert.equal(bytes.readUInt16LE(22),1);assert.equal(bytes.readUInt32LE(24),48000);
    assert.equal(bytes.readUInt16LE(34),16);
    assert.ok(bytes.length<120000);
  }
  assert.ok(total<1024*1024);
});
test('bank loads all files once, tolerates one unavailable sample',async()=>{
  const seen=new Set();
  const ctx={decodeAudioData:async()=>({numberOfChannels:1,duration:.65})};
  const bank=await loadKawaiiBank(ctx,async url=>{
    const name=url.pathname.split('/').pop();
    assert.ok(!seen.has(name));seen.add(name);
    return {ok:name!=='08_skid_drift.wav',arrayBuffer:async()=>new ArrayBuffer(1)};
  });
  assert.equal(seen.size,14);assert.equal(bank.size,13);
});
test('samples route through master, support start cue slices and free nodes',()=>{
  const calls=[];
  const ctx={currentTime:1,createGain:()=>({gain:{value:0},connect:x=>calls.push(['gain',x]),disconnect:()=>calls.push('gain release')}),
    createBufferSource:()=>({playbackRate:{value:1},connect(){},disconnect(){calls.push('source release');},start(...args){calls.push(args);this.onended();}})};
  const master={};const bank=new Map(Object.values(KAWAII_CUES).map(c=>[c.file,{duration:1.2}]));
  for(const cue of Object.keys(KAWAII_CUES))assert.ok(playKawaiiCue(ctx,master,bank,cue));
  assert.equal(calls.filter(c=>c==='gain release').length,Object.keys(KAWAII_CUES).length);
  assert.equal(calls.filter(c=>c==='source release').length,Object.keys(KAWAII_CUES).length);
  assert.ok(calls.some(c=>Array.isArray(c)&&c[0]===1&&c[1]===.62&&c[2]===.54));
  assert.equal(playKawaiiCue(ctx,master,bank,'unknown'),false);
  assert.equal(playKawaiiCue(ctx,master,new Map(),'pickup'),false);
});
