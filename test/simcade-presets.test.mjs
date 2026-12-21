import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { pumaPhysicsOverrides,pumaArtAlignment,resolveSimcadeAssists,pumaSetupForCourse,pumaSurfacesForSetup,mclarenPhysicsGeometry,mclarenPhysicsOverrides,mclarenArtAlignment } from '../src/race/simcade-presets.mjs';
import { createVehicleFromPreset,createAnalyticPlaneRaycaster,Quat,ASSIST_PRESETS } from '../src/simcade/index.js';

const art=createVehicleCatalog().puma;
const raycast=createAnalyticPlaneRaycaster();
test('three Simcade assist modes resolve in order with safe individual overrides',()=>{
  assert.deepEqual(resolveSimcadeAssists('fun',{tc:1}),{mode:'fun',overrides:{},profile:null});
  const modes=['sport','pro','simulation'].map(mode=>resolveSimcadeAssists(mode));
  for(const field of ['softTcStrength','softAbsStrength','yawStabilityAssist','counterSteerAssist']){
    for(let i=1;i<modes.length;i++)assert.ok(modes[i-1].profile[field]>modes[i].profile[field]);
  }
  assert.deepEqual(modes[0].profile,{...ASSIST_PRESETS.arcade_hero,autoShift:true});
  assert.deepEqual(modes[1].profile,{...ASSIST_PRESETS.simcade_pro,autoShift:true});
  assert.deepEqual(modes[2].profile,{...ASSIST_PRESETS.pure_sim,autoShift:true});
  assert.ok(modes.every(mode=>mode.profile.autoShift));
  assert.equal(resolveSimcadeAssists('unknown').mode,'sport');
  const result=resolveSimcadeAssists('pro',{tc:0,abs:1,stability:.2,countersteer:NaN,unrelated:1});
  assert.deepEqual(result.overrides,{tc:0,abs:1,stability:.2});
  assert.equal(result.profile.softTcStrength,0);
  assert.equal(result.profile.softAbsStrength,1);
  assert.equal(result.profile.yawStabilityAssist,.2);
  assert.equal(result.profile.counterSteerAssist,modes[1].profile.counterSteerAssist);
});
for(const setupVariant of ['tarmac','gravel']){
  test(`Puma ${setupVariant} physics matches its art without changing setup clearance`,()=>{
    const options={setupVariant,customSurfaces:{asphalt_dry:{roughnessAmplitude:0}}};
    const stock=createVehicleFromPreset('wrc_ford_puma_rally1',options);
    const adapted=createVehicleFromPreset('wrc_ford_puma_rally1',{...options,tuningOverrides:pumaPhysicsOverrides(art,setupVariant)});
    const dims=adapted.config.chassis.dimensions,alignment=pumaArtAlignment(art);
    assert.equal(dims.lengthM,art.length);
    assert.equal(dims.widthM,art.width);
    assert.ok(Math.abs(dims.wheelbaseM-2.6)<1e-8);
    assert.ok(Math.abs(dims.trackFrontM-1.626)<1e-8);
    assert.ok(Math.abs(dims.trackRearM-1.626)<1e-8);
    for(const wheel of adapted.suspension.wheels){
      assert.ok(Math.abs(Math.abs(wheel.mountLocal.x)-art.wheelX)<1e-8);
      assert.ok(Math.abs(wheel.mountLocal.z+alignment.axleMidpointZ-(wheel.axle==='front'?art.wheelFZ:art.wheelRZ))<1e-8);
      assert.equal(wheel.tireCfg.radiusM,.323);
      assert.equal(wheel.suspCfg.springRateNPerM,stock.config.suspension[wheel.axle].springRateNPerM);
      assert.equal(wheel.suspCfg.maxTravelM,stock.config.suspension[wheel.axle].maxTravelM);
    }
    for(const vehicle of [stock,adapted])vehicle.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
    assert.ok(Math.abs(adapted.getTelemetry().chassis.position.y-stock.getTelemetry().chassis.position.y)<1e-6);
  });
}

test('Puma snow setup preserves geometry and has a distinct suspension and tire compound',()=>{
  assert.equal(pumaSetupForCourse({snow:true,gravel:true}),'snow');
  assert.equal(pumaSetupForCourse({gravel:true}),'gravel');
  assert.equal(pumaSetupForCourse({}),'tarmac');
  const snow=createVehicleFromPreset('wrc_ford_puma_rally1',{setupVariant:'snow',
    tuningOverrides:pumaPhysicsOverrides(art,'snow'),customSurfaces:pumaSurfacesForSetup('snow',{})});
  const gravel=createVehicleFromPreset('wrc_ford_puma_rally1',{setupVariant:'gravel',tuningOverrides:pumaPhysicsOverrides(art,'gravel')});
  assert.deepEqual(snow.config.chassis.dimensions,gravel.config.chassis.dimensions);
  for(const wheel of snow.suspension.wheels){
    const original=gravel.suspension.wheels.find(w=>w.id===wheel.id);
    assert.equal(wheel.tireCfg.radiusM,.323);
    assert.equal(wheel.suspCfg.maxTravelM,.27);
    assert.ok(wheel.suspCfg.springRateNPerM<original.suspCfg.springRateNPerM);
    assert.ok(wheel.tireCfg.baseMu<original.tireCfg.baseMu);
  }
  snow.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
  assert.equal(snow.getTelemetry().chassis.groundedWheelCount,4);
  const surfaces={snow_ice:{frictionMu:.4}};
  assert.equal(pumaSurfacesForSetup('snow',surfaces).snow_ice.frictionMu,.4*1.5);
  assert.equal(surfaces.snow_ice.frictionMu,.4);
});

test('McLaren physics uses the measured fitted front and rear axles and retains static clearance',()=>{
  const scaleX=2/2.117;
  const spinners=[];
  for(const [front,x,z] of [[true,.75209,-1.78],[false,.763,1.82]]){
    for(const side of [-1,1])spinners.push({userData:{front,radius:.36318},parent:{position:{x:side*x/scaleX,z}}});
  }
  const axles=mclarenPhysicsGeometry({spinners,group:{scale:{x:scaleX}}});
  const original=createVehicleFromPreset('f1_2026');
  const adapted=createVehicleFromPreset('f1_2026',{tuningOverrides:mclarenPhysicsOverrides(createVehicleCatalog().mclaren,axles)});
  const d=adapted.config.chassis.dimensions,alignment=mclarenArtAlignment(axles);
  assert.ok(Math.abs(d.wheelbaseM-3.6)<1e-8);
  assert.ok(Math.abs(d.trackFrontM-1.50418)<1e-8&&Math.abs(d.trackRearM-1.526)<1e-8);
  assert.ok(Math.abs(alignment.axleMidpointZ-.02)<1e-8);
  assert.equal(d.lengthM,5.498);
  assert.equal(d.widthM,2);
  assert.ok(adapted.suspension.wheels.every(wheel=>wheel.tireCfg.radiusM===.36318));
  for(const car of [original,adapted])car.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
  assert.ok(Math.abs(adapted.getTelemetry().chassis.position.y-original.getTelemetry().chassis.position.y)<1e-6);
});
