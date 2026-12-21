import { Euler, Quaternion, Vector3 } from '../../three.module.js';
import { driverSnapshot, normalizeDriverInput } from './vehicle-driver.mjs';
import { dynamics } from './race-dynamics.mjs';

const vectorData = ({ x, y, z }) => ({ x, y, z });

export function resetDrift(player) {
  player.skid = { angle: 0, rate: 0, lock: 0, lateral: 0 };
  player.kick = player.driftDistance = 0;
  player.car?.chassis.rotation.set(0, 0, 0);
}

// The existing Arcade simulation supplies its motion step. It retains its
// race record for legacy items and HUD consumers during driver integration.
export function createArcadeDriver(player, stepMotion, routeYaw = () => player.yaw) {
  let input = normalizeDriverInput();
  const angularVelocity = new Vector3();
  const {mass,length,width,height}=player.car.v;
  const inertiaLocal={x:mass*(height**2+length**2)/12,y:mass*(width**2+length**2)/12,z:mass*(width**2+height**2)/12};
  let stepDt=1/120;

  function velocity() {
    const yaw=routeYaw(), travel=yaw+(player.drift||0);
    const side=(player.slide||0)*.6+(player.lateralSpeed||0)+player.motion.side;
    return new Vector3(-Math.sin(travel)*player.speed+Math.cos(yaw)*side,
      player.motion.vy,-Math.cos(travel)*player.speed-Math.sin(yaw)*side);
  }

  function orientation() {
    return player.car.group.quaternion.clone();
  }

  function setInput(controls) {
    input = normalizeDriverInput(controls);
  }

  function step(dt) {
    stepDt=dt;
    const before = orientation();
    stepMotion(dt, input);
    const delta = orientation().multiply(before.invert()).normalize();
    if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
    const axis = new Vector3(delta.x, delta.y, delta.z);
    const magnitude = axis.length();
    angularVelocity.copy(magnitude > 0 && dt > 0 ? axis.multiplyScalar(2 * Math.atan2(magnitude, delta.w) / (magnitude * dt)) : axis.set(0, 0, 0));
  }

  function getState() {
    const wheels = player.car.spinners.map((wheel, index) => ({
      id: player.car.spinners.length === 4
        ? (wheel.userData.front ? 'F' : 'R') + (wheel.parent.position.x < 0 ? 'L' : 'R')
        : String(index),
      rotation: -wheel.rotation.x,
      steering: -wheel.parent.rotation.y,
      contact: !player.motion.air
    }));
    if (wheels.length === 4) wheels.sort((a, b) => a.id.localeCompare(b.id));
    const { x, y, z, w } = orientation();
    return driverSnapshot({
      position: vectorData(player.pos), quaternion: { x, y, z, w },
      linearVelocity: vectorData(velocity()), angularVelocity: vectorData(angularVelocity), wheels
    });
  }

  function getTelemetry() {
    const comPosition=new Vector3(0,height/2,0).applyQuaternion(orientation()).add(player.pos);
    return driverSnapshot({
      speedMps: player.speed, gear: player.gear, normalizedRpm: player.rev,
      input, driftAngleRad: player.drift||0, airborne: player.motion.air,
      rigidBody:{massKg:mass,inertiaLocal,dimensions:{lengthM:length,widthM:width,heightM:height}},
      chassis:{comPosition:vectorData(comPosition)}
    });
  }

  function applyImpulse({ impulse, point, correction }) {
    const desired=velocity().addScaledVector(impulse,1/mass);
    const q=orientation(),com=new Vector3(0,height/2,0).applyQuaternion(q).add(player.pos);
    const lever=new Vector3().copy(point).sub(com);
    const localMoment=lever.cross(impulse).applyQuaternion(q.clone().invert());
    const angularDelta=localMoment.set(localMoment.x/inertiaLocal.x,localMoment.y/inertiaLocal.y,localMoment.z/inertiaLocal.z).applyQuaternion(q);
    angularVelocity.add(angularDelta);
    // Arcade has a damped yaw response instead of a rigid body integrator.
    // Keep the collision's equivalent angular velocity and feed its yaw
    // into the existing motion model, without applying a second impulse.
    player.motion.spin=Math.max(-2.5,Math.min(2.5,player.motion.spin+angularDelta.y));
    const yawDelta=Math.max(-.15,Math.min(.15,angularDelta.y*stepDt));
    player.yaw+=yawDelta;
    const up=new Vector3(0,1,0);
    player.car.group.rotateOnWorldAxis(up,yawDelta);
    angularVelocity.applyAxisAngle(up,yawDelta);
    const yaw=routeYaw(),drift=player.drift||0;
    player.speed=(-Math.sin(yaw)*desired.x-Math.cos(yaw)*desired.z)/Math.max(.1,Math.cos(drift));
    player.motion.side=Math.cos(yaw)*desired.x-Math.sin(yaw)*desired.z+player.speed*Math.sin(drift)
      -(player.slide||0)*.6-(player.lateralSpeed||0);
    player.motion.vy=desired.y;
    if(impulse.y/mass>1.5&&!player.motion.air){player.motion.air=true;player.motion.airTime=0;player.motion.y=player.pos.y;}
    if (correction) player.pos.add(new Vector3(correction.x, correction.y, correction.z));
    player.car.group.position.copy(player.pos);
  }

  function reset({ position, quaternion, linearVelocity = { x: 0, y: 0, z: 0 } }) {
    const pose = new Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    const angles = new Euler().setFromQuaternion(pose, 'YXZ');
    player.pos.copy(position);
    player.yaw = angles.y;
    player.speed = -Math.sin(player.yaw) * linearVelocity.x - Math.cos(player.yaw) * linearVelocity.z;
    player.steer = player.slide = player.lateralSpeed = 0;
    player.scraping = false;
    player.motion = dynamics();
    player.motion.vy = linearVelocity.y;
    player.motion.side = Math.cos(player.yaw)*linearVelocity.x-Math.sin(player.yaw)*linearVelocity.z;
    player.motion.pitch = angles.x;
    player.car.resetPose?.();
    resetDrift(player);
    player.car.group.position.copy(player.pos);
    player.car.group.quaternion.copy(pose);
    for (const pivot of player.car.steerPivots) pivot.rotation.y = 0;
    angularVelocity.set(0, 0, 0);
    input = normalizeDriverInput();
  }

  return { setInput, step, getState, getTelemetry, applyImpulse, reset };
}
