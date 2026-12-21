/**
 * Common driver contract. Motion belongs to the driver. The game uses its
 * detached snapshots for drawing, race rules and collision queries.
 * All vectors use world metres, seconds and radians, with Y up and -Z forward.
 *
 * @typedef {{x:number,y:number,z:number}} Vector
 * @typedef {{x:number,y:number,z:number,w:number}} Quaternion
 * @typedef {{throttle:number,brake:number,steering:number,handbrake:number,aeroRequest?:boolean}} DriverInput
 * @typedef {{id:string,rotation:number,steering:number,compression?:number,contact?:boolean,position?:Vector,quaternion?:Quaternion,surfaceId?:string}} WheelState
 * @typedef {{position:Vector,quaternion:Quaternion,linearVelocity:Vector,angularVelocity:Vector,wheels:WheelState[]}} DriverState
 * @typedef {{position:Vector,quaternion:Quaternion,linearVelocity?:Vector,angularVelocity?:Vector,surfacePoint?:Vector}} SpawnState
 * @typedef {{impulse:Vector,point:Vector,correction?:Vector}} ContactImpulse
 * @typedef {object} VehicleDriver
 * @property {(input:DriverInput)=>void} setInput
 * @property {(dt:number)=>void} step
 * @property {()=>Readonly<DriverState>} getState
 * @property {()=>Readonly<object>} getTelemetry Actual available measurements only
 * @property {(contact:ContactImpulse)=>void} applyImpulse
 * @property {(spawn:SpawnState)=>void} reset
 */

function axis(value, minimum = 0) {
  return Number.isFinite(value) ? Math.max(minimum, Math.min(1, value)) : 0;
}

/** Normalize controls. Aero request true selects X, false selects Z; absent
 * leaves the current mode alone. Steering is positive to the right.
 * @returns {DriverInput}
 */
export function normalizeDriverInput(input = {}) {
  return {
    throttle: axis(input.throttle),
    brake: axis(input.brake),
    steering: axis(input.steering, -1),
    handbrake: axis(input.handbrake),
    ...(typeof input.aeroRequest === 'boolean' ? { aeroRequest: input.aeroRequest } : {})
  };
}

function freezeTree(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

/** Publish plain data only. Consumers cannot alter the underlying driver. */
export function driverSnapshot(value) {
  return freezeTree(structuredClone(value));
}
