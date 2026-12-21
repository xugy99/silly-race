import { Vector3, Quaternion } from '../../three.module.js';

function contactBody(state, telemetry, point) {
  const mass=telemetry.rigidBody.massKg, inertia=telemetry.rigidBody.inertiaLocal;
  const q=new Quaternion().copy(state.quaternion), inverseQ=q.clone().invert();
  const r=new Vector3().copy(point).sub(telemetry.chassis.comPosition);
  const velocity=new Vector3().copy(state.angularVelocity).cross(r).add(state.linearVelocity);
  function effectiveInverseMass(axis){
    const moment=new Vector3().crossVectors(r,axis).applyQuaternion(inverseQ);
    moment.set(moment.x/inertia.x,moment.y/inertia.y,moment.z/inertia.z).applyQuaternion(q);
    return 1/mass+axis.dot(moment.cross(r));
  }
  return {mass,velocity,effectiveInverseMass};
}

/** Resolve a single rigid-body contact with a stationary surface using the
 * actual mass, inertia and contact-point velocity supplied by the driver. */
export function staticContactImpulse(state, telemetry, point, normal, { restitution = .08, friction = .35, maxDeltaSpeed = 14 } = {}) {
  const {mass,velocity,effectiveInverseMass}=contactBody(state,telemetry,point);
  return contactImpulse(velocity,normal,effectiveInverseMass,mass*maxDeltaSpeed,restitution,friction);
}

export function pairContactImpulse(stateA,telemetryA,pointA,stateB,telemetryB,pointB,normal,
  {restitution=.12,friction=.25,maxDeltaSpeed=30}={}){
  const a=contactBody(stateA,telemetryA,pointA),b=contactBody(stateB,telemetryB,pointB);
  return contactImpulse(a.velocity.clone().sub(b.velocity),normal,
    axis=>a.effectiveInverseMass(axis)+b.effectiveInverseMass(axis),
    Math.min(a.mass,b.mass)*maxDeltaSpeed,restitution,friction);
}

function contactImpulse(velocity,normal,effectiveInverseMass,maxImpulse,restitution,friction){
  const n=new Vector3().copy(normal).normalize();
  const normalSpeed=velocity.dot(n);
  const impactSpeed=Math.max(0,-normalSpeed);
  const normalImpulse=Math.min(maxImpulse,(1+restitution)*impactSpeed/effectiveInverseMass(n));
  const impulse=n.clone().multiplyScalar(normalImpulse);
  const tangent=velocity.clone().addScaledVector(n,-normalSpeed);
  const tangentSpeed=tangent.length();
  if(tangentSpeed>1e-5&&normalImpulse>0){
    tangent.multiplyScalar(1/tangentSpeed);
    const magnitude=Math.min(friction*normalImpulse,tangentSpeed/effectiveInverseMass(tangent));
    impulse.addScaledVector(tangent,-magnitude);
  }
  return {impulse,impactSpeed};
}
