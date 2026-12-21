import { Vector3, Quaternion } from '../../three.module.js';
import { staticContactImpulse } from './contact-impulse.mjs';

// A small set of points covers the floor, roof and side edges. They follow
// the rigid pose, so the same ground query works during a landing or rollover.
export function createBodyContactProxy({ length, width, height, raycast }) {
  const points=[];
  const x=width*.43,z=length*.42;
  for(const y of [0,height]){
    for(const sx of [-1,1])for(const sz of [-1,1])points.push(new Vector3(sx*x,y,sz*z));
    points.push(new Vector3(0,y,0));
  }
  for(const sx of [-1,1])points.push(new Vector3(sx*width*.5,height*.5,0));
  const q=new Quaternion(), pose=new Vector3(), worldPoint=new Vector3(), origin=new Vector3();
  const down={x:0,y:-1,z:0};
  let lastContact=null;

  function resolve(driver){
    const state=driver.getState(), telemetry=driver.getTelemetry();
    q.set(state.quaternion.x,state.quaternion.y,state.quaternion.z,state.quaternion.w);
    pose.copy(state.position);
    const contacts=[];
    let deepest=0;
    for(const local of points){
      worldPoint.copy(local).applyQuaternion(q).add(pose);
      origin.copy(worldPoint);origin.y+=1.5;
      const hit=raycast(origin,down,1.51);
      if(!hit)continue;
      const normal=new Vector3().copy(hit.normal);
      const depth=new Vector3().copy(hit.point).sub(worldPoint).dot(normal);
      if(depth<=.001)continue;
      deepest=Math.max(deepest,depth);
      contacts.push({point:worldPoint.clone(),normal,depth,surfaceId:hit.surfaceId});
    }
    if(contacts.length===0){lastContact=null;return null;}

    // Average equally deep contact points instead of applying several full
    // impulses to a flat floor or roof in the same step.
    const patch=contacts.filter(contact=>contact.depth>=deepest-.025);
    const point=new Vector3(),normal=new Vector3();
    for(const contact of patch){point.add(contact.point);normal.add(contact.normal);}
    point.multiplyScalar(1/patch.length);normal.normalize();
    const {impulse,impactSpeed}=staticContactImpulse(state,telemetry,point,normal,{restitution:deepest>.1?.02:.08,friction:.35});
    const correction=normal.clone().multiplyScalar(Math.min(.2,deepest-.001));
    driver.applyImpulse({point,impulse,correction});
    lastContact={point:point.toArray(),normal:normal.toArray(),depth:deepest,impactSpeed,impulse:impulse.toArray(),surfaceId:patch[0].surfaceId};
    return lastContact;
  }

  function worldPoints(state){
    const rotation=new Quaternion(state.quaternion.x,state.quaternion.y,state.quaternion.z,state.quaternion.w);
    return points.map(point=>point.clone().applyQuaternion(rotation).add(state.position).toArray());
  }

  return {resolve,worldPoints,get lastContact(){return lastContact;},reset(){lastContact=null;}};
}
