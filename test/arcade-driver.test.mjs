import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from '../three.module.js';
import { createArcadeDriver } from '../src/race/arcade-driver.js';
import { dynamics } from '../src/race/race-dynamics.mjs';

test('Arcade driver forwards normalized controls, publishes state, and resets motion', () => {
  const player = {
    pos: new Vector3(), yaw: 0, speed: 0, slide: 0, motion: dynamics(),
    skid: { angle: 0 }, get drift() { return this.skid.angle; },
    gear: 1, rev: 0.2,
    car: { group: new Group(), chassis: new Group(), spinners: [], steerPivots: [], v: { mass: 1000,length:4,width:2,height:1.2 } }
  };
  const driver = createArcadeDriver(player, (dt, input) => {
    player.speed += input.throttle * dt * 10;
    player.pos.z -= player.speed * dt;
    player.car.group.position.copy(player.pos);
  });
  driver.setInput({ throttle: 2, steering: -0.5 });
  driver.step(0.1);
  const state = driver.getState();
  assert.equal(state.position.z, -0.1);
  assert.equal(state.linearVelocity.z, -1);
  assert.equal(driver.getTelemetry().input.steering, -0.5);
  driver.applyImpulse({ impulse: { x: 1000, y: 0, z: -1000 }, point: state.position });
  assert.equal(driver.getState().linearVelocity.z, -2);
  assert.equal(driver.getState().linearVelocity.x, 1);
  assert.equal(state.linearVelocity.z, -1);
  driver.reset({ position: { x: 1, y: 0, z: 2 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } });
  assert.deepEqual(driver.getState().position, { x: 1, y: 0, z: 2 });
  assert.equal(Math.hypot(...Object.values(driver.getState().linearVelocity)), 0);
  assert.equal(driver.getTelemetry().input.throttle, 0);
});
