import test from 'node:test';
import assert from 'node:assert/strict';
import { Group,Quaternion,Vector3 } from '../three.module.js';
import { vehicleBox,overlapBoxes,sweptBoxes,resolveVehiclePair } from '../src/race/obb-contact.mjs';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createAnalyticPlaneRaycaster } from '../src/simcade/index.js';
import { createArcadeDriver } from '../src/race/arcade-driver.js';
import { dynamics } from '../src/race/race-dynamics.mjs';

const dimensions={length:4,width:2,height:1.2};
const rotation=yaw=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw);
const pose=(x,y,z,yaw=0)=>({position:{x,y,z},quaternion:rotation(yaw)});

test('OBB SAT handles rotated sides and vertical clearance',()=>{
  const a=vehicleBox(pose(0,0,0,Math.PI/4),dimensions);
  const b=vehicleBox(pose(3,0,0,-Math.PI/4),dimensions);
  const hit=overlapBoxes(a,b);
  assert.ok(hit.depth>0&&hit.normal.dot(a.center.clone().sub(b.center))>0);
  assert.ok(overlapBoxes(a,vehicleBox(pose(0,2,0),dimensions))===null);
  assert.ok(overlapBoxes(a,vehicleBox(pose(8,0,0),dimensions))===null);
});

test('swept OBB detects a complete crossing between separated endpoint poses',()=>{
  const a0=vehicleBox(pose(-3,0,0),dimensions),a1=vehicleBox(pose(3,0,0),dimensions);
  const b=vehicleBox(pose(0,0,0),dimensions);
  assert.equal(overlapBoxes(a0,b),null);
  assert.equal(overlapBoxes(a1,b),null);
  const hit=sweptBoxes(a0,a1,b,b);
  assert.ok(hit.swept&&Math.abs(hit.time-1/6)<1e-8&&hit.normal.x<-.99);
  const high0=vehicleBox(pose(-3,3,0),dimensions),high1=vehicleBox(pose(3,3,0),dimensions);
  assert.equal(sweptBoxes(high0,high1,b,b),null);
});

const raycast=createAnalyticPlaneRaycaster();
function puma(x,z,yaw,velocity){
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',setupVariant:'tarmac',raycast});
  const position={x,y:0,z};
  driver.reset({position,surfacePoint:position,quaternion:rotation(yaw),linearVelocity:velocity});
  return {driver,dimensions:{length:4.22,width:1.875,height:1.32}};
}

function collide(a,b){
  for(let i=0;i<240;i++){
    a.previousState=a.driver.getState();b.previousState=b.driver.getState();
    a.driver.step(1/120);b.driver.step(1/120);
    const beforeA=a.driver.getState(),beforeB=b.driver.getState();
    const hit=resolveVehiclePair(a,b);
    if(hit&&hit.impactSpeed>1){
      return {hit,beforeA,beforeB,afterA:a.driver.getState(),afterB:b.driver.getState()};
    }
  }
  assert.fail('No physical collision');
}

test('head-on impact gives both SDK bodies opposite changes in velocity',()=>{
  const a=puma(0,3,0,{x:0,y:0,z:-16}),b=puma(0,-3,Math.PI,{x:0,y:0,z:16});
  const {hit,beforeA,beforeB,afterA,afterB}=collide(a,b);
  assert.ok(hit.impactSpeed>20);
  assert.ok(afterA.linearVelocity.z>beforeA.linearVelocity.z);
  assert.ok(afterB.linearVelocity.z<beforeB.linearVelocity.z);
  const momentumBefore=new Vector3().copy(beforeA.linearVelocity).add(beforeB.linearVelocity);
  const momentumAfter=new Vector3().copy(afterA.linearVelocity).add(afterB.linearVelocity);
  assert.ok(momentumBefore.distanceTo(momentumAfter)<1e-6);
});

