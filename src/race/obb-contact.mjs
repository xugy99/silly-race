import { Quaternion, Vector3 } from '../../three.module.js';
import { pairContactImpulse } from './contact-impulse.mjs';

const epsilon = 1e-7;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function vehicleBox(state, { width, height, length }) {
  const quaternion = new Quaternion().copy(state.quaternion);
  const axes = [new Vector3(1,0,0), new Vector3(0,1,0), new Vector3(0,0,1)]
    .map(axis => axis.applyQuaternion(quaternion));
  const half = [width/2, height/2, length/2];
  return { center: new Vector3().copy(state.position).addScaledVector(axes[1], half[1]),
    axes, half, quaternion, radius: Math.hypot(...half) };
}

export function boxRadius(box, axis) {
  return box.axes.reduce((sum, direction, i) => sum + Math.abs(direction.dot(axis)) * box.half[i], 0);
}

function separatingAxes(a, b) {
  const axes = [...a.axes, ...b.axes];
  for (const x of a.axes) for (const y of b.axes) {
    const cross = new Vector3().crossVectors(x, y);
    if (cross.lengthSq() > epsilon) axes.push(cross.normalize());
  }
  return axes;
}

function supportFace(box, other, direction) {
  const point = box.center.clone(), relative = other.center.clone().sub(box.center);
  for (let i=0; i<3; i++) {
    const axis = box.axes[i], dot = axis.dot(direction), half = box.half[i];
    point.addScaledVector(axis, Math.abs(dot) > 1e-5
      ? Math.sign(dot) * half : clamp(relative.dot(axis), -half, half));
  }
  return point;
}

function contactPoint(a, b, normal) {
  return supportFace(a, b, normal.clone().negate()).add(supportFace(b, a, normal)).multiplyScalar(.5);
}

/** The normal points from B toward A, so the impulse on A is positive. */
export function overlapBoxes(a, b) {
  if (a.center.distanceToSquared(b.center) > (a.radius + b.radius)**2) return null;
  const delta = a.center.clone().sub(b.center);
  let depth = Infinity, normal;
  for (const axis of separatingAxes(a,b)) {
    const projected = delta.dot(axis);
    const overlap = boxRadius(a,axis) + boxRadius(b,axis) - Math.abs(projected);
    if (overlap <= 0) return null;
    if (overlap < depth) {
      depth = overlap;
      normal = axis.clone().multiplyScalar(projected < 0 ? -1 : 1);
    }
  }
  return { normal, depth, point: contactPoint(a,b,normal), time: 1, swept: false };
}

function interpolateBox(before, after, time) {
  const quaternion = before.quaternion.clone().slerp(after.quaternion, time);
  return { ...after, center: before.center.clone().lerp(after.center,time), quaternion,
    axes: [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)].map(axis=>axis.applyQuaternion(quaternion)) };
}

/** Lightweight continuous SAT for the short fixed physics step. The axes
 * from both endpoints cover rotation; projected extents use the larger end.
 * Relative translation is swept through every slab before resolving contact. */
export function sweptBoxes(a0, a1, b0, b1) {
  const current = overlapBoxes(a1,b1);
  const previous = overlapBoxes(a0,b0);
  if (previous) {
    // Keep the original side if a bounded collision impulse could not
    // stop the cars before their centers crossed in the next step.
    if (a1.center.clone().sub(b1.center).dot(previous.normal)<0)
      return sweptContact(a0,a1,b0,b1,previous.normal,0);
    return current;
  }
  const relative = a0.center.clone().sub(b0.center);
  const travel = a1.center.clone().sub(a0.center).sub(b1.center.clone().sub(b0.center));
  const nearest = relative.clone().addScaledVector(travel, clamp(-relative.dot(travel)/Math.max(epsilon,travel.lengthSq()),0,1));
  if (nearest.lengthSq() > (a1.radius+b1.radius)**2) return current;

  let enter=0, exit=1, normal;
  for (const axis of [...separatingAxes(a0,b0), ...separatingAxes(a1,b1)]) {
    const radius = Math.max(boxRadius(a0,axis),boxRadius(a1,axis))
      + Math.max(boxRadius(b0,axis),boxRadius(b1,axis));
    const start = relative.dot(axis), velocity = travel.dot(axis);
    if (Math.abs(velocity)<epsilon) {
      if (Math.abs(start)>radius) return current;
      continue;
    }
    const t0=(-radius-start)/velocity, t1=(radius-start)/velocity;
    const near=Math.min(t0,t1);
    if (near>enter) {
      enter=near;
      normal=axis.clone().multiplyScalar(velocity>0?-1:1);
    }
    exit=Math.min(exit,Math.max(t0,t1));
    if (enter>exit) return current;
  }
  if (!normal || enter>1 || exit<0) return current;
  return sweptContact(a0,a1,b0,b1,normal,enter);
}

function sweptContact(a0,a1,b0,b1,normal,time){
  const a=interpolateBox(a0,a1,time), b=interpolateBox(b0,b1,time);
  const point=contactPoint(a,b,normal);
  const depth=Math.max(0,boxRadius(a1,normal)+boxRadius(b1,normal)-a1.center.clone().sub(b1.center).dot(normal));
  return {normal,depth,point,time,swept:true,
    pointA:point.clone().add(a1.center).sub(a.center),pointB:point.clone().add(b1.center).sub(b.center)};
}

export function resolveVehiclePair(a, b) {
  const stateA=a.driver.getState(), stateB=b.driver.getState();
  const boxA=vehicleBox(stateA,a.dimensions), boxB=vehicleBox(stateB,b.dimensions);
  const contact=sweptBoxes(vehicleBox(a.previousState??stateA,a.dimensions),boxA,
    vehicleBox(b.previousState??stateB,b.dimensions),boxB);
  if (!contact) return null;
  const telemetryA=a.driver.getTelemetry(), telemetryB=b.driver.getTelemetry();
  const pointA=contact.pointA??contact.point, pointB=contact.pointB??contact.point;
  const {impulse,impactSpeed}=pairContactImpulse(stateA,telemetryA,pointA,stateB,telemetryB,pointB,contact.normal);
  const massA=telemetryA.rigidBody.massKg,massB=telemetryB.rigidBody.massKg;
  const separation=Math.min(contact.swept?3:.25,Math.max(0,contact.depth-.001)+.002);
  const correction=contact.normal.clone().multiplyScalar(separation);
  a.driver.applyImpulse({point:pointA,impulse,correction:correction.clone().multiplyScalar(massB/(massA+massB))});
  b.driver.applyImpulse({point:pointB,impulse:impulse.clone().negate(),correction:correction.clone().multiplyScalar(-massA/(massA+massB))});
  return {...contact,impulse,impactSpeed,stateA,stateB};
}
