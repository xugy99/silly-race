import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createSimcadeInputFilter } from '../src/race/driving-controls.mjs';
import { pumaPhysicsOverrides, pumaSurfacesForSetup, resolveSimcadeAssists, surfacesForAssistMode } from '../src/race/simcade-presets.mjs';
import { GAME_SURFACES } from '../src/tracks/physical-surfaces.mjs';
import { createVehicleFromPreset, createAnalyticPlaneRaycaster, Quat, SURFACES } from '../src/simcade/index.js';

const hz=120, dt=1/hz;
const keyboard={steering:'keyboard',throttle:'keyboard',brake:'keyboard',handbrake:'keyboard'};
const art=createVehicleCatalog().puma;
function run(surface, scenario, mode='sport'){
  const setup=surface==='asphalt_dry'?'tarmac':'snow';
  const custom=surfacesForAssistMode(pumaSurfacesForSetup(setup,GAME_SURFACES),mode), surfaces={...SURFACES,...custom};
  const v=createVehicleFromPreset('wrc_ford_puma_rally1',{
    setupVariant:setup,subStepHz:hz,assistPreset:resolveSimcadeAssists('sport').profile,
    tuningOverrides:pumaPhysicsOverrides(art,setup),customSurfaces:custom
  });
  const ground=createAnalyticPlaneRaycaster({surfaceResolver:()=>surface});
  v.resetOnSurface({x:0,y:0,z:0},new Quat(),ground);
  if(scenario!=='launch'){
    v.body.linearVelocity.set(0,0,-14);
    for(const w of v.suspension.wheels)w.angularVelocityRad=14/w.tireCfg.radiusM;
  }
  const controls=createSimcadeInputFilter('puma');
  let avgSkid=0,peak=0,slide=0,locked=0,initialThrottle,continuous=0,longest=0,released=false,activeAtFive=false;
  for(let i=0;i<8*hz;i++){
    const t=v.getTelemetry(), sec=i/hz;
    const steering=scenario==='launch'?0:sec<.8?1:sec<6?(scenario==='hold'?1:scenario==='counter'?-1:0):0;
    const handbrake=scenario!=='launch'&&sec>=.2&&sec<.32?1:0;
    const throttle=scenario==='launch'||sec<6?1:0;
    const input=controls.update({steering,throttle,brake:0,handbrake},dt,{
      mode,speedMps:t.chassis.forwardSpeedKmh/3.6,sideslipDeg:t.chassis.sideslipAngleDeg,sources:keyboard,
      lowGrip:setup==='snow',telemetry:t,surfaces
    });
    if(i===12)initialThrottle=input.throttle;
    v.setInputs({steer:input.steering,throttle:input.throttle,brake:input.brake,handbrake:input.handbrake,allowAutoReverse:false});
    v.step(dt,ground);
    const after=v.getTelemetry();
    peak=Math.max(peak,Math.abs(after.chassis.sideslipAngleDeg));
    if(Math.abs(after.chassis.sideslipAngleDeg)>10)slide+=dt;
    if(sec>=.7&&sec<6&&Math.abs(after.chassis.sideslipAngleDeg)>10){
      continuous+=dt;longest=Math.max(longest,continuous);
    }else continuous=0;
    if(i===5*hz)activeAtFive=after.assists.driftActive;
    if(sec>6.5&&!after.assists.driftActive)released=true;
    if(after.wheels.slice(2).every(w=>w.slipRatio<-.6))locked+=dt;
    avgSkid+=after.wheels.reduce((sum,w)=>sum+w.skidIntensity,0)/(4*8*hz);
  }
  const t=v.getTelemetry().chassis;
  return {avgSkid,peak,slide,locked,initialThrottle,speed:t.forwardSpeedKmh,finalSlip:Math.abs(t.sideslipAngleDeg),longest,released,activeAtFive};
}
test('Sport digital throttle avoids sustained wheelspin on packed snow, loose snow and ice',()=>{
  for(const surface of ['snow_packed','snow_loose','ice']){
    const direct=run(surface,'launch','pro'), fun=run(surface,'launch');
    assert.ok(fun.avgSkid < direct.avgSkid*.55, JSON.stringify({surface,direct,fun}));
    assert.ok(fun.speed>=direct.speed*.55);
    assert.ok(fun.initialThrottle < direct.initialThrottle);
  }
});
test('Sport handbrake tap sustains physical drift while holding W, then recovers on release',()=>{
  for(const surface of ['asphalt_dry','snow_packed','snow_loose','ice']){
    for(const scenario of ['hold','neutral']){
      const fun=run(surface,scenario);
      assert.ok(fun.peak>12&&fun.peak<40,JSON.stringify({surface,scenario,fun}));
      assert.ok(fun.longest>4.5&&fun.locked>.12&&fun.activeAtFive,JSON.stringify({surface,scenario,fun}));
      assert.ok(fun.finalSlip<5&&fun.speed>15&&fun.released,JSON.stringify({surface,scenario,fun}));
    }
  }
});
test('Sport countersteer trims the snow drift angle without an immediate auto-straighten',()=>{
  for(const surface of ['snow_packed','snow_loose','ice']){
    const fun=run(surface,'counter');
    assert.ok(fun.activeAtFive&&fun.slide>1.5&&fun.released&&fun.finalSlip<6,JSON.stringify({surface,fun}));
  }
});
test('Sport mode releases keyboard pedals, preserves full analog and cancels handbrake on focus change',()=>{
  const c=createSimcadeInputFilter('puma'), input={steering:1,throttle:1,brake:0,handbrake:1};
  let q=c.update(input,dt,{mode:'sport',sources:keyboard,speedMps:12,revision:0});
  assert.equal(q.handbrake,1);
  q=c.update({...input,handbrake:0,steering:0,throttle:0},dt,{mode:'sport',sources:keyboard,speedMps:12,revision:1});
  assert.equal(q.handbrake,0);assert.equal(q.throttle,0);assert.equal(q.steering,0);
  const analog={steering:.37,throttle:.62,brake:.25,handbrake:.4};
  q=c.update(analog,dt,{mode:'sport',sources:{steering:'gamepad',throttle:'gamepad',brake:'gamepad',handbrake:'gamepad'},speedMps:12,revision:1});
  assert.deepEqual(q,analog);
});

