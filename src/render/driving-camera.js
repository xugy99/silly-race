import {arcade,modern} from '../edition.mjs';
import {isRallyCar} from '../race/engine-selection.mjs';
import { cameraFeedback, stabilizedCameraAngles, stabilizedCameraBlend } from './simcade-camera.mjs';
import * as THREE from 'three';
import { WORLD_UP, clamp } from '../shared/math.js';

export function createDrivingCamera(camera, G, player) {
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const camChaseOffset = new THREE.Vector3();
  const seatOffset=new THREE.Vector3();
  const sdkOrientation=new THREE.Quaternion();
  const chassisAngles=new THREE.Euler();
  let chaseActive=false,sdkActive=false,sdkFeedback=null;

  function reset(){
    chaseActive=sdkActive=false;
    seatOffset.set(0,0,0);
  }

  function setCamera(mode) {
    const allowed=mode==='chase'||mode==='close'&&(arcade||(player.car.kind==='mclaren'||player.car.kind==='polo2009'||isRallyCar(player.car.kind)));
    G.camMode=allowed?mode:'cockpit';
    reset();
  }

  function setDrivingFov(degrees,raiseView=false) {
    // An off-centre lens keeps the road and the shift lights in frame
    // together without tilting the driver's head or the mirror camera.
    if(raiseView&&!camera.view?.enabled)camera.setViewOffset(camera.aspect,1,0,-.108,camera.aspect,1);
    else if(!raiseView&&camera.view?.enabled)camera.clearViewOffset();
    if(Math.abs(camera.fov-degrees)>.1){
      camera.fov=degrees;
      camera.updateProjectionMatrix();
    }
  }

  function updateCamera(dt, playerV, gravel, telemetry=null, settings=null) {
    const P = player;
    const vr = clamp(Math.abs(P.speed) / playerV.top, 0, 1);

    const fwd = tmpV.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    for(const part of P.car.interior)part.visible=G.camMode==='cockpit';
    for(const part of P.car.driverParts)part.visible=G.camMode!=='cockpit';
    P.car.helmet.visible=(P.car.kind==='f1'||P.car.kind==='mclaren')&&G.camMode!=='cockpit';
    const pig=['comet','manta','rose','ember','abyss','star'].includes(P.car.kind);
    const rally=isRallyCar(P.car.kind), sedan=P.car.kind==='mazda6'||P.car.kind==='polo2009';
    const sdkPose=Boolean(telemetry&&P.car.group.userData.simcadePose);
    const feedback=sdkPose?cameraFeedback(telemetry.chassis,settings,dt,G.shake,G.time):null;
    const stableAngles=sdkPose?stabilizedCameraAngles(chassisAngles.setFromQuaternion(P.car.group.quaternion,'YXZ'),
      telemetry.chassis.linearVelocity,feedback,P.car.group.userData.vehicleArt==='mclaren'?-.189:sedan?-.162:-.153):null;
    const blend=sdkPose?stabilizedCameraBlend(settings,dt):null;
    sdkFeedback=feedback?{...feedback,blend,settings:{...settings},stabilized:sdkPose}:null;
    if(sdkFeedback){
      sdkFeedback.x*=.25;sdkFeedback.y*=.25;sdkFeedback.z*=.25;
      sdkFeedback.pitch*=.25;sdkFeedback.roll*=.2;
    }
    if(feedback){
      const target=tmpV3.set(feedback.x,feedback.y,feedback.z).multiplyScalar(.25);
      if(!sdkActive||settings.shake===0)seatOffset.copy(target);
      else seatOffset.lerp(target,blend);
    }
    const origin=sdkPose?P.car.group.position:P.pos;
    if(!G.mirror || G.camMode!=='cockpit')P.car.sideMirrors?.(null);
    P.car.setCabinGlass?.(G.camMode==='cockpit');
    P.car.setDriverView?.(G.camMode);
    if (G.camMode === 'cockpit') {
      chaseActive=false;
      const mclaren=P.car.group.userData.vehicleArt==='mclaren';
      const [sx,sy,sz]=playerV.shellScale;
      const eyeX=playerV.eyeX??playerV.seatX??0;
      const eye=tmpV2.copy(origin)
        .addScaledVector(fwd,mclaren?.273:playerV.cock[1]*sz)
        .addScaledVector(WORLD_UP,mclaren?1.082:playerV.cock[0]*sy);
      eye.x += Math.cos(P.yaw)*eyeX*sx;
      eye.z -= Math.sin(P.yaw)*eyeX*sx;
      if(sdkPose){
        eye.set(eyeX*sx,mclaren?1.082:playerV.cock[0]*sy,mclaren?-.273:-playerV.cock[1]*sz);
        eye.add(seatOffset);
        P.car.group.localToWorld(eye);
        _q1.setFromEuler(_euler.set(stableAngles.pitch,stableAngles.yaw,stableAngles.roll,'YXZ'));
        if(!sdkActive)sdkOrientation.copy(_q1);
        else sdkOrientation.slerp(_q1,blend);
        sdkActive=true;
        camera.quaternion.copy(sdkOrientation);
        camera.position.copy(eye);
        setDrivingFov(mclaren?50+4*vr:sedan?72+4*vr:68+6*vr,mclaren);
        return;
      }
      if(P.car.pose){
        const lean=P.car.pose.lean;
        eye.x-=Math.cos(P.yaw)*Math.sin(lean)*playerV.cock[0];
        eye.z+=Math.sin(P.yaw)*Math.sin(lean)*playerV.cock[0];
        eye.y-=(1-Math.cos(lean))*playerV.cock[0];
      }
      eye.y+=P.motion.compression*(mclaren||rally?1:.74);
      eye.y += Math.sin(G.time * 13.7) * (mclaren||rally?.002:.009) * vr;
      if(gravel)eye.y+=.007*vr*(Math.sin(P.s*1.7)+Math.sin(P.s*2.13));
      eye.x += (Math.random() - 0.5) * G.shake * 0.22;
      eye.y += (Math.random() - 0.5) * G.shake * 0.22;
      const slopePitch=mclaren?P.motion.pitch+P.car.chassis.rotation.x-.189:rally?P.motion.pitch+P.car.chassis.rotation.x-.153:P.motion.pitch*.85-(sedan?.162:pig?14*Math.PI/180:0);
      // Look partway along the slide to keep the exit in view.
      if(P.drift)fwd.applyAxisAngle(WORLD_UP,P.drift*(rally?.16:.34));
      _m.lookAt(eye, tmpV3.copy(eye).add(fwd), WORLD_UP);
      _q1.setFromRotationMatrix(_m);
      const rollExtra = (P.car.pose?.lean||0)*.34-P.steer * vr * 0.05 + P.car.chassis.rotation.z*.55 + (Math.random() - 0.5) * G.shake * 0.03;
      _q2.setFromEuler(_euler.set(slopePitch, 0, rollExtra, 'XYZ'));
      camera.quaternion.copy(_q1).multiply(_q2);
      camera.position.copy(eye);
      setDrivingFov(mclaren?50+4*vr:sedan?72+4*vr:rally?68+6*vr:pig?86:72+16*vr,mclaren);
    } else {
      // Dampen the camera's angle relative to the car instead of lagging
      // behind its world position, which made the car shrink at high speed.
      const close=G.camMode==='close';
      const chaseDistance=playerV.mass>5000?9.6:(modern&&pig?4.68:arcade&&pig?4.72:5.16)+playerV.wheelRZ*1.05;
      const distance=modern&&pig&&close?4.86+vr*.41+Math.abs(P.drift)*.9:close?5.42+vr*.31+Math.abs(P.drift)*.82:chaseDistance+vr*.45+Math.abs(P.drift)*.97;
      const height=modern&&pig?(close?1.58:1.71):arcade
        ? close?2.15:playerV.mass>5000?4.65:P.car.kind==='duck'?2.15:pig?2.42:2.85
        : close?1.94:playerV.mass>5000?4.65:P.car.kind==='duck'?2.15:pig?2.37:2.55;
      // Chase the travel direction so the tail stepping out remains visible.
      const travel=sdkPose?stableAngles.yaw:P.yaw+P.drift;
      fwd.set(-Math.sin(travel),0,-Math.cos(travel));
      const desired=tmpV2.copy(fwd).multiplyScalar(-distance);desired.y=height;
      if(!chaseActive||(!sdkPose&&camChaseOffset.distanceTo(desired)>3.5)){camChaseOffset.copy(desired);chaseActive=true;}
      camChaseOffset.lerp(desired,feedback?blend:1-Math.exp(-10*dt));
      if(sdkPose){
        // Keep a consistent chase distance when yaw changes sharply.
        const horizontal=desired.set(camChaseOffset.x,0,camChaseOffset.z);
        if(horizontal.lengthSq()>.001){
          horizontal.normalize().multiplyScalar(distance);
          camChaseOffset.x=horizontal.x;camChaseOffset.z=horizontal.z;
          fwd.copy(horizontal).negate().normalize();
        }
      }
      camera.position.copy(origin).add(camChaseOffset);
      camera.position.y-=distance*P.motion.pitch*(sdkPose ? .15 : .72);
      camera.position.y+=P.motion.clearance*.18;
      if(feedback){
        camera.position.add(tmpV3.copy(seatOffset).applyQuaternion(P.car.group.quaternion));
        sdkActive=true;
      }
      camera.lookAt(origin.x+fwd.x*3.1,origin.y+(close?.49:playerV.mass>5000?1.6:modern&&pig?.99:.866),origin.z+fwd.z*3.1);
      setDrivingFov(modern&&pig?(close?44+4*vr:42+3.5*vr):close?53+5*vr:arcade&&pig?52+6*vr:56+7*vr);
    }
  }
  return { setCamera, updateCamera, reset, get sdkFeedback(){return sdkFeedback;} };
}
