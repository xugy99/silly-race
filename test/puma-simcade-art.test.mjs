import assert from 'node:assert/strict';
import test from 'node:test';
import { Group,Vector3,Quaternion } from '../three.module.js';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { createSimcadePhysicsVisuals } from '../src/vehicles/simcade-art.js';
import { pumaArtAlignment,pumaPhysicsOverrides,mclarenPhysicsGeometry,mclarenPhysicsOverrides,mclarenArtAlignment } from '../src/race/simcade-presets.mjs';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createAnalyticPlaneRaycaster } from '../src/simcade/index.js';

test('Puma body and wheel world transforms follow the SDK state including suspension',()=>{
  const v=createVehicleCatalog().puma,group=new Group(),spinners=[],pads=[];
  for(const side of [-1,1])for(const front of [true,false]){
    const pivot=new Group(),wheel=new Group(),pad=new Group();
    pivot.position.set(side*v.wheelX,v.tires[0],front?v.wheelFZ:v.wheelRZ);
    wheel.userData.front=front;
    group.add(pivot);pivot.add(wheel,pad);spinners.push(wheel);pads.push(pad);
  }
  const car={group,spinners,pads};
  const visuals=createSimcadePhysicsVisuals(car,pumaArtAlignment(v));
  const raycast=createAnalyticPlaneRaycaster();
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',setupVariant:'tarmac',raycast,tuningOverrides:pumaPhysicsOverrides(v,'tarmac')});
  const position={x:10,y:0,z:5},orientation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.8);
  driver.reset({position,surfacePoint:position,quaternion:orientation});
  driver.setInput({throttle:.6,steering:.2});
  for(let i=0;i<240;i++)driver.step(1/120);
  const state=driver.getState();
  visuals.update(state);
  group.updateWorldMatrix(true,true);
  for(const spinner of spinners){
    const id=(spinner.userData.front?'F':'R')+(spinner.parent.position.x<0?'L':'R');
    const wheel=state.wheels.find(w=>w.id===id);
    assert.ok(spinner.getWorldPosition(new Vector3()).distanceTo(wheel.position)<1e-8);
    const expected=new Quaternion(wheel.quaternion.x,wheel.quaternion.y,wheel.quaternion.z,wheel.quaternion.w);
    assert.ok(Math.abs(spinner.getWorldQuaternion(new Quaternion()).dot(expected))>1-1e-8);
  }
  assert.ok(group.userData.simcadePose);
  driver.reset({position:{x:10,y:4,z:5},quaternion:orientation});
  visuals.update(driver.getState());
  assert.ok(pads.every(pad=>!pad.visible));
});

test('McLaren fitted wheel width scale preserves exact physical world hub pose during steering',()=>{
  const v=createVehicleCatalog().mclaren,group=new Group(),spinners=[],pads=[];
  group.scale.x=2/2.117;
  for(const side of [-1,1])for(const front of [true,false]){
    const pivot=new Group(),wheel=new Group(),pad=new Group();
    pivot.position.set(side*(front?.75209:.763)/group.scale.x,.36318,front?-1.78:1.82);
    wheel.userData={front,radius:.36318};
    group.add(pivot);pivot.add(wheel,pad);spinners.push(wheel);pads.push(pad);
  }
  const car={group,spinners,pads},axles=mclarenPhysicsGeometry(car);
  const visuals=createSimcadePhysicsVisuals(car,mclarenArtAlignment(axles));
  const driver=createSimcadeDriver({presetId:'f1_2026',raycast:createAnalyticPlaneRaycaster(),tuningOverrides:mclarenPhysicsOverrides(v,axles)});
  const point={x:10,y:0,z:5},quaternion=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.8);
  driver.reset({position:point,surfacePoint:point,quaternion});
  driver.setInput({throttle:.6,steering:.2});
  for(let i=0;i<240;i++)driver.step(1/120);
  const state=driver.getState();
  visuals.update(state);
  group.updateWorldMatrix(true,true);
  for(const spinner of spinners){
    const id=(spinner.userData.front?'F':'R')+(spinner.parent.position.x<0?'L':'R');
    const wheel=state.wheels.find(w=>w.id===id);
    assert.ok(spinner.getWorldPosition(new Vector3()).distanceTo(wheel.position)<1e-8);
    const expected=new Quaternion(wheel.quaternion.x,wheel.quaternion.y,wheel.quaternion.z,wheel.quaternion.w);
    assert.ok(Math.abs(spinner.getWorldQuaternion(new Quaternion()).dot(expected))>1-1e-8);
    assert.ok(Math.abs(spinner.getWorldScale(new Vector3()).x-group.scale.x)<1e-8);
  }
});
