import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
import {presetIds} from '../src/race/engine-selection.mjs';
import {resolveSimcadeAssists,rallySurfacesForSetup} from '../src/race/simcade-presets.mjs';
import {createVehicleFromPreset,createAnalyticPlaneRaycaster,Quat} from '../src/simcade/index.js';
import {ENGINE_VOICES} from '../src/render/audio/engine-voice.mjs';

const cars=createVehicleCatalog();
for(const kind of ['polo','skoda']){
  test(kind+' locked rear wheels cannot pull down engine rpm with the rear drive disconnected',()=>{
    const {drivetrain,config}=createVehicleFromPreset(presetIds[kind],{setupVariant:'tarmac'});
    const {gearRatios,finalDrive}=config.drivetrain.gearbox;
    const speed=100/3.6,omega=speed/config.tires.front.radiusM;
    const wheels=[omega,omega,0,0].map(angularVelocityRad=>({angularVelocityRad,isGrounded:true,slipRatio:0}));
    const rpm=omega*gearRatios[2]*finalDrive*30/Math.PI;
    drivetrain.gear=3;
    drivetrain.rpm=rpm;
    for(let i=0;i<60;i++){
      const {driveTorques}=drivetrain.step({handbrake:1,throttle:1},{autoShift:true},wheels,speed,1/120);
      assert.ok(driveTorques[0]>0&&driveTorques[1]>0);
      assert.deepEqual(driveTorques.slice(2),[0,0]);
    }
    assert.equal(drivetrain.gear,3);
    assert.ok(Math.abs(drivetrain.rpm-rpm)<1);
  });
  test(kind+' player and garage agree on the wheel pivots, paint and size budget',()=>{
    const car=cars[kind];
    for(const suffix of ['','-garage']){
      const bytes=readFileSync(new URL('../assets/vehicle-previews/'+kind+suffix+'.glb',import.meta.url));
      assert.ok(bytes.length<(suffix?8:30)*1024*1024);
      const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
      const {materials,nodes,images,meshes,accessors}=gltf;
      assert.ok(images.every(i=>['image/png','image/jpeg'].includes(i.mimeType)));
      assert.ok(materials.find(m=>m.name==='Livery').pbrMetallicRoughness.baseColorTexture);
      for(const axle of ['FL','FR','RL','RR']){
        const wheel=nodes.find(n=>n.name.startsWith('wheel_'+axle)&&/Toyo|TIRES/.test(n.name));
        assert.deepEqual(wheel.translation,[(axle[1]==='L'?-1:1)*car.wheelX,car.tires[0],axle[0]==='F'?car.wheelFZ:car.wheelRZ]);
        const pos=accessors[meshes[wheel.mesh].primitives[0].attributes.POSITION];
        assert.ok(Math.abs(pos.min[1]+car.tires[0])<.004);
        assert.ok(Math.max(...[pos.min[0],pos.max[0]].map(Math.abs))+car.wheelX<=car.width/2+.001);
      }
    }
  });
  for(const [setup,surface] of [['snow','snow_packed'],['tarmac','asphalt_dry'],['gravel','gravel_loose']]){
    test(kind+' '+setup+' has independent AWD, wheel dimensions and instruments',()=>{
      const car=cars[kind],voice=ENGINE_VOICES[kind];
      const v=createVehicleFromPreset(presetIds[kind],{setupVariant:setup,customSurfaces:rallySurfacesForSetup(setup,{})});
      const {chassis,drivetrain:d,tires}=v.config;
      assert.equal(chassis.massKg,car.mass);
      assert.ok(Math.abs(chassis.dimensions.wheelbaseM-(car.wheelRZ-car.wheelFZ))<1e-6);
      assert.equal(chassis.dimensions.trackFrontM,2*car.wheelX);
      assert.equal(tires.front.radiusM,car.tires[0]);
      assert.equal(d.layout,'AWD');assert.equal(d.hybridSystem.enabled,false);
      assert.equal(d.gearbox.gearRatios.length,car.gears);
      assert.equal(d.maxRpm,voice.redline);assert.equal(d.idleRpm,voice.idle);
      assert.equal(Math.max(...d.torqueCurveIceNm.map(pt=>pt[1])),voice.referenceTorque);
      assert.equal(Math.round(Math.max(...d.torqueCurveIceNm.map(([rpm,t])=>rpm*t*Math.PI/30000))),car.kw);
      const raycast=createAnalyticPlaneRaycaster({surfaceResolver:()=>surface});
      v.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
      v.setInputs({throttle:.6});
      for(let i=0;i<360;i++)v.step(1/120,raycast);
      assert.ok(v.getTelemetry().chassis.forwardSpeedKmh>10);
    });
  }
}

function run(kind,mode){
  const raycast=createAnalyticPlaneRaycaster({surfaceResolver:()=> 'asphalt_dry'});
  const vehicle=createVehicleFromPreset(presetIds[kind],{setupVariant:'tarmac',subStepHz:120,assistPreset:resolveSimcadeAssists(mode).profile});
  vehicle.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
  vehicle.setInputs({throttle:1,allowAutoReverse:false});
  let t,launch,topGear=0;
  for(let i=1;i<=2400;i++){
    vehicle.step(1/120,raycast);t=vehicle.getTelemetry();
    if(!launch&&t.chassis.forwardSpeedKmh>=100)launch={seconds:i/120,gear:t.drivetrain.gear,rpm:Math.round(t.drivetrain.rpm)};
    topGear=Math.max(topGear,t.drivetrain.gear);
  }
  assert.equal(topGear,cars[kind].gears);
  const speed=t.chassis.forwardSpeedKmh;
  vehicle.resetOnSurface({x:0,y:0,z:0},new Quat(),raycast);
  vehicle.body.linearVelocity.set(0,0,-22);
  for(const w of vehicle.suspension.wheels)w.angularVelocityRad=22/w.tireCfg.radiusM;
  let slip=0;
  for(let i=0;i<135;i++){
    vehicle.setInputs({steer:.26,throttle:.28,handbrake:i<48?1:0});
    vehicle.step(1/120,raycast);
    slip=Math.max(slip,Math.abs(vehicle.getTelemetry().chassis.sideslipAngleDeg));
  }
  return {kind,mode,...launch,speed,slip};
}

for(const mode of ['sport','pro','simulation'])test('Distinct acceleration, gearing and handbrake response in '+mode,()=>{
  const a=run('polo',mode),b=run('skoda',mode);
  console.log(a,b);
  assert.ok(a.seconds<b.seconds&&b.seconds<7);
  assert.notEqual(a.rpm,b.rpm);
  assert.ok(a.slip>5&&b.slip>5&&Math.abs(a.slip-b.slip)>.1);
});
