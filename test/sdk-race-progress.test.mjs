import test from 'node:test';
import assert from 'node:assert/strict';
import { createSdkRaceProgress } from '../src/race/sdk-race-progress.mjs';

const progress=()=>createSdkRaceProgress({length:800,sectors:8,sampleSpacing:4});
const step=(race,s,legal=true,hasLap=false)=>race.observe({s,legal,travel:5,hasLap});

test('legal ordered sectors produce one lap only after the full route',()=>{
  const race=progress();
  race.reset(10);
  for(let s=15;s<800;s+=5)assert.equal(step(race,s),null);
  assert.equal(race.status.mask,255);
  assert.equal(step(race,0),'lap');
  assert.deepEqual(race.status,{s:0,mask:1});
  assert.equal(step(race,5),null);
  for(let s=10;s<800;s+=5)assert.equal(step(race,s),null);
  assert.equal(step(race,0,true,true),'lap');
  assert.equal(step(race,795,true,true),'reverse');
  assert.equal(race.status.s,795);
});

test('off-road and skipped checkpoints cannot award a lap',()=>{
  const race=progress();
  race.reset(10);
  for(let s=15;s<800;s+=5)step(race,s,s<95||s>105);
  assert.equal(race.status.mask,1);
  assert.equal(step(race,0),null);
  assert.equal(race.status.mask,1);
});

test('rescue preserves earned checkpoints and relocates without forward ranking gain',()=>{
  const race=progress();
  race.reset(10);
  for(let s=15;s<=155;s+=5)step(race,s);
  assert.equal(race.status.mask,3);
  race.relocate(120,true);
  assert.deepEqual(race.status,{s:120,mask:3});
  race.relocate(795,false);
  assert.deepEqual(race.status,{s:120,mask:3});
  assert.equal(step(race,0),null);
  assert.equal(race.status.mask,3);
  assert.equal(race.status.s,120);
});

test('reverse across the start and a jump in route projection do not gain a lap',()=>{
  const race=progress();
  race.reset(5);
  assert.equal(step(race,0),null);
  assert.equal(step(race,795),'reverse');
  assert.equal(race.status.s,0);
  race.reset(5);
  assert.equal(race.observe({s:400,legal:true,travel:.2}),null);
  assert.deepEqual(race.status,{s:5,mask:0});
});
