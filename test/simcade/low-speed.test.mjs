import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster } from '../../src/simcade/index.js';

const raycast = createAnalyticPlaneRaycaster({ groundY: 0, surfaceResolver: 'asphalt_dry' });
const presets = [['f1_2026', undefined], ['wrc_ford_puma_rally1', 'tarmac']];

function settledVehicle(presetId, setupVariant, hz, gear = 1) {
  const vehicle = createVehicleFromPreset(presetId, {
    setupVariant,
    assistPreset: 'simcade_pro',
    subStepHz: hz,
    customSurfaces: { asphalt_dry: { roughnessAmplitude: 0 } }
  });
  vehicle.resetPose({ x: 0, y: vehicle.config.chassis.dimensions.nominalClearanceM, z: 0 });
  vehicle.setGear(gear);
  vehicle.setInputs({ throttle: 0, brake: 1, steer: 0, handbrake: 0, allowAutoReverse: false });
  for (let i = 0; i < 2 * hz; i++) vehicle.step(1 / hz, raycast);
  return vehicle;
}

for (const [presetId, setupVariant] of presets) {
  for (const hz of [120, 180]) {
    for (const [label, gear, brake] of [['neutral', 0, 0], ['idle', 1, 0], ['brake', 1, 1]]) {
      test(`${presetId} ${hz} Hz ${label} holds on level ground for 60 s`, () => {
        const vehicle = settledVehicle(presetId, setupVariant, hz, gear);
        const start = vehicle.getTelemetry().chassis.position;
        vehicle.setInputs({ throttle: 0, brake });
        for (let i = 0; i < 60 * hz; i++) {
          vehicle.step(1 / hz, raycast);
          const { position } = vehicle.getTelemetry().chassis;
          assert.ok(Math.hypot(position.x - start.x, position.z - start.z) <= 0.05);
        }
      });
    }
    for (const throttle of [0.1, 1]) {
      test(`${presetId} ${hz} Hz launches forward with throttle ${throttle}`, () => {
        const vehicle = settledVehicle(presetId, setupVariant, hz);
        vehicle.setInputs({ throttle, brake: 0 });
        for (let i = 0; i < 3 * hz; i++) {
          vehicle.step(1 / hz, raycast);
          const telemetry = vehicle.getTelemetry();
          assert.ok(telemetry.chassis.forwardSpeedKmh >= -0.036, `Unintended reverse at step ${i}`);
          assert.ok(telemetry.drivetrain.gear > 0);
        }
        assert.ok(vehicle.getTelemetry().chassis.forwardSpeedKmh > 1);
      });
    }
  }
}
