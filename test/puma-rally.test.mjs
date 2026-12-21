import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { pumaPhysicsOverrides, pumaSurfacesForSetup, resolveSimcadeAssists } from '../src/race/simcade-presets.mjs';
import { GAME_SURFACES } from '../src/tracks/physical-surfaces.mjs';
import { createSimcadeInputFilter } from '../src/race/driving-controls.mjs';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat, ASSIST_PRESETS } from '../src/simcade/index.js';

const art = createVehicleCatalog().puma;
const hz = 120;

function measureSetup(setup, surface) {
  const raycast = createAnalyticPlaneRaycaster({ surfaceResolver: () => surface });
  const vehicle = createVehicleFromPreset('wrc_ford_puma_rally1', {
    setupVariant: setup, subStepHz: hz, assistPreset: resolveSimcadeAssists('sport').profile,
    tuningOverrides: pumaPhysicsOverrides(art, setup), customSurfaces: pumaSurfacesForSetup(setup, {})
  });
  vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
  vehicle.setInputs({ throttle: 1, allowAutoReverse: false });
  let steps = 0;
  while (steps < 20 * hz && vehicle.getTelemetry().chassis.forwardSpeedKmh < 60) {
    vehicle.step(1 / hz, raycast);
    steps++;
  }
  assert.ok(vehicle.getTelemetry().chassis.forwardSpeedKmh >= 60);
  const launch = steps / hz, start = vehicle.getTelemetry().chassis.position;
  vehicle.setInputs({ throttle: 0, brake: 1 });
  for (let i = 0; i < 20 * hz && vehicle.getTelemetry().chassis.forwardSpeedKmh > .5; i++) {
    vehicle.step(1 / hz, raycast);
  }
  const stop = vehicle.getTelemetry().chassis;
  assert.ok(stop.forwardSpeedKmh <= .5);
  const stoppingDistance = Math.hypot(stop.position.x - start.x, stop.position.z - start.z);
  vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
  vehicle.body.linearVelocity.set(0, 0, -16);
  for (const wheel of vehicle.suspension.wheels) wheel.angularVelocityRad = 16 / wheel.tireCfg.radiusM;
  vehicle.setInputs({ throttle: .45, brake: 0, steer: .25, allowAutoReverse: false });
  let minGround = 4, maxBottoming = 0;
  for (let i = 0; i < 3 * hz; i++) {
    vehicle.step(1 / hz, raycast);
    const t = vehicle.getTelemetry().chassis;
    minGround = Math.min(minGround, t.groundedWheelCount);
    maxBottoming = Math.max(maxBottoming, t.bottomingIntensity);
  }
  return { launch, stoppingDistance, minGround, maxBottoming };
}

test('Puma gravel setup keeps contact on rough gravel and snow compound trades asphalt grip for snow grip', () => {
  const gravel = measureSetup('gravel', 'gravel_loose');
  const tarmacOnGravel = measureSetup('tarmac', 'gravel_loose');
  assert.ok(gravel.minGround >= 3 && gravel.minGround > tarmacOnGravel.minGround);
  assert.ok(gravel.maxBottoming < .05);
  const snow = measureSetup('snow', 'snow_ice');
  const gravelOnSnow = measureSetup('gravel', 'snow_ice');
  const tarmacOnSnow = measureSetup('tarmac', 'snow_ice');
  assert.ok(snow.launch < tarmacOnSnow.launch && snow.launch < gravelOnSnow.launch);
  assert.ok(snow.stoppingDistance < tarmacOnSnow.stoppingDistance && snow.stoppingDistance < gravelOnSnow.stoppingDistance);
  assert.equal(snow.minGround, 4);
  const snowOnAsphalt = measureSetup('snow', 'asphalt_dry');
  const asphalt = measureSetup('tarmac', 'asphalt_dry');
  assert.ok(snowOnAsphalt.stoppingDistance > asphalt.stoppingDistance);
});

function brakeFrom72(setup, surface) {
  const raycast = createAnalyticPlaneRaycaster({
    surfaceResolver: x => surface === 'split' ? (x < 0 ? 'ice' : 'snow_packed') : surface
  });
  const vehicle = createVehicleFromPreset('wrc_ford_puma_rally1', {
    setupVariant: setup, subStepHz: hz, assistPreset: resolveSimcadeAssists('sport').profile,
    tuningOverrides: pumaPhysicsOverrides(art, setup),
    customSurfaces: pumaSurfacesForSetup(setup, GAME_SURFACES)
  });
  vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
  vehicle.body.linearVelocity.set(0, 0, -20);
  for (const wheel of vehicle.suspension.wheels) wheel.angularVelocityRad = 20 / wheel.tireCfg.radiusM;
  vehicle.setInputs({ throttle: 0, brake: 1, allowAutoReverse: false });
  let maxYaw = 0, maxLateral = 0, minGround = 4, forces;
  for (let i = 0; i < 20 * hz && vehicle.getTelemetry().chassis.speedKmh > .5; i++) {
    if (surface === 'split') {
      const t = vehicle.getTelemetry().chassis, q = t.quaternion;
      const heading = Math.atan2(2 * (q.w * q.y + q.z * q.x), 1 - 2 * (q.y * q.y + q.x * q.x));
      const steering = Math.max(-.75, Math.min(.75, heading * 1.8 - t.position.x * .035 + t.sideslipAngleDeg * .015));
      vehicle.setInputs({ steer: steering });
    }
    vehicle.step(1 / hz, raycast);
    const t = vehicle.getTelemetry();
    maxYaw = Math.max(maxYaw, Math.abs(t.chassis.angularVelocity.y));
    maxLateral = Math.max(maxLateral, Math.abs(t.chassis.position.x));
    minGround = Math.min(minGround, t.chassis.groundedWheelCount);
    if (i === 35) forces = t.wheels;
  }
  const stop = vehicle.getTelemetry().chassis;
  assert.ok(stop.speedKmh <= .5);
  return { vehicle, raycast, distance: Math.hypot(stop.position.x, stop.position.z), maxYaw, maxLateral, minGround, forces };
}

