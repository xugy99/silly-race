import test from 'node:test';
import assert from 'node:assert/strict';
import { simcadeAudioTargets } from '../src/render/simcade-audio.mjs';

const wheel = (surfaceId, isGrounded = true, skidIntensity = .5) => ({ surfaceId, isGrounded, skidIntensity });
function telemetry(wheels) {
  return { vehicleId: 'f1_2026', chassis: { speedMps: 30 }, input: { throttle: .8 },
    drivetrain: { rpm: 9000, normalizedRpm: .65, gear: 4, isShifting: false }, wheels };
}

test('engine tone uses measured shaft RPM and shift state at equal road speed', () => {
  const data = telemetry([]);
  const first = simcadeAudioTargets(data, 90);
  data.drivetrain.rpm = 4500;
  data.drivetrain.gear = 5;
  data.drivetrain.isShifting = true;
  const shifted = simcadeAudioTargets(data, 90);
  assert.equal(shifted.frequency, first.frequency / 2);
  assert.equal(shifted.gear, 5);
  assert.equal(shifted.engineGain, first.engineGain * .45);
  assert.equal(shifted.wind, first.wind);
});

test('grounded wheels contribute independently to surface sound', () => {
  const data = telemetry([wheel('asphalt_dry'), wheel('gravel_loose'), wheel('snow_packed'), wheel('snow_ice', false)]);
  const mixed = simcadeAudioTargets(data, 90);
  assert.ok(mixed.scrub > 0 && mixed.gravel > 0 && mixed.snow > 0);
  data.wheels = data.wheels.map(w => ({ ...w, isGrounded: false }));
  const airborne = simcadeAudioTargets(data, 90);
  assert.deepEqual([airborne.scrub, airborne.gravel, airborne.snow], [0, 0, 0]);
});
