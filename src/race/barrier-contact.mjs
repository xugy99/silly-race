import { Vector3 } from '../../three.module.js';
import { staticContactImpulse } from './contact-impulse.mjs';
import { boxRadius, vehicleBox } from './obb-contact.mjs';

/** Sweep the physical OBB against nearby finite wall segments. A crossing
 * is tested at its time of impact even if the final pose is past the wall. */
export function createBarrierContactProxy({track,segments,length,width,height}){
  const byIndex=Array.from({length:track.N},()=>[]);
  for(const segment of segments)byIndex[segment.index].push(segment);
  const dimensions={length,width,height},up=new Vector3(0,1,0);
  let hint=0,previousBox=null,lastContact=null,hitCount=0;

  function resolve(driver,previousState){
    const state=driver.getState(),telemetry=driver.getTelemetry();
    const box=vehicleBox(state,dimensions),center=box.center;
    const before=previousState?vehicleBox(previousState,dimensions):previousBox??box;
    const previousHint=track.locateIdx(before.center,hint);
    hint=track.locateIdx(center,hint);
    const candidates=new Set();
    for(const index of [previousHint,hint])for(let offset=-8;offset<=8;offset++)
      for(const segment of byIndex[((index+offset)%track.N+track.N)%track.N])candidates.add(segment);
    if(center.distanceTo(before.center)>track.ds*8)for(const segment of segments)candidates.add(segment);
    let best=null;
    for(const segment of candidates){
      const prior=before.center.clone().sub(segment.a).dot(segment.normal);
      const normal=segment.normal.clone().multiplyScalar(prior<0?-1:1);
      const startGap=before.center.clone().sub(segment.a).dot(normal)-boxRadius(before,normal);
      const endGap=center.clone().sub(segment.a).dot(normal)-boxRadius(box,normal);
      if(endGap>=-.001)continue;
      const swept=startGap>0;
      const time=swept?Math.max(0,Math.min(1,startGap/(startGap-endGap))):1;
      const at=before.center.clone().lerp(center,time);
      const rel=at.clone().sub(segment.a);
      const along=rel.dot(segment.tangent);
      const alongRadius=boxRadius(before,segment.tangent)*(1-time)+boxRadius(box,segment.tangent)*time;
      if(along< -alongRadius||along>segment.length+alongRadius)continue;
      const fraction=Math.max(0,Math.min(1,along/segment.length));
      const roadY=segment.a.y+(segment.b.y-segment.a.y)*fraction;
      const vertical=boxRadius(before,up)*(1-time)+boxRadius(box,up)*time;
      if(at.y+vertical<roadY+segment.bottom||at.y-vertical>roadY+segment.height)continue;
      const depth=-endGap;
      if(best&&(time>best.time+1e-5||Math.abs(time-best.time)<=1e-5&&depth<=best.depth))continue;
      const point=center.clone();
      for(let i=0;i<box.axes.length;i++){
        const dot=normal.dot(box.axes[i]);
        if(Math.abs(dot)>1e-4)point.addScaledVector(box.axes[i],-Math.sign(dot)*box.half[i]);
      }
      point.y=Math.max(roadY+segment.bottom,Math.min(roadY+segment.height,point.y));
      const eventPoint=point.clone().add(at).sub(center);
      eventPoint.addScaledVector(normal,-eventPoint.clone().sub(segment.a).dot(normal));
      best={point,eventPoint,normal,depth,segment,time,swept};
    }
    if(!best){previousBox=box;lastContact=null;return null;}
    const {point,eventPoint,normal,depth,segment,time,swept}=best;
    const {impulse,impactSpeed}=staticContactImpulse(state,telemetry,point,normal,{restitution:.12,friction:.25,maxDeltaSpeed:18});
    const correction=normal.clone().multiplyScalar(Math.min(swept?2:.25,depth+.002));
    driver.applyImpulse({point,impulse,correction});
    hitCount++;
    previousBox={...box,center:center.clone().add(correction)};
    lastContact={point:eventPoint.toArray(),normal:normal.toArray(),depth,impactSpeed,impulse:impulse.toArray(),segment:segment.index,side:segment.side,time,swept};
    return lastContact;
  }

  return {resolve,segments,get lastContact(){return lastContact;},get hitCount(){return hitCount;},
    reset(){hint=0;previousBox=null;lastContact=null;hitCount=0;}};
}