test('Puma stops farther on wet asphalt, loose snow and ice at equal speed', () => {
  const dry = brakeFrom72('tarmac', 'asphalt_dry'), wet = brakeFrom72('tarmac', 'asphalt_wet');
  assert.ok(wet.distance > dry.distance * 1.2);
  const packed = brakeFrom72('snow', 'snow_packed');
  const loose = brakeFrom72('snow', 'snow_loose');
  const ice = brakeFrom72('snow', 'ice');
  assert.ok(ice.distance > loose.distance && loose.distance > packed.distance);
  for (const run of [dry, wet, packed, loose, ice]) assert.equal(run.minGround, 4);
});

test('Puma split ice and packed snow braking has independent tire forces and can drive away', () => {
  const run = brakeFrom72('snow', 'split');
  const [fl, fr, rl, rr] = run.forces;
  assert.deepEqual(run.forces.map(w => w.surfaceId), ['ice', 'snow_packed', 'ice', 'snow_packed']);
  assert.ok(run.forces.every(w => w.normalLoadN > 0 && w.longitudinalForceN < 0));
  assert.ok(Math.abs(fr.longitudinalForceN / fr.normalLoadN) > Math.abs(fl.longitudinalForceN / fl.normalLoadN));
  assert.ok(Math.abs(rr.longitudinalForceN / rr.normalLoadN) > Math.abs(rl.longitudinalForceN / rl.normalLoadN));
  assert.ok(run.maxYaw > .1 && run.maxYaw < 1);
  assert.ok(run.maxLateral < 1);
  assert.equal(run.minGround, 4);
  run.vehicle.setInputs({ throttle: .5, brake: 0, steer: 0 });
  for (let i = 0; i < 3 * hz; i++) run.vehicle.step(1 / hz, run.raycast);
  const after = run.vehicle.getTelemetry().chassis;
  assert.ok(after.forwardSpeedKmh > 10 && after.groundedWheelCount === 4);
});

test('Puma original accessible preset low-grip digital countersteer recovers a physical drift', () => {
  for (const surface of ['gravel_loose', 'snow_packed', 'snow_loose', 'ice']) {
    function drive(lowGrip) {
      const setup = surface === 'gravel_loose' ? 'gravel' : 'snow';
      const raycast = createAnalyticPlaneRaycaster({ surfaceResolver: () => surface });
      const vehicle = createVehicleFromPreset('wrc_ford_puma_rally1', {
        setupVariant: setup, subStepHz: hz, assistPreset: ASSIST_PRESETS.simcade_accessible,
        tuningOverrides: pumaPhysicsOverrides(art, setup), customSurfaces: pumaSurfacesForSetup(setup, GAME_SURFACES)
      });
      const filter = createSimcadeInputFilter('puma');
      vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), raycast);
      vehicle.body.linearVelocity.set(0, 0, -16);
      for (const wheel of vehicle.suspension.wheels) wheel.angularVelocityRad = 16 / wheel.tireCfg.radiusM;
      let peakSlip = 0, slideSteps = 0, maxYaw = 0, minGround = 4;
      for (let i = 0; i < 8 * hz; i++) {
        const time = i / hz, t = vehicle.getTelemetry().chassis;
        const beta = t.sideslipAngleDeg;
        const steering = time < .7 ? 1 : Math.abs(beta) > 4 ? Math.sign(beta) : 0;
        const throttle = time < .7 || time > 3.5 ? 1 : 0;
        const handbrake = time >= .2 && time < .7 ? 1 : 0;
        const input = filter.update({ steering, throttle, brake: 0, handbrake }, 1 / hz, {
          speedMps: t.forwardSpeedKmh / 3.6, sideslipDeg: beta, lowGrip,
          sources: { steering: 'keyboard', throttle: 'keyboard' }
        });
        vehicle.setInputs({ steer: input.steering, throttle: input.throttle, brake: 0, handbrake });
        vehicle.step(1 / hz, raycast);
        const after = vehicle.getTelemetry().chassis;
        peakSlip = Math.max(peakSlip, Math.abs(after.sideslipAngleDeg));
        if (Math.abs(after.sideslipAngleDeg) > 10) slideSteps++;
        maxYaw = Math.max(maxYaw, Math.abs(after.angularVelocity.y));
        minGround = Math.min(minGround, after.groundedWheelCount);
      }
      const final = vehicle.getTelemetry().chassis;
      return { peakSlip, slideSteps, maxYaw, minGround, slip: Math.abs(final.sideslipAngleDeg), speed: final.forwardSpeedKmh };
    }
    const before = drive(false), after = drive(true);
    assert.ok(after.peakSlip > 10 && after.peakSlip < 30, surface);
    assert.ok(after.slideSteps > hz / 4, surface);
    assert.ok(after.maxYaw < before.maxYaw && after.speed > before.speed, surface);
    assert.ok(after.slip < 4 && after.speed > 60 && after.minGround >= 3, surface);
  }
});
