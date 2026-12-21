import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { mclarenPhysicsOverrides, resolveSimcadeAssists } from '../src/race/simcade-presets.mjs';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat } from '../src/simcade/index.js';
import { createSimcadeInputFilter } from '../src/race/driving-controls.mjs';
import { Quaternion,Vector3,Euler } from '../three.module.js';
import { createRaceConfig,configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalRoad } from '../src/tracks/physical-road.mjs';
import { createPhysicalRoadRaycast } from '../src/tracks/physical-raycast.mjs';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createBodyContactProxy } from '../src/race/body-contact.mjs';

const art = createVehicleCatalog().mclaren;
const axles = {
  front: { z: -1.78, trackM: 1.50418, radiusM: .36318 },
  rear: { z: 1.82, trackM: 1.526, radiusM: .36318 }
};
const hz = 120;
const raycast = createAnalyticPlaneRaycaster();

function alignedF1() {
  return createVehicleFromPreset('f1_2026', { subStepHz: hz,
    tuningOverrides: mclarenPhysicsOverrides(art, axles),
    assistPreset: resolveSimcadeAssists('sport').profile });
}

function reset(vehicle, speed = 0, ground = raycast) {
  vehicle.resetOnSurface({ x: 0, y: 0, z: 0 }, new Quat(), ground);
  vehicle.body.linearVelocity.set(0, 0, -speed);
  for (const wheel of vehicle.suspension.wheels) wheel.angularVelocityRad = speed / wheel.tireCfg.radiusM;
  vehicle.setInputs({ throttle: 0, brake: 0, steer: 0, allowAutoReverse: false, activeAeroXMode: false });
}

test('aligned McLaren stays grounded with stiff suspension and reduced clearance under downforce', () => {
  function measure(target) {
    const vehicle = alignedF1();
    reset(vehicle, target);
    let minY = Infinity, maxY = 0, minGround = 4, maxBottoming = 0, maxDownforce = 0;
    for (let i = 0; i < 5 * hz; i++) {
      const speed = vehicle.getTelemetry().chassis.forwardSpeedKmh / 3.6;
      vehicle.setInputs({ throttle: target ? Math.max(0, Math.min(1, (target - speed) * .22 + .12)) : 0,
        brake: target ? Math.max(0, Math.min(1, (speed - target) * .22)) : 1 });
      vehicle.step(1 / hz, raycast);
      if (i < hz) continue;
      const t = vehicle.getTelemetry();
      minY = Math.min(minY, t.chassis.position.y);
      maxY = Math.max(maxY, t.chassis.position.y);
      minGround = Math.min(minGround, t.chassis.groundedWheelCount);
      maxBottoming = Math.max(maxBottoming, t.chassis.bottomingIntensity);
      maxDownforce = Math.max(maxDownforce, t.aerodynamics.totalDownforceN);
    }
    return { minY, maxY, minGround, maxBottoming, maxDownforce };
  }
  const stationary = measure(0), medium = measure(50), fast = measure(85);
  assert.ok(stationary.minY > .04 && stationary.maxY < .05);
  assert.ok(fast.minY > .02 && fast.maxY < medium.minY && medium.maxY < stationary.minY);
  for (const state of [stationary, medium, fast]) {
    assert.equal(state.minGround, 4);
    assert.ok(state.maxBottoming < .05);
    assert.ok(state.maxY - state.minY < .003);
  }
  assert.ok(fast.maxDownforce > medium.maxDownforce && medium.maxDownforce > 0);
});

