import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngineVoice, ENGINE_VOICES } from '../src/render/audio/engine-voice.mjs';

function render(kind, state, count=16000){
  const voice=createEngineVoice(kind,48000);
  return Float32Array.from({length:count},()=>voice.next(state));
}
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);

test('original audition voice is deterministic, finite and bounded',()=>{
  for(const kind of Object.keys(ENGINE_VOICES)){
    const state={rpm:5500,load:.85,speed:30};
    const a=render(kind,state),b=render(kind,state);
    assert.deepEqual(a,b);
    assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    assert.ok(rms(a)>.04);
  }
});
test('engine families have genuinely different waveforms, not just volume',()=>{
  const a=render('mclaren',{rpm:5500,load:.8}),b=render('puma',{rpm:5500,load:.8});
  const correlation=a.reduce((s,v,i)=>s+v*b[i],0)/(a.length*rms(a)*rms(b));
  assert.ok(Math.abs(correlation)<.85);
});
test('load increases level, shift cuts it and invalid controls remain safe',()=>{
  for(const kind of Object.keys(ENGINE_VOICES)){
    const state={rpm:5000,speed:25};
    assert.ok(rms(render(kind,{...state,load:1}).slice(6000))>rms(render(kind,{...state,load:0}).slice(6000)));
    assert.ok(rms(render(kind,{...state,load:1,shifting:true}).slice(6000))<rms(render(kind,{...state,load:1}).slice(6000)));
    assert.ok(render(kind,{rpm:NaN,load:Infinity,speed:NaN},1000).every(Number.isFinite));
  }
});
