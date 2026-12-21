import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat, Vec3 } from '../../src/simcade/index.js';

const raycast = createAnalyticPlaneRaycaster();
const identity = new Quat();

for (const [id, setupVariant] of [['f1_2026', undefined], ['wrc_ford_puma_rally1', 'gravel'], ['wrc_ford_puma_rally1', 'tarmac']]) {
  test(`${id} ${setupVariant ?? ''} starts with static wheel loads and resets cleanly`, () => {
    const v = createVehicleFromPreset(id, {
      setupVariant, subStepHz: 120,
      customSurfaces: { asphalt_dry: { roughnessAmplitude: 0 } }
    });
    v.resetOnSurface({ x: 0, y: 0, z: 0 }, identity, raycast);
    const initial = v.getTelemetry();
    assert.equal(initial.chassis.groundedWheelCount, 4);
    assert.ok(initial.wheels.every(w => w.normalLoadN > 0 && w.compressionM > 0));
    const load = initial.wheels.reduce((sum, w) => sum + w.normalLoadN, 0);
    assert.ok(Math.abs(load - v.body.mass * 9.81) < v.body.mass * 9.81 * 0.01);
    if (setupVariant === 'tarmac') assert.equal(v.config.chassis.dimensions.nominalClearanceM, 0.11);

    v.setInputs({ throttle: 0, brake: 1, steer: 0, allowAutoReverse: false });
    for (let i = 0; i < 240; i++) {
      v.step(1 / 120, raycast);
      const telemetry = v.getTelemetry();
      assert.equal(telemetry.chassis.groundedWheelCount, 4);
      assert.ok(Math.abs(telemetry.chassis.linearVelocity.y) < 0.01);
    }
    v.setInputs({ throttle: 1, brake: 0, steer: 0.1, activeAeroXMode: true });
    for (let i = 0; i < 120; i++) v.step(1 / 120, raycast);
    v.resetOnSurface({ x: 0, y: 0, z: 0 }, identity, raycast);
    assert.deepEqual(v.getTelemetry(), initial);
  });
}

test('surface-aligned spawn initializes contact on a slope', () => {
  const v = createVehicleFromPreset('wrc_ford_puma_rally1', {
    setupVariant: 'tarmac', subStepHz: 120,
    customSurfaces: { asphalt_dry: { roughnessAmplitude: 0 } }
  });
  const orientation = Quat.fromAxisAngle(new Vec3(1, 0, 0), 0.1);
  const normal = orientation.rotateVec3(new Vec3(0, 1, 0));
  const slope = (origin, dir, maxDist) => {
    const distance = -origin.dot(normal) / dir.dot(normal);
    if (distance < 0 || distance > maxDist) return null;
    return { hit: true, distance, point: origin.addScaled(dir, distance), normal, surfaceId: 'asphalt_dry' };
  };
  v.resetOnSurface({ x: 0, y: 0, z: 0 }, orientation, slope);
  const state = v.getTelemetry();
  assert.equal(state.chassis.groundedWheelCount, 4);
  assert.ok(state.wheels.every(w => w.normalLoadN > 0 && Math.abs(Vec3.from(w.contactPoint).dot(normal)) < 1e-6));
  assert.ok(v.body.localToWorldDir(new Vec3(0, 1, 0)).dot(normal) > 0.999);
});