test('McLaren keyboard steering at 270 km/h limits yaw and recovers smoothly', () => {
  function measure(filtered) {
    const vehicle=alignedF1(),filter=createSimcadeInputFilter('mclaren');
    reset(vehicle,75);
    let maxYaw=0,maxSlip=0,maxSteer=0,maxYawStep=0,lastYaw=0,minGround=4;
    for(let i=0;i<2*hz;i++){
      const previous=vehicle.getTelemetry().chassis;
      let input={steering:i<hz?1:0,throttle:.4,brake:0,handbrake:0};
      if(filtered)input=filter.update(input,1/hz,{speedMps:previous.forwardSpeedKmh/3.6,sideslipDeg:previous.sideslipAngleDeg,
        sources:{steering:'keyboard',throttle:'gamepad'}});
      vehicle.setInputs({throttle:input.throttle,steer:input.steering});
      vehicle.step(1/hz,raycast);
      const t=vehicle.getTelemetry(),yaw=t.chassis.angularVelocity.y;
      maxYaw=Math.max(maxYaw,Math.abs(yaw));maxYawStep=Math.max(maxYawStep,Math.abs(yaw-lastYaw));lastYaw=yaw;
      maxSlip=Math.max(maxSlip,Math.abs(t.chassis.sideslipAngleDeg));
      maxSteer=Math.max(maxSteer,Math.abs(t.assists.effectiveSteerDeg));
      minGround=Math.min(minGround,t.chassis.groundedWheelCount);
    }
    return {maxYaw,maxYawStep,maxSlip,maxSteer,minGround,final:vehicle.getTelemetry().chassis};
  }
  const raw=measure(false),filtered=measure(true);
  assert.ok(filtered.maxSteer<2&&filtered.maxYaw<raw.maxYaw&&filtered.maxYawStep<.1);
  assert.ok(filtered.maxSlip<3&&filtered.final.forwardSpeedKmh>raw.final.forwardSpeedKmh);
  assert.ok(Math.abs(filtered.final.sideslipAngleDeg)<1);
  assert.equal(filtered.minGround,4);
});

test('McLaren physical braking from 200 km/h is stronger on dry asphalt than wet',()=>{
  function stop(surface){
    const ground=createAnalyticPlaneRaycaster({surfaceResolver:()=>surface}),vehicle=alignedF1();
    reset(vehicle,200/3.6,ground);
    vehicle.setInputs({brake:1});
    let minGround=4;
    for(let i=0;i<10*hz&&vehicle.getTelemetry().chassis.speedKmh>.5;i++){
      vehicle.step(1/hz,ground);
      minGround=Math.min(minGround,vehicle.getTelemetry().chassis.groundedWheelCount);
    }
    const t=vehicle.getTelemetry().chassis;
    assert.ok(t.speedKmh<=.5);
    assert.equal(minGround,4);
    return Math.hypot(t.position.x,t.position.z);
  }
  const dry=stop('asphalt_dry'),wet=stop('asphalt_wet');
  assert.ok(dry>40&&dry<80&&wet>dry*1.2);
});

test('McLaren X aero reduces actual drag and downforce at the same speed and closes under braking',()=>{
  function at60(xMode){
    const vehicle=alignedF1();
    reset(vehicle,52);
    vehicle.setInputs({throttle:1,activeAeroXMode:xMode});
    let previous=vehicle.getTelemetry(),telemetry;
    for(let i=0;i<20*hz;i++){
      vehicle.step(1/hz,raycast);
      telemetry=vehicle.getTelemetry();
      if(telemetry.chassis.speedMps>=60)break;
      previous=telemetry;
    }
    assert.ok(telemetry.chassis.speedMps>=60);
    const f=(60-previous.chassis.speedMps)/(telemetry.chassis.speedMps-previous.chassis.speedMps);
    const interpolate=field=>previous.aerodynamics[field]+(telemetry.aerodynamics[field]-previous.aerodynamics[field])*f;
    assert.equal(telemetry.aerodynamics.activeMode,xMode?'X_MODE':'Z_MODE');
    assert.ok(xMode?interpolate('xModeFlapBlend')>.95:interpolate('xModeFlapBlend')===0);
    vehicle.setInputs({brake:1,throttle:0});
    vehicle.step(1/hz,raycast);
    assert.equal(vehicle.getTelemetry().aerodynamics.activeMode,'Z_MODE');
    return {drag:interpolate('dragForceN'),downforce:interpolate('totalDownforceN')};
  }
  const z=at60(false),x=at60(true);
  assert.ok(x.drag<z.drag*.8&&x.downforce<z.downforce*.8);
});

