import test from 'node:test';
import assert from 'node:assert/strict';
import { createRescueController } from '../src/race/rescue.mjs';

const hz=120;
const initial={s:10,idx:2,position:{x:1,y:2,z:3},normal:[0,1,0]};
const latest={...initial,s:20,idx:4};
const unsafe={...initial,s:90,idx:18};

test('persistent rollover waits in fixed simulation steps and returns the last legal pose',()=>{
  const rescue=createRescueController();
  rescue.reset(initial);
  rescue.observe(1/hz,{legalPose:latest,overturned:false,stuck:false});
  for(let i=0;i<100;i++)rescue.observe(1/hz,{legalPose:unsafe,overturned:true,stuck:false});
  assert.equal(rescue.waiting,false);
  rescue.observe(1/hz,{overturned:false,stuck:false});
  for(let i=0;i<151;i++)rescue.observe(1/hz,{legalPose:unsafe,overturned:true,stuck:false});
  assert.equal(rescue.waiting,true);
  assert.equal(rescue.status.reason,'rollover');
  assert.equal(rescue.status.safeS,20);
  for(let i=0;i<179;i++)assert.equal(rescue.advance(1/hz),null);
  assert.deepEqual(rescue.advance(1/hz),latest);
  assert.equal(rescue.status.count,1);
  assert.equal(rescue.request('manual'),false);
});

test('stuck detection and manual rescue require a safe pose and respect cooldown',()=>{
  const rescue=createRescueController();
  assert.equal(rescue.request('manual'),false);
  rescue.reset(initial);
  for(let i=0;i<360;i++)rescue.observe(1/hz,{overturned:false,stuck:true});
  if(!rescue.waiting)rescue.observe(1/hz,{overturned:false,stuck:true});
  assert.ok(rescue.waiting);
  assert.equal(rescue.status.reason,'stuck');
  assert.deepEqual(rescue.advance(1.5),initial);
  for(let i=0;i<181;i++)rescue.observe(1/hz,{legalPose:latest,overturned:false,stuck:false});
  assert.equal(rescue.request('manual'),true);
  assert.equal(rescue.status.reason,'manual');
  assert.deepEqual(rescue.advance(1.5),latest);
  assert.equal(rescue.status.count,2);
  rescue.reset(initial);
  assert.equal(rescue.status.count,0);
});
