import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixedClock, createSnapshotInterpolator, FIXED_STEP } from '../src/race/simulation-clock.mjs';

test('fixed clock executes exactly 120 steps per second over variable frames', () => {
  const clock = createFixedClock();
  let steps = 0;
  const step = dt => { assert.equal(dt, FIXED_STEP); steps++; };
  for (let i = 0; i < 60; i++) clock.advance(1 / 60, step);
  assert.equal(steps, 120);
  assert.equal(clock.time, 1);
  for (let i = 0; i < 30; i++) {
    clock.advance(1 / 90, step);
    clock.advance(1 / 45, step);
  }
  assert.equal(steps, 240);
  assert.equal(clock.time, 2);
  assert.equal(clock.eligible, true);
});

test('fixed clock drops excess whole steps and flags a severe stall', () => {
  const clock = createFixedClock();
  let steps = 0;
  const step = () => steps++;
  const stalled = clock.advance(1, step);
  assert.equal(steps, 12);
  assert.equal(stalled.time, 0.1);
  assert.equal(stalled.discardedSec, 0.9);
  assert.equal(stalled.severeStall, true);
  assert.equal(stalled.eligible, false);
  const next = clock.advance(1 / 60, step);
  assert.equal(next.steps, 2);
  assert.equal(next.eligible, false);
  clock.reset();
  assert.equal(clock.time, 0);
  assert.equal(clock.eligible, true);
});

test('a severe stall invalidates the record before any catch-up race step',()=>{
  const clock=createFixedClock();
  const observed=[];
  clock.advance(.35,()=>observed.push(clock.eligible));
  assert.equal(observed.length,12);
  assert.ok(observed.every(value=>value===false));
});

test('pause clears the fractional backlog and does not advance race time', () => {
  const clock = createFixedClock();
  let steps = 0;
  const step = () => steps++;
  assert.equal(clock.advance(FIXED_STEP / 2, step).alpha, 0.5);
  clock.advance(30, step, { active: false });
  assert.equal(clock.advance(FIXED_STEP / 2, step).steps, 0);
  assert.equal(steps, 0);
  assert.equal(clock.eligible, true);
  assert.equal(clock.advance(FIXED_STEP / 2, step).steps, 1);
  assert.equal(clock.time, FIXED_STEP);
});

function state(x, rotation, quaternion = { x: 0, y: 0, z: 0, w: 1 }) {
  return {
    position: { x, y: 0, z: 0 }, quaternion,
    linearVelocity: { x: 1, y: 0, z: 0 }, angularVelocity: { x: 0, y: 0, z: 0 },
    wheels: [{ id: 'FL', rotation, steering: 0, compression: x / 20, contact: true,
      position: { x, y: 0.2, z: 0 }, quaternion }]
  };
}

test('interpolation handles quaternion signs, wrapped wheel rotation, and reset', () => {
  const interpolator = createSnapshotInterpolator();
  interpolator.reset(state(0, 2 * Math.PI - 0.1));
  interpolator.push(state(2, 0.1, { x: 0, y: 0, z: 0, w: -1 }));
  const middle = interpolator.sample(0.5);
  assert.equal(middle.position.x, 1);
  assert.equal(middle.wheels[0].position.x, 1);
  assert.ok(Math.abs(middle.wheels[0].rotation - 2 * Math.PI) < 1e-8);
  assert.equal(Math.abs(middle.quaternion.w), 1);
  assert.equal(middle.wheels[0].compression, 0.05);
  assert.ok(Object.isFrozen(middle.wheels));
  interpolator.reset(state(100, 0));
  assert.equal(interpolator.sample(0.5).position.x, 100);
});
