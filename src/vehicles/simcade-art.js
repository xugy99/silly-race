import { Group, Vector3, Quaternion } from '../../three.module.js';

/** Attach the existing car model to the interpolated rigid body and wheel
 * snapshots. The art origin is at the original tire contact plane, while
 * the SDK origin is at the skid plate and axle midpoint. */
export function createSimcadePhysicsVisuals(car,{axleMidpointZ,referenceClearanceM}){
  const offset=new Vector3(0,-referenceClearanceM,-axleMidpointZ);
  const q=new Quaternion(),inverse=new Quaternion(),point=new Vector3(),wheelQ=new Quaternion();
  const wheels=new Map(car.spinners.map(spinner=>[
    (spinner.userData.front?'F':'R')+(spinner.parent.position.x<0?'L':'R'),spinner
  ]));
  // The fitted McLaren shell is narrower in X. Cancel that scale for the
  // wheel positions and steering, then apply it along each wheel's own axle
  // to preserve the fitted tire width without shearing a turning wheel.
  if(car.group.scale.x!==1){
    const wheelRoot=new Group();
    wheelRoot.scale.x=1/car.group.scale.x;
    car.group.add(wheelRoot);
    for(const spinner of wheels.values()){
      const pivot=spinner.parent;
      wheelRoot.add(pivot);
      pivot.scale.x=car.group.scale.x;
    }
  }
  car.group.userData.simcadePose=true;

  function update(state){
    q.set(state.quaternion.x,state.quaternion.y,state.quaternion.z,state.quaternion.w);
    inverse.copy(q).invert();
    car.group.quaternion.copy(q);
    car.group.position.copy(state.position).add(point.copy(offset).applyQuaternion(q));
    for(const wheel of state.wheels){
      const spinner=wheels.get(wheel.id);
      if(!spinner)continue;
      const pivot=spinner.parent;
      pivot.position.copy(point.copy(wheel.position).sub(car.group.position).applyQuaternion(inverse));
      pivot.rotation.y=-wheel.steering;
      wheelQ.set(wheel.quaternion.x,wheel.quaternion.y,wheel.quaternion.z,wheel.quaternion.w);
      spinner.quaternion.copy(pivot.quaternion).invert().multiply(inverse).multiply(wheelQ);
      const pad=car.pads.find(p=>p.parent===pivot);
      if(pad)pad.visible=wheel.contact;
    }
    for(const pad of car.pads)if(pad.parent===car.group)pad.visible=state.wheels.some(w=>w.contact);
  }

  return {update};
}