test('McLaren crosses a real raised Lakeside curb, bottoms briefly and regains four asphalt contacts',()=>{
  const config=createRaceConfig();configureCourse(config,COURSES.lake);
  const track=buildTrackData(COURSES.lake,config);
  const ground=createPhysicalRoadRaycast(buildPhysicalRoad(track,{courseKey:'lake',halfWidth:config.trackHalfWidth,curbs:true}));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function drive(latStart){
    let index=409;
    const driver=createSimcadeDriver({presetId:'f1_2026',raycast:ground,tuningOverrides:mclarenPhysicsOverrides(art,axles)});
    const body=createBodyContactProxy({length:art.length,width:art.width,height:art.height-.043,raycast:ground});
    const position=track.pos[index].clone().addScaledVector(track.right[index],latStart);
    const hit=ground({x:position.x,y:position.y+3,z:position.z},{x:0,y:-1,z:0},6);
    const quaternion=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3().copy(hit.normal))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),track.yaw[index]));
    driver.reset({position,surfacePoint:hit.point,quaternion,linearVelocity:track.tan[index].clone().multiplyScalar(35)});
    let maxBottoming=0,maxPenetration=0,maxVertical=0,curbSteps=0,mixed=false,settled=0;
    for(let i=0;i<3*hz;i++){
      const t=driver.getTelemetry().chassis,p=t.position,speed=t.forwardSpeedKmh/3.6;
      index=track.locateIdx(p,index);
      const relative=new Vector3().copy(p).sub(track.pos[index]);
      const s=track.cum[index]+relative.dot(track.tan[index]);
      const aim=track.pos[track.sToIdx(s+8+speed*.4)];
      const yaw=new Euler().setFromQuaternion(new Quaternion().copy(t.quaternion),'YXZ').y;
      const dx=aim.x-p.x,dz=aim.z-p.z,error=Math.atan2(-dx,-dz)-yaw;
      const steer=clamp(-Math.atan(2*3.6*Math.sin(error)/Math.max(3,Math.hypot(dx,dz)))/.384*1.3,-1,1);
      driver.setInput({throttle:clamp((35-speed)*.22+.1,0,1),brake:clamp((speed-35)*.22,0,1),steering:steer});
      driver.step(1/hz);
      const contact=body.resolve(driver),after=driver.getTelemetry();
      maxPenetration=Math.max(maxPenetration,contact?.depth??0);
      maxBottoming=Math.max(maxBottoming,after.chassis.bottomingIntensity);
      maxVertical=Math.max(maxVertical,Math.abs(after.chassis.linearVelocity.y));
      const curb=after.wheels.some(w=>w.isGrounded&&w.surfaceId==='curb_rumble');
      if(curb)curbSteps++;
      mixed ||= curb&&after.wheels.some(w=>w.isGrounded&&w.surfaceId==='asphalt_dry');
      settled=after.wheels.every(w=>w.isGrounded&&w.surfaceId==='asphalt_dry')?settled+1:0;
    }
    return {maxBottoming,maxPenetration,maxVertical,curbSteps,mixed,settled,final:driver.getTelemetry().chassis};
  }
  const asphalt=drive(0),curb=drive(5.95);
  assert.equal(asphalt.maxBottoming,0);
  assert.ok(curb.mixed&&curb.curbSteps>0&&curb.maxBottoming>.05);
  assert.ok(curb.maxVertical>asphalt.maxVertical&&curb.maxVertical<3);
  assert.ok(curb.maxPenetration<.05&&curb.settled>2*hz);
  assert.ok(curb.final.forwardSpeedKmh>100&&curb.final.bottomingIntensity===0);
});
