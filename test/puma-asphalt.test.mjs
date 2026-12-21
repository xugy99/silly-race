import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { pumaPhysicsOverrides } from '../src/race/simcade-presets.mjs';
import { createVehicleFromPreset,createAnalyticPlaneRaycaster,Quat,Vec3,ASSIST_PRESETS } from '../src/simcade/index.js';
import { createSimcadeInputFilter } from '../src/race/driving-controls.mjs';

const hz=120,art=createVehicleCatalog().puma;
const raycast=createAnalyticPlaneRaycaster();
function vehicleFor(setupVariant,assistPreset='simcade_pro'){
  return createVehicleFromPreset('wrc_ford_puma_rally1',{setupVariant,subStepHz:hz,assistPreset,tuningOverrides:pumaPhysicsOverrides(art,setupVariant)});
}
function reset(vehicle,speed=0){
  vehicle.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
  vehicle.body.linearVelocity.set(0,0,-speed);
  for(const wheel of vehicle.suspension.wheels)wheel.angularVelocityRad=speed/wheel.tireCfg.radiusM;
  vehicle.setInputs({throttle:0,brake:0,steer:0,handbrake:0,allowAutoReverse:false});
}

function measure(setupVariant){
  const v=vehicleFor(setupVariant);
  reset(v);v.setInputs({throttle:1});
  let launchSteps=0;
  while(launchSteps<10*hz&&v.getTelemetry().chassis.forwardSpeedKmh<100){v.step(1/hz,raycast);launchSteps++;}
  assert.ok(v.getTelemetry().chassis.forwardSpeedKmh>=100);
  const start=v.getTelemetry().chassis.position;
  v.setInputs({throttle:0,brake:1});
  for(let i=0;i<10*hz&&v.getTelemetry().chassis.forwardSpeedKmh>.5;i++)v.step(1/hz,raycast);
  const stop=v.getTelemetry().chassis;
  const stoppingDistance=Math.hypot(stop.position.x-start.x,stop.position.z-start.z);
  assert.ok(stop.forwardSpeedKmh<=.5);
  reset(v,25);v.setInputs({throttle:.25,steer:.25});
  let roll=0,slip=0,minGround=4;
  for(let i=0;i<3*hz;i++){
    v.step(1/hz,raycast);
    const t=v.getTelemetry().chassis;
    const right=Quat.from(t.quaternion).rotateVec3(new Vec3(1,0,0));
    roll=Math.max(roll,Math.abs(Math.asin(Math.max(-1,Math.min(1,right.y))))*180/Math.PI);
    slip=Math.max(slip,Math.abs(t.sideslipAngleDeg));
    minGround=Math.min(minGround,t.groundedWheelCount);
  }
  return {launch:launchSteps/hz,stoppingDistance,roll,slip,minGround};
}

test('aligned Puma tarmac setup is stable and distinct from gravel on dry asphalt',()=>{
  const asphalt=measure('tarmac'),gravel=measure('gravel');
  assert.ok(asphalt.launch>2.5&&asphalt.launch<4.5);
  assert.ok(asphalt.stoppingDistance<35&&asphalt.stoppingDistance<gravel.stoppingDistance);
  assert.ok(asphalt.roll<gravel.roll&&asphalt.slip<gravel.slip);
  assert.ok(asphalt.roll<3&&asphalt.slip<10);
  assert.equal(asphalt.minGround,4);
});

test('Puma tarmac absorbs curb roughness at 90 km/h without bottoming or persistent loss of contact',()=>{
  const v=vehicleFor('tarmac');
  const curbRay=createAnalyticPlaneRaycaster({surfaceResolver:x=>x>.3?'curb_rumble':'asphalt_dry'});
  v.resetOnSurface({x:0,y:0,z:0},new Quat(),curbRay);
  v.body.linearVelocity.set(0,0,-25);
  for(const wheel of v.suspension.wheels)wheel.angularVelocityRad=25/wheel.tireCfg.radiusM;
  v.setInputs({throttle:.2,steer:0,allowAutoReverse:false});
  let fullyGrounded=0;
  for(let i=0;i<3*hz;i++){
    v.step(1/hz,curbRay);
    const t=v.getTelemetry().chassis;
    assert.ok(t.bottomingIntensity<.05);
    assert.ok(Math.abs(t.linearVelocity.y)<1);
    if(t.groundedWheelCount===4)fullyGrounded++;
  }
  assert.ok(fullyGrounded>2*hz);
});