test('side impact rotates the contacted car and reduces the striking velocity',()=>{
  const a=puma(-4,1,-Math.PI/2,{x:15,y:0,z:0}),b=puma(0,0,0,{x:0,y:0,z:0});
  const {beforeA,afterA,afterB}=collide(a,b);
  assert.ok(afterA.linearVelocity.x<beforeA.linearVelocity.x);
  assert.ok(afterB.linearVelocity.x>0);
  assert.ok(Math.abs(afterB.angularVelocity.y)>.1);
});

test('rear impact transfers forward momentum to the slower car',()=>{
  const a=puma(0,5,0,{x:0,y:0,z:-20}),b=puma(0,0,0,{x:0,y:0,z:-8});
  const {beforeA,beforeB,afterA,afterB}=collide(a,b);
  assert.ok(afterA.linearVelocity.z>beforeA.linearVelocity.z);
  assert.ok(afterB.linearVelocity.z<beforeB.linearVelocity.z);
});

function arcade(x,z,yaw,velocity){
  const car={group:new Group(),chassis:new Group(),spinners:[],steerPivots:[],
    v:{mass:1050,length:4.3,width:1.9,height:1.4}};
  const record={car,pos:new Vector3(),yaw,speed:0,motion:dynamics(),slide:0,lateralSpeed:0};
  const driver=createArcadeDriver(record,()=>{});
  driver.reset({position:{x,y:.2,z},quaternion:rotation(yaw),linearVelocity:velocity});
  return {driver,record,dimensions:{length:car.v.length,width:car.v.width,height:car.v.height}};
}

function kineticEnergy(racer){
  const state=racer.driver.getState(),body=racer.driver.getTelemetry().rigidBody;
  const omega=new Vector3().copy(state.angularVelocity).applyQuaternion(new Quaternion().copy(state.quaternion).invert());
  return .5*body.massKg*new Vector3().copy(state.linearVelocity).lengthSq()
    +.5*(body.inertiaLocal.x*omega.x**2+body.inertiaLocal.y*omega.y**2+body.inertiaLocal.z*omega.z**2);
}

test('mixed SDK and Arcade contact transfers linear impulse and changes Arcade heading',()=>{
  const a=puma(-2.2,1,-Math.PI/2,{x:15,y:0,z:0});
  const b=arcade(0,0,0,{x:0,y:0,z:0});
  const beforeA=a.driver.getState(),beforeB=b.driver.getState();
  const hit=resolveVehiclePair(a,b);
  assert.ok(hit?.impactSpeed>1);
  const afterA=a.driver.getState(),afterB=b.driver.getState();
  assert.ok(afterA.linearVelocity.x<beforeA.linearVelocity.x);
  assert.ok(afterB.linearVelocity.x>0);
  assert.ok(Math.abs(afterB.angularVelocity.y)>.1);
  assert.notEqual(afterB.quaternion.y,beforeB.quaternion.y);
  const momentumA=new Vector3().copy(afterA.linearVelocity).sub(beforeA.linearVelocity).multiplyScalar(a.driver.getTelemetry().rigidBody.massKg);
  const momentumB=new Vector3().copy(afterB.linearVelocity).sub(beforeB.linearVelocity).multiplyScalar(b.driver.getTelemetry().rigidBody.massKg);
  assert.ok(momentumA.add(momentumB).length()<1e-6);
});

test('repeated mixed three-car contact does not create kinetic energy',()=>{
  const cars=[puma(0,3.6,0,{x:0,y:0,z:-16}),arcade(.1,0,0,{x:0,y:0,z:-5}),arcade(-.1,-3.6,0,{x:0,y:0,z:0})];
  const energy=()=>cars.reduce((s,car)=>s+kineticEnergy(car),0);
  let before=energy(),contacts=0;
  for(let i=0;i<20;i++)for(let a=0;a<cars.length;a++)for(let b=a+1;b<cars.length;b++){
    const hit=resolveVehiclePair(cars[a],cars[b]);
    if(hit)contacts++;
    const after=energy();
    assert.ok(after<=before+1e-4,`Energy increased ${before} -> ${after}`);
    before=after;
  }
  assert.ok(contacts>2);
  assert.ok(before<cars.length*100000);
});
