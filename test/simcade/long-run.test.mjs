import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat } from '../../src/simcade/index.js';

const hz = 120;
const cases = [
  ['f1_2026', undefined, 'asphalt_dry'],
  ['wrc_ford_puma_rally1', 'tarmac', 'asphalt_dry'],
  ['wrc_ford_puma_rally1', 'gravel', 'gravel_loose']
];

for (const [id, setupVariant, surface] of cases) {
  test(`${id} ${surface} stays finite for 30 simulated minutes`, () => {
    const vehicle = createVehicleFromPreset(id, { setupVariant, subStepHz: hz, assistPreset: 'simcade_pro' });
    const raycast = createAnalyticPlaneRaycaster({ surfaceResolver: surface });
    vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
    for (let i = 0; i < 1800 * hz; i++) {
      const cycle = Math.floor(i / (30 * hz));
      const t = (i % (30 * hz)) / hz;
      let throttle = 0, brake = 0, steer = 0;
      if (t < 3) throttle = 0.1;
      else if (t < 10) throttle = 1;
      else if (t < 15) {
        throttle = 0.25;
        steer = cycle % 2 ? 0.06 : -0.06;
      } else if (t < 22) brake = 1;
      vehicle.setInputs({ throttle, brake, steer, handbrake: 0, allowAutoReverse: false });
      vehicle.step(1 / hz, raycast);
      const { chassis, wheels } = vehicle.getTelemetry();
      const values = [
        ...Object.values(chassis.position), ...Object.values(chassis.quaternion),
        ...Object.values(chassis.linearVelocity), ...Object.values(chassis.angularVelocity),
        ...wheels.flatMap(w => [w.normalLoadN, w.angularVelocityRad, w.slipRatio, w.longitudinalForceN, w.lateralForceN])
      ];
      assert.ok(values.every(Number.isFinite), `Nonfinite state at step ${i}`);
      assert.ok(chassis.speedKmh < 450 && Math.abs(chassis.position.y) < 2);
      assert.ok(Math.hypot(...Object.values(chassis.angularVelocity)) < 20);
    }
  });
}