test('Puma keyboard speed limit avoids excessive steering at 90 km/h',()=>{
  function turn(filtered){
    const v=vehicleFor('tarmac'),filter=createSimcadeInputFilter('puma');
    reset(v,25);
    let maxSteer=0,minGround=4;
    for(let i=0;i<3*hz;i++){
      const t=v.getTelemetry();
      let input={throttle:.25,brake:0,steering:1,handbrake:0};
      if(filtered)input=filter.update(input,1/hz,{speedMps:t.chassis.forwardSpeedKmh/3.6,sideslipDeg:t.chassis.sideslipAngleDeg,
        sources:{steering:'keyboard',throttle:'gamepad'}});
      v.setInputs({throttle:input.throttle,brake:0,steer:input.steering,allowAutoReverse:false});
      v.step(1/hz,raycast);
      const result=v.getTelemetry();
      maxSteer=Math.max(maxSteer,Math.abs(result.assists.effectiveSteerDeg));
      minGround=Math.min(minGround,result.chassis.groundedWheelCount);
    }
    return {maxSteer,minGround,speed:v.getTelemetry().chassis.speedKmh};
  }
  const raw=turn(false),filtered=turn(true);
  assert.ok(filtered.maxSteer<20&&filtered.maxSteer<raw.maxSteer);
  assert.ok(filtered.speed>raw.speed+10);
  assert.equal(filtered.minGround,4);
});

test('Puma original accessible preset handbrake locks rear tires, retains front drive and allows drift recovery',()=>{
  function corner(handbrake,overrides){
    const v=vehicleFor('tarmac',{...ASSIST_PRESETS.simcade_accessible,...(overrides?.countersteer===0?{counterSteerAssist:0}:{})});
    const filter=createSimcadeInputFilter('puma');
    reset(v,20);
    let peakSlip=0,peakCountersteer=0,rearSlip=0,rearForce=0,frontForce=0,minGround=4;
    for(let i=0;i<4*hz;i++){
      const time=i/hz,previous=v.getTelemetry().chassis;
      const beta=previous.sideslipAngleDeg;
      const pulling=time>=.2&&time<.7;
      const steering=time<.7?1:Math.abs(beta)>4?Math.sign(beta):0;
      const input=filter.update({steering,throttle:1,brake:0,handbrake:pulling?handbrake:0},1/hz,{
        speedMps:previous.forwardSpeedKmh/3.6,sideslipDeg:beta,
        sources:{steering:'keyboard',throttle:'keyboard'}
      });
      v.setInputs({steer:input.steering,throttle:input.throttle,brake:0,handbrake:input.handbrake});
      v.step(1/hz,raycast);
      const t=v.getTelemetry();
      peakSlip=Math.max(peakSlip,Math.abs(t.chassis.sideslipAngleDeg));
      peakCountersteer=Math.max(peakCountersteer,Math.abs(t.assists.counterSteerContributionDeg));
      minGround=Math.min(minGround,t.chassis.groundedWheelCount);
      if(pulling){
        rearSlip=Math.min(rearSlip,...t.wheels.slice(2).map(w=>w.slipRatio));
        rearForce=Math.min(rearForce,...t.wheels.slice(2).map(w=>w.longitudinalForceN));
        frontForce=Math.max(frontForce,...t.wheels.slice(0,2).map(w=>w.longitudinalForceN));
      }
    }
    return {peakSlip,peakCountersteer,rearSlip,rearForce,frontForce,minGround,final:v.getTelemetry().chassis};
  }
  const grip=corner(0),drift=corner(1),unassisted=corner(1,{countersteer:0});
  assert.ok(drift.rearSlip<-.9 && drift.rearForce<-1000 && drift.frontForce>1000);
  assert.ok(drift.peakSlip>10 && drift.peakSlip>grip.peakSlip+5);
  assert.ok(drift.peakCountersteer>1);
  assert.equal(unassisted.peakCountersteer,0);
  assert.equal(drift.minGround,4);
  assert.ok(Math.abs(drift.final.sideslipAngleDeg)<1 && drift.final.forwardSpeedKmh>60);
});
