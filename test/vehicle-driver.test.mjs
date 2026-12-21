import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleFromPreset} from '../src/simcade/index.js';
import { driverSnapshot, normalizeDriverInput } from '../src/race/vehicle-driver.mjs';

test('driver controls are normalized without altering valid analog values', () => {
  assert.deepEqual(normalizeDriverInput({ throttle: 0.3, brake: 0.2, steering: -0.4, handbrake: 0.1, aeroRequest: false }), {
    throttle: 0.3, brake: 0.2, steering: -0.4, handbrake: 0.1, aeroRequest: false
  });
  assert.deepEqual(normalizeDriverInput({ throttle: 4, brake: NaN, steering: -2, handbrake: -1 }), {
    throttle: 1, brake: 0, steering: -1, handbrake: 0
  });
  assert.deepEqual(normalizeDriverInput(), { throttle: 0, brake: 0, steering: 0, handbrake: 0 });
});

test('driver snapshots are detached and immutable, including wheel and telemetry fields', () => {
  const state = { position: { x: 3, y: 4, z: 5 }, wheels: [{ id: 'FL', rotation: 1, contact: true }] };
  const snapshot = driverSnapshot(state);
  state.position.x = 8;
  state.wheels[0].rotation = 2;
  assert.equal(snapshot.position.x, 3);
  assert.equal(snapshot.wheels[0].rotation, 1);
  assert.throws(() => { snapshot.position.x = 0; }, TypeError);
  assert.throws(() => { snapshot.wheels.push({ id: 'FR' }); }, TypeError);
  assert.throws(() => { snapshot.wheels[0].contact = false; }, TypeError);
  assert.deepEqual(driverSnapshot({ speedMps: 10 }), { speedMps: 10 });
});

test('optional rally slip demand is bounded and never latched into later manual controls',()=>{
  assert.equal(normalizeDriverInput({rallySlipTargetDeg:60}).rallySlipTargetDeg,34);
  assert.equal(normalizeDriverInput({rallySlipTargetDeg:0}).rallySlipTargetDeg,16);
  assert.equal(normalizeDriverInput({rallySlipTargetDeg:NaN}).rallySlipTargetDeg,undefined);
  const vehicle=createVehicleFromPreset('wrc_ford_puma_rally1',{setupVariant:'snow',assistPreset:'arcade_hero'});
  vehicle.setInputs({rallySlipTargetDeg:31,throttle:.4});
  assert.equal(vehicle.inputs.rallySlipTargetDeg,31);
  vehicle.setInputs({throttle:.4});
  assert.equal(vehicle.inputs.rallySlipTargetDeg,undefined);
});