test('Sport ice and snow grip is physically stronger while other modes retain exact surface presets',()=>{
  const base={...SURFACES,...pumaSurfacesForSetup('snow',GAME_SURFACES)};
  const fun=surfacesForAssistMode(base,'sport');
  for(const mode of ['fun','pro','simulation'])assert.equal(surfacesForAssistMode(base,mode),base);
  for(const id of ['snow_packed','snow_loose','ice']){
    assert.ok(fun[id].frictionMu>base[id].frictionMu);
    assert.equal(fun[id].id,base[id].id);
  }
  assert.ok(fun.snow_packed.frictionMu>fun.snow_loose.frictionMu&&fun.snow_loose.frictionMu>fun.ice.frictionMu);
  assert.equal(fun.asphalt_dry,base.asphalt_dry);
});

test('live Sport mode change increases actual ice braking grip and switching back restores Pro',()=>{
  const ground=createAnalyticPlaneRaycaster({surfaceResolver:()=> 'ice'});
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',raycast:ground,
    setupVariant:'snow',tuningOverrides:pumaPhysicsOverrides(art,'snow'),
    customSurfaces:pumaSurfacesForSetup('snow',GAME_SURFACES),assistMode:'pro'});
  function stop(mode){
    driver.setAssistProfile(mode,{abs:0,tc:0,stability:0,countersteer:0});
    driver.reset({position:{x:0,y:0,z:0},surfacePoint:{x:0,y:0,z:0},quaternion:{x:0,y:0,z:0,w:1},linearVelocity:{x:0,y:0,z:-16}});
    const start=driver.getState().position;driver.setInput({throttle:0,brake:1,steering:0});
    for(let i=0;i<20*hz&&driver.getTelemetry().chassis.forwardSpeedKmh>.5;i++)driver.step(dt);
    const t=driver.getTelemetry().chassis;
    return Math.hypot(t.position.x-start.x,t.position.z-start.z);
  }
  const pro=stop('pro'), sport=stop('sport'), restored=stop('pro');
  assert.ok(sport<pro*.8,JSON.stringify({pro,sport,restored}));
  assert.ok(Math.abs(restored-pro)<.001,JSON.stringify({pro,sport,restored}));
});
