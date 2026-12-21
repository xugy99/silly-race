import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimcadeAutopilot } from '../src/race/simcade-autopilot.mjs';

const track={
  N:100,ds:10,length:1000,
  pos:Array.from({length:100},(_,i)=>({x:0,z:-i*10})),
  kAbs:Array.from({length:100},()=>0),
  sToIdx:s=>Math.floor(s/10)%100
};
const player={pos:{x:0,z:0},s:0,idx:0,lat:0,yaw:0,speed:30};
const planner=(kind,weather='clear',snow=false)=>createSimcadeAutopilot({track,kind,
  wheelbase:kind==='mclaren'?3.6:2.6,halfWidth:7,snow,weather});

test('SDK autopilot outputs normal analog controls with surface and traffic speed limits',()=>{
  const puma=planner('puma'),f1=planner('mclaren'),wet=planner('puma','rain');
  assert.ok(puma(player,[]).throttle>0);
  assert.ok(wet(player,[]).brake>0);
  assert.ok(f1({...player,speed:50},[]).throttle>0);
  const traffic=[{s:12,lat:0,speed:5}];
  assert.ok(puma(player,traffic).brake>0);
  const otherLane=[{s:12,lat:5,speed:5}];
  assert.equal(puma(player,otherLane).brake,0);
  assert.ok(puma(player,[],true).brake>0);
});

test('SDK autopilot steers toward the sampled route and changes direction at low speed',()=>{
  const drive=planner('puma');
  const right={...player,pos:{x:4,z:0},lat:4};
  assert.ok(drive(right,[]).steering<0);
  const reversed={...player,yaw:Math.PI,speed:20};
  const input=drive(reversed,[]);
  assert.ok(Math.abs(input.steering)===1&&input.brake>0&&input.throttle===0);
  const snow=planner('puma','clear',true);
  assert.ok(snow(player,[]).brake>0);
});
