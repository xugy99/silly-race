import { Quaternion } from '../../three.module.js';
import { driverSnapshot } from './vehicle-driver.mjs';

export const FIXED_STEP = 1 / 120;

/** Fixed simulation time advances only for executed steps. The small
 * fractional remainder is retained, while excess whole steps are discarded.
 */
export function createFixedClock({ maxSteps = 12, severeStallSec = 0.25 } = {}) {
  let accumulator = 0;
  let executed = 0;
  let eligible = true;

  function result(steps = 0, severeStall = false, discardedSec = 0) {
    return { steps, time: executed * FIXED_STEP, alpha: accumulator / FIXED_STEP, severeStall, discardedSec, eligible };
  }

  function advance(elapsed, step, { active = true, timeScale = 1 } = {}) {
    if (!active) {
      accumulator = 0;
      return result();
    }
    if (!Number.isFinite(elapsed) || elapsed < 0 || !Number.isFinite(timeScale) || timeScale <= 0) return result();
    accumulator += elapsed * timeScale;
    // Tolerate roundoff when a frame interval is an exact multiple of 1/120 s.
    const available = Math.floor((accumulator + 1e-10) / FIXED_STEP);
    const steps = Math.min(maxSteps, available);
    const discardedSec = (available - steps) * FIXED_STEP;
    const severeStall = elapsed > severeStallSec || discardedSec > 0;
    eligible &&= !severeStall;
    accumulator = Math.max(0, accumulator - available * FIXED_STEP);
    for (let i = 0; i < steps; i++) {
      step(FIXED_STEP);
      executed++;
    }
    return result(steps, severeStall, discardedSec);
  }

  function reset() {
    accumulator = 0;
    executed = 0;
    eligible = true;
  }

  return { advance, reset, discardRemainder() { accumulator = 0; }, get time() { return executed * FIXED_STEP; }, get eligible() { return eligible; } };
}

const lerp = (a, b, t) => a + (b - a) * t;
function interpolateVector(a, b, t) {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

function interpolateQuaternion(a, b, t) {
  const q = new Quaternion(a.x, a.y, a.z, a.w);
  q.slerp(new Quaternion(b.x, b.y, b.z, b.w), t);
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

function interpolateRotation(a, b, t) {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * t;
}

/** Keep the last two immutable simulation snapshots for display interpolation.
 * Reset uses one snapshot for both ends, avoiding a visual jump after rescue.
 */
export function createSnapshotInterpolator() {
  let previous;
  let current;

  function reset(state) {
    previous = current = driverSnapshot(state);
  }

  function push(state) {
    previous = current ?? driverSnapshot(state);
    current = driverSnapshot(state);
  }

  function sample(alpha) {
    if (!current) return undefined;
    const t = Math.min(1, Math.max(0, alpha));
    if (previous === current || t === 1) return current;
    const wheels = current.wheels.map(wheel => {
      const start = previous.wheels.find(w => w.id === wheel.id);
      if (!start) return wheel;
      return {
        ...wheel,
        rotation: interpolateRotation(start.rotation, wheel.rotation, t),
        steering: lerp(start.steering, wheel.steering, t),
        ...(start.position && wheel.position ? { position: interpolateVector(start.position, wheel.position, t) } : {}),
        ...(start.quaternion && wheel.quaternion ? { quaternion: interpolateQuaternion(start.quaternion, wheel.quaternion, t) } : {}),
        ...(Number.isFinite(start.compression) && Number.isFinite(wheel.compression) ? { compression: lerp(start.compression, wheel.compression, t) } : {})
      };
    });
    return driverSnapshot({
      ...current,
      position: interpolateVector(previous.position, current.position, t),
      quaternion: interpolateQuaternion(previous.quaternion, current.quaternion, t),
      linearVelocity: interpolateVector(previous.linearVelocity, current.linearVelocity, t),
      angularVelocity: interpolateVector(previous.angularVelocity, current.angularVelocity, t),
      wheels
    });
  }

  return { push, reset, sample };
}
