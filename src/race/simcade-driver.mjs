import { createVehicleFromPreset, Vec3, Quat } from '../simcade/index.js';
import { driverSnapshot, normalizeDriverInput } from './vehicle-driver.mjs';
import { resolveSimcadeAssists, surfacesForAssistMode } from './simcade-presets.mjs';

const zero = { x: 0, y: 0, z: 0 };
const identity = { x: 0, y: 0, z: 0, w: 1 };

function finiteData(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(finiteData);
  return true;
}

function validVector(value) {
  return value && [value.x, value.y, value.z].every(Number.isFinite);
}

function validPose(position, quaternion) {
  return validVector(position) && validVector(quaternion) && Number.isFinite(quaternion.w)
    && Math.hypot(quaternion.x, quaternion.y, quaternion.z, quaternion.w) > 0.001;
}

function stateFromTelemetry({ chassis, wheels }) {
  return {
    position: chassis.position,
    quaternion: chassis.quaternion,
    linearVelocity: chassis.linearVelocity,
    angularVelocity: chassis.angularVelocity,
    wheels: wheels.map(wheel => ({
      id: wheel.id, rotation: wheel.spinAngleRad, steering: wheel.steerAngleRad,
      compression: wheel.compressionM, contact: wheel.isGrounded,
      position: wheel.worldPosition, quaternion: wheel.worldQuaternion, surfaceId: wheel.surfaceId
    }))
  };
}

