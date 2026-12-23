import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
import {isRallyCar,presetIds,selectPhysicsEngine} from '../src/race/engine-selection.mjs';
import {resolveSimcadeAssists} from '../src/race/simcade-presets.mjs';
import {createVehicleFromPreset,createAnalyticPlaneRaycaster,Quat} from '../src/simcade/index.js';
import {ENGINE_VOICES} from '../src/render/audio/engine-voice.mjs';
import {engineState} from '../src/render/audio/engine-state.mjs';
import {simcadeAudioTargets} from '../src/render/simcade-audio.mjs';
import {createSimcadeDriver} from '../src/race/simcade-driver.mjs';
import {createSimcadeInputFilter} from '../src/race/driving-controls.mjs';

const car=createVehicleCatalog().mazda6;
const plane=createAnalyticPlaneRaycaster({surfaceResolver:()=> 'asphalt_dry'});
function sedan(mode='sport'){
  const v=createVehicleFromPreset(presetIds.mazda6,{subStepHz:120,assistPreset:resolveSimcadeAssists(mode).profile});
  v.resetOnSurface({x:0,y:0,z:0},new Quat(),plane);
  return v;
}
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('Mazda6 GG sedan matches the GG body reference, FAW 2.3 5AT mass and power points',()=>{
  const {config,drivetrain,body}=sedan();
  const d=config.chassis.dimensions;
  assert.equal(isRallyCar('mazda6'),false);
  assert.equal(selectPhysicsEngine('simcade','mazda6','mesa'),'arcade');
  assert.equal(car.fixedPaint,true);
  assert.deepEqual([car.length,car.width,car.height,car.mass],[4.670,1.780,1.435,1437]);
  assert.deepEqual([d.lengthM,d.widthM,d.heightM,body.mass],[car.length,car.width,car.height,car.mass]);
  close(car.wheelRZ-car.wheelFZ,d.wheelbaseM);
  close(d.wheelbaseM,2.675);
  close(.5-body.comLocal.z/d.wheelbaseM,.6);
  close(car.wheelX*2,1.540);
  for(const axle of ['front','rear']){
    close(config.tires[axle].radiusM,.31595);
    close(config.tires[axle].widthM,.205);
  }
  close(config.steering.maxSteerAngleDeg*16.1,2.54*180);
  assert.equal(config.drivetrain.layout,'FWD');
  const gb=config.drivetrain.gearbox;
  assert.deepEqual(gb.gearRatios,[3.620,1.925,1.285,.933,.692]);
  assert.equal(gb.reverseRatio,-3.405);
  assert.equal(gb.finalDrive,3.863);
  close(drivetrain.sampleIceTorque(4000),204,.01);
  close(drivetrain.sampleIceTorque(6500)*6500*2*Math.PI/60,120000);
  assert.equal(config.drivetrain.maxRpm,6500);
});

test('open front differential, rear parking brake, no rally tap extension or downshift on front lock',()=>{
  const {drivetrain}=sedan();
  const wheels=[5,15,20,20].map(angularVelocityRad=>({angularVelocityRad,isGrounded:true,slipRatio:0}));
  const {driveTorques,brakeTorques}=drivetrain.step({throttle:1,handbrake:1},{},wheels,0,1/120);
  assert.ok(driveTorques[0]>0);
  assert.deepEqual(driveTorques,[driveTorques[0],driveTorques[0],0,0]);
  assert.deepEqual(brakeTorques,[0,0,1250,1250]);
  drivetrain.gear=3;
  drivetrain.step({brake:1},{autoShift:true},wheels,28,1/120);
  assert.equal(drivetrain.shiftTimer,0);
  const filter=createSimcadeInputFilter('mazda6');
  for(const handbrake of [1,0]){
    const input={steering:1,throttle:0,brake:0,handbrake};
    assert.equal(filter.update(input,1/120,{mode:'sport',speedMps:15,sources:{}}).handbrake,handbrake);
  }
});

