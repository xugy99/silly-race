import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat, Vec3 } from '../../src/simcade/index.js';

const hz = 120;
const raycast = createAnalyticPlaneRaycaster();
const presets = [['f1_2026', undefined], ['wrc_ford_puma_rally1', 'tarmac'], ['wrc_ford_puma_rally1', 'gravel']];

function vehicleFor(id, setupVariant) {
  return createVehicleFromPreset(id, {
    setupVariant, subStepHz: hz, assistPreset: 'simcade_pro',
    customSurfaces: { asphalt_dry: { roughnessAmplitude: 0 } }
  });
}

test('invalid numeric inputs do not poison the physics clock or gearbox', () => {
  const vehicle = vehicleFor('f1_2026');
  vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
  const initial = vehicle.getTelemetry();
  vehicle.setInputs({ throttle: NaN, brake: Infinity, steer: -Infinity, handbrake: NaN });
  vehicle.setGear(NaN);
  vehicle.step(NaN, raycast);
  vehicle.step(Infinity, raycast);
  assert.deepEqual(vehicle.getTelemetry(), initial);
  vehicle.setInputs({ throttle: 1, brake: 0 });
  for (let i = 0; i < hz; i++) vehicle.step(1 / hz, raycast);
  assert.ok(vehicle.getTelemetry().chassis.forwardSpeedKmh > 10);
});

for (const [id, setupVariant] of presets) {
  test(`${id} ${setupVariant ?? ''} holds on a slope with the brake`, () => {
    const vehicle = vehicleFor(id, setupVariant);
    const orientation = Quat.fromAxisAngle(new Vec3(1, 0, 0), 0.1);
    const normal = orientation.rotateVec3(new Vec3(0, 1, 0));
    const slope = (origin, dir, maxDist) => {
      const distance = -origin.dot(normal) / dir.dot(normal);
      if (distance < 0 || distance > maxDist) return null;
      return { hit: true, distance, point: origin.addScaled(dir, distance), normal, surfaceId: 'asphalt_dry' };
    };
    vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, orientation, slope);
    const start = Vec3.from(vehicle.getTelemetry().chassis.position);
    vehicle.setInputs({ throttle: 0, brake: 1, allowAutoReverse: false });
    for (let i = 0; i < 60 * hz; i++) {
      vehicle.step(1 / hz, slope);
      const { position, speedMps } = vehicle.getTelemetry().chassis;
      assert.ok(Vec3.from(position).sub(start).length() < 0.05);
      assert.ok(speedMps < 0.05);
    }
  });

  test(`${id} ${setupVariant ?? ''} holds brake before reverse, then brakes before forward`, () => {
    const vehicle = vehicleFor(id, setupVariant);
    vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
    const advance = (steps, controls) => {
      vehicle.setInputs(controls);
      for (let i = 0; i < steps; i++) vehicle.step(1 / hz, raycast);
    };
    const brake = { throttle: 0, brake: 1, allowAutoReverse: true };
    advance(24, brake);
    assert.equal(vehicle.getTelemetry().drivetrain.gear, 1);
    advance(12, { throttle: 0, brake: 0 });
    advance(24, brake);
    assert.equal(vehicle.getTelemetry().drivetrain.gear, 1);
    advance(16, brake);
    assert.equal(vehicle.getTelemetry().drivetrain.gear, -1);
    advance(200, brake);
    let last = vehicle.getTelemetry().chassis.forwardSpeedKmh;
    assert.ok(last < -10);
    vehicle.setInputs({ throttle: 1, brake: 0 });
    for (let i = 0; i < 3 * hz; i++) {
      vehicle.step(1 / hz, raycast);
      const { chassis, drivetrain } = vehicle.getTelemetry();
      assert.ok(Math.abs(chassis.forwardSpeedKmh - last) < 1);
      if (last < -0.9) assert.equal(drivetrain.gear, -1);
      last = chassis.forwardSpeedKmh;
    }
    assert.ok(vehicle.getTelemetry().drivetrain.gear > 0);
    assert.ok(last > 10);
  });
}
