import * as THREE from 'three';
import { WORLD_UP, clamp } from '../shared/math.js';

export function createDrivingCamera(camera, G, player) {
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const camChaseOffset = new THREE.Vector3();
  let chaseActive=false;

  function setCamera(mode) {
    const allowed=mode==='chase'||(mode==='close'&&(player.car.kind==='mclaren'||player.car.kind==='puma'));
    G.camMode=allowed?mode:'cockpit';
    chaseActive=false;
  }

  function setDrivingFov(degrees) {
    if(Math.abs(camera.fov-degrees)>.1){
      camera.fov=degrees;
      camera.updateProjectionMatrix();
    }
  }

  function updateCamera(dt, playerV, gravel) {
    const P = player;
    const vr = clamp(Math.abs(P.speed) / playerV.top, 0, 1);

    const fwd = tmpV.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    for(const part of P.car.interior)part.visible=G.camMode==='cockpit';
    for(const part of P.car.driverParts)part.visible=G.camMode!=='cockpit';
    P.car.helmet.visible=(P.car.kind==='f1'||P.car.kind==='mclaren')&&G.camMode!=='cockpit';
    const puma=P.car.kind==='puma';
    if(!G.mirror || G.camMode!=='cockpit')P.car.sideMirrors?.(null);
    if (G.camMode === 'cockpit') {
      chaseActive=false;
      const mclaren=P.car.group.userData.vehicleArt==='mclaren';
      const [sx,sy,sz]=playerV.shellScale;
      const eye=tmpV2.copy(P.pos)
        .addScaledVector(fwd,mclaren?.038:playerV.cock[1]*sz)
        .addScaledVector(WORLD_UP,mclaren?1.063:playerV.cock[0]*sy);
      eye.x += Math.cos(P.yaw)*(playerV.seatX||0)*sx;
      eye.z -= Math.sin(P.yaw)*(playerV.seatX||0)*sx;
      if(P.car.pose){
        const lean=P.car.pose.lean;
        eye.x-=Math.cos(P.yaw)*Math.sin(lean)*playerV.cock[0];
        eye.z+=Math.sin(P.yaw)*Math.sin(lean)*playerV.cock[0];
        eye.y-=(1-Math.cos(lean))*playerV.cock[0];
      }
      eye.y+=P.motion.compression*(mclaren||puma?1:.74);
      eye.y += Math.sin(G.time * 13.7) * (mclaren||puma?.002:.009) * vr;
      if(gravel)eye.y+=.007*vr*(Math.sin(P.s*1.7)+Math.sin(P.s*2.13));
      eye.x += (Math.random() - 0.5) * G.shake * 0.22;
      eye.y += (Math.random() - 0.5) * G.shake * 0.22;
      const slopePitch=mclaren?P.motion.pitch+P.car.chassis.rotation.x-.189:puma?P.motion.pitch+P.car.chassis.rotation.x-.153:P.motion.pitch*.85;
      // Look partway along the slide to keep the exit in view.
      if(P.drift)fwd.applyAxisAngle(WORLD_UP,P.drift*(puma?.16:.34));
      _m.lookAt(eye, tmpV3.copy(eye).add(fwd), WORLD_UP);
      _q1.setFromRotationMatrix(_m);
      const rollExtra = (P.car.pose?.lean||0)*.34-P.steer * vr * 0.05 + P.car.chassis.rotation.z*.55 + (Math.random() - 0.5) * G.shake * 0.03;
      _q2.setFromEuler(_euler.set(slopePitch, 0, rollExtra, 'XYZ'));
      camera.quaternion.copy(_q1).multiply(_q2);
      camera.position.copy(eye);
      setDrivingFov(mclaren?69+7*vr:puma?68+6*vr:72+16*vr);
    } else {
      // Dampen the camera's angle relative to the car instead of lagging
      // behind its world position, which made the car shrink at high speed.
      const close=G.camMode==='close';
      const chaseDistance=playerV.mass>5000?9.6:5.16+playerV.wheelRZ*1.05;
      const distance=close?5.42+vr*.31+Math.abs(P.drift)*.82:chaseDistance+vr*.45+Math.abs(P.drift)*.97;
      const height=close?1.94:playerV.mass>5000?4.65:P.car.kind==='duck'?2.15:P.car.pig?2.37:2.55;
      // Chase the travel direction so the tail stepping out remains visible.
      const travel=P.yaw+P.drift;
      fwd.set(-Math.sin(travel),0,-Math.cos(travel));
      const desired=tmpV2.copy(fwd).multiplyScalar(-distance);desired.y=height;
      if(!chaseActive||camChaseOffset.distanceTo(desired)>3.5){camChaseOffset.copy(desired);chaseActive=true;}
      camChaseOffset.lerp(desired,1-Math.exp(-10*dt));
      camera.position.copy(P.pos).add(camChaseOffset);
      camera.position.y-=distance*P.motion.pitch*.72;
      camera.position.y+=P.motion.clearance*.18;
      camera.lookAt(P.pos.x+fwd.x*3.1,P.pos.y+(close?.49:playerV.mass>5000?1.6:.866),P.pos.z+fwd.z*3.1);
      setDrivingFov(close?53+5*vr:56+7*vr);
    }
  }
  return { setCamera, updateCamera };
}
