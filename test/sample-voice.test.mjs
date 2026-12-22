import test from 'node:test';
import assert from 'node:assert/strict';
import {createSampleVoice} from '../src/render/audio/sample-voice.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sr=48000;
const samples=Float32Array.from({length:sr},(_,i)=>Math.sin(2*Math.PI*100*i/sr));
const row={rpm:3000,nativeRpm:3000,load:1,gain:.8,samples};
function render(rpm,load=1,speed=0,shifting=false,bank=[row]){
  const voice=createSampleVoice(bank,sr),state={rpm,load,speed,shifting},out=[];
  for(let block=0;block<350;block++){
    const p=voice.prepare(state,128);
    for(let i=0;i<128;i++)out.push(voice.next(state,p));
  }
  return out.slice(-24000);
}
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
const hz=a=>a.reduce((n,v,i)=>n+(i>0&&a[i-1]<0&&v>=0?1:0),0)*sr/a.length;
test('playback pitch follows crank RPM ratio, independent of speed',()=>{
  const low=render(3000),high=render(6000);
  assert.ok(Math.abs(hz(low)-100)<=2);
  assert.ok(Math.abs(hz(high)-200)<=2);
  assert.deepEqual(render(3000,1,90),low);
});
test('load and shifting cut sampled voice without changing crank pitch',()=>{
  const on=render(3000),coast=render(3000,0),shift=render(3000,1,0,true);
  assert.ok(rms(shift)<rms(on)*.5&&rms(coast)<rms(on)*.5);
  assert.ok(Math.abs(hz(shift)-hz(on))<=2);
});
test('adjacent RPM and load anchors interpolate at their physical pitch',()=>{
  const higher=Float32Array.from({length:sr},(_,i)=>Math.sin(2*Math.PI*200*i/sr));
  const bank=[{...row,load:0,gain:.2},row,{...row,rpm:6000,nativeRpm:6000,samples:higher}];
  const mix=render(4500,.7,0,false,bank);
  assert.ok(Math.abs(hz(mix)-150)<=2);
  assert.ok(mix.every(Number.isFinite)&&rms(mix)>.05);
});
for(const [kind,count] of [['mclaren',48],['puma',4]]){
  test(kind+' bundled samples match verified manifest',()=>{
    const base=new URL('../assets/audio/'+kind+'/',import.meta.url);
    const bank=JSON.parse(readFileSync(new URL('bank.json',base)));
    assert.equal(bank.samples.length,count);
    assert.equal(bank.license,'CC0-1.0');
    for(const s of bank.samples){
      const file=readFileSync(new URL(s.file,base));
      assert.equal(createHash('sha256').update(file).digest('hex'),s.sha256);
      assert.ok(s.nativeRpm>0&&s.gain>=0);
    }
  });
}
