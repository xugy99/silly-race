import test from 'node:test';
import assert from 'node:assert/strict';
import {driftStep,DRIFT_MAX_ANGLE,DRIFT_MIN_SPEED,onSurface} from '../src/race/vehicle-physics.mjs';

const rally=onSurface('skoda',true);
function drive(initial,input,throttle,handbrake,time,rate=100,vehicle=rally){
  let state={rate:0,lock:0,...initial},arc=0;
  for(let i=0;i<Math.round(time*rate);i++){
    state=driftStep(vehicle,state.speed,state,input,input,throttle,handbrake,1/rate);
    arc+=state.arc;
  }
  return {...state,arc};
}
const start={speed:26,angle:0};
test('no slip in reverse, under the speed threshold or without a turn',()=>{
  for(const speed of [-4,0,DRIFT_MIN_SPEED-.1]){
    assert.equal(drive({angle:0,speed},1,1,true,.2).angle,0);
  }
  assert.equal(drive(start,0,1,true,.2).angle,0);
  assert.equal(drive(start,1,1,false,.2).angle,0);
});
test('left and right flicks are symmetric and preserve forward momentum',()=>{
  const a=drive(start,1,1,true,.18),b=drive(start,-1,1,true,.18);
  assert.equal(a.angle,-b.angle);
  assert.equal(a.arc,-b.arc);
  assert.ok(a.angle>.35 && a.angle<DRIFT_MAX_ANGLE);
  assert.ok(a.speed>start.speed*.83 && a.speed<start.speed);
});
test('power holds the drift, lifting recovers and opposite lock works fastest',()=>{
  const slide=drive(start,1,1,true,.18);
  const power=drive(slide,1,1,false,.35);
  const lift=drive(slide,0,0,false,.35);
  const catchSlide=drive(slide,-1,1,false,.35);
  assert.ok(power.angle>.38 && lift.angle<.1 && catchSlide.angle<lift.angle);
  assert.equal(drive(catchSlide,0,0,false,1).angle,0);
  assert.ok(drive(slide,1,1,true,.35).speed<power.speed);
});
test('drift response is consistent across physics step sizes',()=>{
  const run=hz=>drive(drive(start,1,1,true,.2,hz),1,1,false,.5,hz);
  const fast=run(120),slow=run(20);
  assert.ok(Math.abs(fast.angle-slow.angle)<.001);
  assert.ok(Math.abs(fast.speed-slow.speed)<.025);
  assert.ok(Math.abs(fast.arc-slow.arc)<.002);
});
test('rear pressure rises before breakaway and decays on release',()=>{
  const tap=drive(start,1,1,true,.02);
  const flick=drive(tap,1,1,true,.13);
  const release=drive(flick,1,1,false,.1);
  assert.ok(tap.angle<.04 && tap.lock>.2 && tap.lock<.65);
  assert.ok(flick.lock>.9 && flick.angle>.28 && release.lock<.25);
  assert.ok(release.angle>flick.angle);
  assert.ok(drive(start,1,1,true,.32).angle>release.angle);
});
test('speed, steering and vehicle affect how far the rear swings',()=>{
  const hold=(speed,input)=>drive(drive({speed,angle:0},1,1,true,.15),input,1,false,.8);
  assert.ok(hold(34,1).angle>hold(19,1).angle+.08);
  assert.ok(hold(34,1).angle>hold(34,.5).angle+.15);
  assert.ok(drive(start,1,1,true,.15).angle>drive(start,1,1,true,.15,100,onSurface('truck',true)).angle+.1);
});
