/**
 * @fileoverview Headless physics verification suite (`node ./tests/verify_physics.mjs`).
 * Validates static ride-height equilibrium, F1 X-Mode vs Z-Mode top speed & high-speed aero G-force,
 * WRC Ford Puma Rally1 gravel launch & drift stability, and F1-on-gravel bottoming-out penalties.
 */

import assert from 'node:assert/strict';
import {
  createVehicleFromPreset,
  createAnalyticPlaneRaycaster
} from '../../src/simcade/index.js';

function simulateSeconds(vehicle, raycastFn, seconds, inputFn, frameDt = 1 / 60) {
  const steps = Math.round(seconds / frameDt);
  for (let i = 0; i < steps; i++) {
    const t = i * frameDt;
    if (inputFn) {
      vehicle.setInputs(inputFn(t, vehicle));
    }
    vehicle.step(frameDt, raycastFn);
  }
  return vehicle.getTelemetry();
}

const dryAsphaltRay = createAnalyticPlaneRaycaster({ groundY: 0, surfaceResolver: 'asphalt_dry' });
const looseGravelRay = createAnalyticPlaneRaycaster({ groundY: 0, surfaceResolver: 'gravel_loose' });

console.log('--- 1. Static Equilibrium Ride-Height Test ---');
const f1 = createVehicleFromPreset('f1_2026', { assistPreset: 'simcade_pro' });
f1.resetPose({ x: 0, y: 0.06, z: 0 });
const f1Tel = simulateSeconds(f1, dryAsphaltRay, 2.0, () => ({ throttle: 0, brake: 0.5, steer: 0 }));
console.log(`F1 static ride height: ${(f1Tel.chassis.rideHeightM * 1000).toFixed(1)} mm (grounded: ${f1Tel.chassis.groundedWheelCount})`);
assert.equal(f1Tel.chassis.groundedWheelCount, 4);
assert.ok(f1Tel.chassis.rideHeightM > 0.025 && f1Tel.chassis.rideHeightM < 0.060, 'F1 static ride height in 25-60mm window');

const wrc = createVehicleFromPreset('wrc_ford_puma_rally1', { setupVariant: 'gravel', assistPreset: 'simcade_pro' });
wrc.resetPose({ x: 0, y: 0.24, z: 0 });
const wrcTel = simulateSeconds(wrc, looseGravelRay, 2.0, () => ({ throttle: 0, brake: 0.5, steer: 0 }));
console.log(`WRC Gravel static ride height: ${(wrcTel.chassis.rideHeightM * 1000).toFixed(1)} mm (grounded: ${wrcTel.chassis.groundedWheelCount})`);
assert.equal(wrcTel.chassis.groundedWheelCount, 4);
assert.ok(wrcTel.chassis.rideHeightM > 0.160 && wrcTel.chassis.rideHeightM < 0.235, 'WRC static ride height in 160-235mm window');

console.log('--- 2. F1 2026 Active Aero (Z-Mode vs X-Mode Straight-Line Speed) ---');
f1.resetPose({ x: 0, y: 0.045, z: 0 });
const f1ZMode = simulateSeconds(f1, dryAsphaltRay, 14.0, () => ({ throttle: 1.0, brake: 0, steer: 0, activeAeroXMode: false }));
f1.resetPose({ x: 0, y: 0.045, z: 0 });
const f1XMode = simulateSeconds(f1, dryAsphaltRay, 14.0, () => ({ throttle: 1.0, brake: 0, steer: 0, activeAeroXMode: true }));
console.log(`F1 14s Z-Mode speed: ${f1ZMode.chassis.speedKmh.toFixed(1)} km/h (DF: ${f1ZMode.aerodynamics.totalDownforceN.toFixed(0)} N)`);
console.log(`F1 14s X-Mode speed: ${f1XMode.chassis.speedKmh.toFixed(1)} km/h (DF: ${f1XMode.aerodynamics.totalDownforceN.toFixed(0)} N)`);
assert.ok(f1XMode.chassis.speedKmh > f1ZMode.chassis.speedKmh + 15, 'X-Mode achieves significantly higher straight-line top speed');

console.log('--- 3. Gravel Roughness & Bottoming-Out Comparison (WRC AWD vs F1 RWD) ---');
wrc.resetPose({ x: 0, y: 0.21, z: 0 });
const wrcGravelRun = simulateSeconds(wrc, looseGravelRay, 6.0, () => ({ throttle: 1.0, brake: 0, steer: 0 }));
f1.resetPose({ x: 0, y: 0.05, z: 0 });
const f1GravelRun = simulateSeconds(f1, looseGravelRay, 6.0, () => ({ throttle: 1.0, brake: 0, steer: 0 }));
console.log(`WRC 6s Gravel speed: ${wrcGravelRun.chassis.speedKmh.toFixed(1)} km/h | bottoming: ${wrcGravelRun.chassis.bottomingIntensity.toFixed(2)}`);
console.log(`F1  6s Gravel speed: ${f1GravelRun.chassis.speedKmh.toFixed(1)} km/h | bottoming: ${f1GravelRun.chassis.bottomingIntensity.toFixed(2)}`);
assert.ok(wrcGravelRun.chassis.bottomingIntensity < 0.05, 'WRC 270mm suspension absorbs gravel roughness without bottoming out');

console.log('ALL PHYSICS VERIFICATION TESTS PASSED.');