// The SDK instance is private. Consumers can only send controls, impulses
// or reset requests and read the driver's detached state and telemetry.
export function createSimcadeDriver({ presetId, raycast, onAnomaly = console.warn, debug = false, assistMode, assistOverrides, ...options }) {
  if (typeof raycast !== 'function') throw TypeError('Simcade driver requires a ground query');
  let assistSettings = resolveSimcadeAssists(assistMode, assistOverrides);
  if(!assistSettings.profile)throw TypeError("Fun uses the Arcade driver");
  const sdk = createVehicleFromPreset(presetId, { ...options, assistPreset: assistSettings.profile, subStepHz: 120 });
  const baseSurfaces=sdk.surfaces;
  sdk.surfaces=surfacesForAssistMode(baseSurfaces,assistSettings.mode);
  let input = normalizeDriverInput();
  let telemetry;
  let lastSafe;
  let rays=[];
  let lastAnomaly='';
  const groundQuery=debug?(origin,direction,maxDistance)=>{
    const hit=raycast(origin,direction,maxDistance);
    rays.push({origin:Vec3.from(origin).toObject(),direction:Vec3.from(direction).toObject(),maxDistance,hit});
    return hit;
  }:raycast;

  function setInput(controls) {
    input = normalizeDriverInput(controls);
    sdk.setInputs({
      throttle: input.throttle, brake: input.brake, steer: input.steering,
      handbrake: input.handbrake, activeAeroXMode: input.aeroRequest, rallySlipTargetDeg: input.rallySlipTargetDeg
    });
  }

  function publish() {
    telemetry = sdk.getTelemetry();
    const { chassis } = telemetry;
    const rotationLength = Math.hypot(chassis.quaternion.x, chassis.quaternion.y, chassis.quaternion.z, chassis.quaternion.w);
    if (!finiteData(telemetry) || chassis.speedMps > 160 || Math.hypot(...Object.values(chassis.angularVelocity)) > 40
      || Math.abs(rotationLength - 1) > 0.01) {
      throw Error('Nonfinite or abnormal SDK vehicle state');
    }

    const up = Quat.from(chassis.quaternion).rotateVec3(new Vec3(0, 1, 0));
    if (chassis.groundedWheelCount >= 3 && up.y > 0.5) {
      lastSafe = { position: chassis.position, quaternion: chassis.quaternion };
    }
  }

  function recover(error) {
    lastAnomaly=`Simcade recovery: ${error.message}`;
    onAnomaly(lastAnomaly);
    sdk.resetPose(lastSafe.position, lastSafe.quaternion);
    setInput({});
    telemetry = sdk.getTelemetry();
  }

  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    try {
      if(debug)rays=[];
      sdk.step(dt, groundQuery);
      publish();
    } catch (error) {
      recover(error);
    }
  }

  function getState() {
    return driverSnapshot(stateFromTelemetry(telemetry));
  }

  function getTelemetry() {
    return driverSnapshot({ ...telemetry, input, assistSettings, setupVariant: options.setupVariant, drivetrainLayout:sdk.config.drivetrain.layout, rigidBody: {
      massKg: sdk.body.mass, inertiaLocal: sdk.body.inertiaLocal.toObject(), dimensions: sdk.config.chassis.dimensions
    } });
  }

  function setAssistProfile(mode, overrides) {
    const next = resolveSimcadeAssists(mode, overrides);
    if(!next.profile)return null;
    assistSettings = next;
    sdk.setAssistProfile(assistSettings.profile);
    sdk.surfaces=surfacesForAssistMode(baseSurfaces,assistSettings.mode);
    return driverSnapshot(assistSettings);
  }

  function applyImpulse({ impulse, point, correction }) {
    if (!validVector(impulse) || !validVector(point) || (correction && !validVector(correction))) return;
    const worldImpulse = Vec3.from(impulse);
    const lever = Vec3.from(point).sub(sdk.body.comPosition);
    sdk.body.linearVelocity.addMut(worldImpulse, sdk.body.invMass);
    sdk.body.angularVelocity.addMut(sdk.body.applyInvInertiaWorld(lever.cross(worldImpulse)));
    if (correction) sdk.body.comPosition.addMut(Vec3.from(correction));
    try {
      publish();
    } catch (error) {
      recover(error);
    }
  }

  function reset({ position, quaternion, linearVelocity = zero, angularVelocity = zero, surfacePoint }) {
    if (!validPose(position, quaternion) || !validVector(linearVelocity) || !validVector(angularVelocity)
      || (surfacePoint && !validVector(surfacePoint))) throw TypeError('Invalid Simcade spawn');
    rays=[];
    lastAnomaly='';
    if (surfacePoint) sdk.resetOnSurface(surfacePoint, quaternion, groundQuery);
    else sdk.resetPose(position, quaternion, groundQuery);
    sdk.body.linearVelocity.copy(Vec3.from(linearVelocity));
    sdk.body.angularVelocity.copy(Vec3.from(angularVelocity));
    const forwardSpeed = -sdk.body.worldToLocalDir(sdk.body.linearVelocity).z;
    for (const wheel of sdk.suspension.wheels) wheel.angularVelocityRad = forwardSpeed / wheel.tireCfg.radiusM;
    setInput({});
    const chassis = sdk.getTelemetry().chassis;
    lastSafe = { position: chassis.position, quaternion: chassis.quaternion };
    publish();
  }

  function getDiagnostics(){
    if(!debug)return null;
    const forces=sdk.suspension.wheels.filter(wheel=>wheel.isGrounded&&wheel.normalLoadN>0).map(wheel=>{
      const n=wheel.contactNormalWorld;
      const forward=sdk.body.localToWorldDir(new Vec3(Math.sin(wheel.steerAngleRad),0,-Math.cos(wheel.steerAngleRad)));
      const long=forward.sub(n.scale(forward.dot(n))).normalize(forward);
      const lat=long.cross(n).normalize();
      return {id:wheel.id,point:wheel.contactPointWorld.toObject(),
        tirePoint:wheel.contactPointWorld.addScaled(n,wheel.tireCfg.radiusM*.18).toObject(),
        normal:n.scale(wheel.normalLoadN).toObject(),longitudinal:long.scale(wheel.longitudinalForceN).toObject(),
        lateral:lat.scale(wheel.lateralForceN).toObject()};
    });
    return driverSnapshot({rays,forces,lastAnomaly});
  }

  // A valid initial pose lets the independent driver be inspected before a
  // track spawn. The game will reset it to a surface point on race start.
  sdk.resetPose({ x: 0, y: sdk.config.chassis.dimensions.nominalClearanceM, z: 0 }, identity);
  telemetry = sdk.getTelemetry();
  lastSafe = { position: telemetry.chassis.position, quaternion: telemetry.chassis.quaternion };
  return { setInput, step, getState, getTelemetry, applyImpulse, reset, getDiagnostics, setAssistProfile };
}