for(const mode of ['sport','pro','simulation']){
  test('Mazda6 '+mode+' settles, accelerates through three gears and brakes on dry pavement',()=>{
    const v=sedan(mode);
    const t=v.getTelemetry();
    close(t.chassis.position.y,.13);
    assert.equal(t.chassis.groundedWheelCount,4);
    const loads=t.wheels.map(w=>w.normalLoadN);
    close((loads[0]+loads[1])/loads.reduce((a,b)=>a+b),.6,.005);
    for(const w of t.wheels)close(Math.abs(w.worldPosition.x),.770);
    v.setInputs({throttle:1,allowAutoReverse:false});
    for(let i=0;i<1440;i++)v.step(1/120,plane);
    const moving=v.getTelemetry();
    assert.ok(moving.chassis.forwardSpeedKmh>100);
    assert.equal(moving.drivetrain.gear,3);
    assert.equal(moving.drivetrain.hybridTorqueNm,0);
    assert.equal(moving.assists.driftActive,false);
    v.setInputs({brake:1,allowAutoReverse:false});
    for(let i=0;i<660;i++)v.step(1/120,plane);
    assert.ok(v.getTelemetry().chassis.speedMps<.5);
  });
}

test('Mazda6 four-stroke voice uses crank RPM, two firings per revolution and no turbine',()=>{
  const driver=createSimcadeDriver({presetId:presetIds.mazda6,raycast:plane,assistMode:'sport'});
  const voice=ENGINE_VOICES.mazda6,t=driver.getTelemetry();
  assert.equal(t.input.throttle,0);
  assert.deepEqual([voice.cylinders,voice.redline,voice.turbine],[4,6500,0]);
  assert.equal(engineState('mazda6',car,0,0,t,null,0).rpm,voice.idle);
  const revved={...t,drivetrain:{...t.drivetrain,rpm:4200}};
  assert.equal(simcadeAudioTargets(revved,car.top).frequency,140);
  assert.equal(engineState('mazda6',car,0,0,revved,null,0).rpm,4200);
});

test('the cockpit sees the selected gate before the five-speed shift completes',()=>{
  const v=sedan();
  v.setInputs({throttle:1});
  for(let i=0;i<1200&&!v.getTelemetry().drivetrain.isShifting;i++)v.step(1/120,plane);
  const during=v.getTelemetry().drivetrain;
  assert.equal(during.gear,1);
  assert.equal(during.pendingGear,2);
  assert.equal(during.isShifting,true);
  close(during.shiftRemainingSec,v.config.drivetrain.gearbox.shiftTimeSec);
  for(let i=0;i<35;i++)v.step(1/120,plane);
  const after=v.getTelemetry().drivetrain;
  assert.equal(after.gear,2);
  assert.equal(after.pendingGear,2);
  assert.equal(after.shiftRemainingSec,0);
});

test('Atenza race and garage models retain credits, cabin, wheel pivots and plain paint',()=>{
  const models=['','-garage'].map(suffix=>{
    const file=new URL('../assets/vehicle-previews/mazda6'+suffix+'.glb',import.meta.url);
    const bytes=readFileSync(file);
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    assert.equal(bytes.readUInt32LE(8),bytes.length);
    const {asset,nodes,materials,meshes,accessors,images}=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    assert.match(asset.extras.author,/Car2022/);
    assert.match(asset.extras.license,/CC-BY-4\.0/);
    assert.match(asset.extras.source,/19d27d433fe64057babd661934218ffd$/);
    assert.ok(images.length&&images.every(image=>image.bufferView!=null&&!image.uri));
    const paint=materials.find(m=>m.name==='Paint').pbrMetallicRoughness;
    assert.ok(paint.metallicFactor>.5&&!paint.baseColorTexture);
    const byName=new Map(nodes.map(node=>[node.name,node]));
    for(const name of ['Cabin','Console','SteeringBlack','SteeringChrome','Cloth','Stop','MirrorL','MirrorR','Window'])
      assert.ok(byName.has(name),name);
    for(const axle of ['FL','FR','RL','RR']){
      const tyre=byName.get('wheel_'+axle+'_Tyre');
      const rim=byName.get('wheel_'+axle+'_Chrome');
      assert.deepEqual(rim.translation,tyre.translation);
      const [x,y,z]=tyre.translation;
      close(x,car.wheelX*(axle[1]==='L'?-1:1));
      close(z,axle[0]==='F'?car.wheelFZ:car.wheelRZ);
      close(y,car.tires[0]);
      const bounds=accessors[meshes[tyre.mesh].primitives[0].attributes.POSITION];
      close(bounds.min[1]+y,0,.001);
      close(bounds.max[0]-bounds.min[0],.205,.001);
    }
    return {bytes:bytes.length,triangles:meshes.reduce((n,m)=>n+accessors[m.primitives[0].indices].count/3,0)};
  });
  const [race,garage]=models;
  assert.ok(race.bytes<12000000&&garage.bytes<6000000);
  assert.ok(garage.triangles<race.triangles/2);
});
