import test from 'node:test';
import assert from 'node:assert/strict';
import {roundWheelGrip,createRoadSteeringGrip,F1_YOKE_LOCK_RAD,racingYokeAngle} from '../src/vehicles/steering-grip.mjs';
const rad=Math.PI/180;
test('road hands follow the wheel at small lock, alternate on multi-turn lock, remain in reach',()=>{
  for(const sign of [-1,1]){
    for(let d=0;d<=520;d+=.1){
      const a=d*rad*sign,l=roundWheelGrip(a,-1),r=roundWheelGrip(a,1);
      assert.ok(Math.abs(l.angle)<=85*rad+1e-8 && Math.abs(r.angle)<=85*rad+1e-8,`${d}: arms wrap`);
      assert.ok(l.release*r.release<1e-10,`${d}: both hands detached`);
      if(d<=35){assert.equal(l.angle,a);assert.equal(r.angle,a);}
      for(const side of [-1,1]){
        const h=roundWheelGrip(a,side),next=roundWheelGrip(a+sign*.00001,side);
        assert.ok(Math.abs(next.angle-h.angle)<.001,`${d}: discontinuity`);
        if(h.release===0&&next.release===0)assert.ok(Math.abs(next.angle-h.angle-sign*.00001)<1e-7,`${d}: planted hand slips`);
      }
    }
  }
});
test('handbrake can leave the other hand in rim contact over full lock',()=>{
  for(let d=-520;d<520;d++)assert.equal(roundWheelGrip(d*rad,-1,true).release,0);
});

test('steady steering stops with both hands planted, not floating mid-shuffle',()=>{
  const rig=createRoadSteeringGrip();
  rig.advance(80*rad,1/60);
  assert.ok(rig.pose(80*rad,-1).release>0);
  for(let i=0;i<10;i++)rig.advance(80*rad,1/60);
  assert.equal(rig.pose(80*rad,-1).release,0);
  assert.equal(rig.pose(80*rad,1).release,0);
});

import * as T from '../three.module.js';
import {fitPigSteeringGrip} from '../src/vehicles/pig-steering-grip.js';
test('authored glove vertices follow the actual tilted yoke; the torso is not skinned',()=>{
  for(const separate of [true,false]){
    const group=new T.Group(),part=new T.Group(),tilt=new T.Group(),spin=new T.Group();group.add(part,tilt);tilt.add(spin);
    part.rotation.y=Math.PI/2;tilt.rotation.x=-.454;tilt.position.set(0,.985,-.355);
    const car={kind:separate?'comet':'rose',group};
    const gloves=[-1,1].map(side=>{
      const geom=new T.BoxGeometry(.04,.04,.04).translate(.28,.985,side*.20);
      const mesh=new T.Mesh(geom,new T.MeshBasicMaterial({name:'GloveLeather'}));mesh.name=`glove-${side}`;part.add(mesh);return {mesh,geom};
    });
    const torso=new T.Mesh(new T.BoxGeometry(.1,.4,.3).translate(-.16,.7,0),new T.MeshBasicMaterial({name:'SuitMain'}));part.add(torso);
    const grip=fitPigSteeringGrip(car,part,tilt,spin,{},separate);
    assert.equal(car.group.userData.steeringGrip.skinnedMeshes,2);
    assert.equal(torso.parent,part);
    for(const a of [0,-1.65,1.65,.5,0]){
      spin.rotation.z=a;grip(a);group.updateMatrixWorld(true);
      for(const {mesh,geom} of gloves){
        const skin=part.getObjectByName(mesh.name);assert.ok(skin.isSkinnedMesh);
        for(let i=0;i<geom.attributes.position.count;i++){
          const rest=new T.Vector3().fromBufferAttribute(geom.attributes.position,i).applyQuaternion(part.quaternion);
          const expected=rest.sub(tilt.position).applyQuaternion(tilt.quaternion.clone().invert()).applyQuaternion(spin.quaternion).applyQuaternion(tilt.quaternion).add(tilt.position);
          const actual=skin.getVertexPosition(i,new T.Vector3()).applyQuaternion(part.quaternion);
          assert.ok(actual.distanceTo(expected)<.00001,`${mesh.name} angle ${a} detached ${actual.distanceTo(expected)}`);
        }
      }
    }
  }
});

test('cartoon racing yoke shares F1 lock without changing road wheel travel',()=>{
  assert.equal(F1_YOKE_LOCK_RAD,1.65);assert.equal(racingYokeAngle(8),F1_YOKE_LOCK_RAD);assert.equal(racingYokeAngle(-8),-F1_YOKE_LOCK_RAD);assert.equal(racingYokeAngle(.64),.64);assert.equal(racingYokeAngle(NaN),0);
});
