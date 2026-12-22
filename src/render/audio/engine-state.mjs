import { ENGINE_VOICES } from './engine-voice.mjs';
import { engineRev, gearFor } from '../../vehicles/instruments.js';

const unit = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

export function engineState(kind, vehicle, speed, throttle, telemetry, previous, time) {
  const profile = ENGINE_VOICES[kind];
  if (!profile) return null;
  if (telemetry) {
    const { drivetrain, chassis, input } = telemetry;
    return {
      rpm: drivetrain.rpm, gear: drivetrain.gear, shifting: drivetrain.isShifting,
      load: Number.isFinite(drivetrain.iceTorqueNm)
        ? unit(drivetrain.iceTorqueNm / profile.referenceTorque) : unit(input.throttle),
      speed: chassis.speedMps, shiftUntil: 0
    };
  }
  const gear = speed < -.45 ? -1 : gearFor(vehicle, speed);
  const shifted = previous && previous.gear > 0 && gear > 0 && previous.gear !== gear;
  const shiftUntil = shifted ? time + .14 : previous?.shiftUntil || 0;
  const load = unit(throttle);
  const rev = Math.max(engineRev(vehicle, speed), Math.abs(speed) < .45 ? load * .2 : 0);
  return {
    rpm: profile.idle + rev * (profile.redline - profile.idle),
    gear, shifting: shiftUntil > time, load, speed: Math.abs(speed), shiftUntil
  };
}
