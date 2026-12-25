// Runs the same inputs on the web Simcade engine and the native port, then compares every sample.
// The web game is read from OCTANE_WEB, ~/src/silly-race, or this repository, whichever exists first.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const web=[process.env.OCTANE_WEB,join(homedir(),'src/silly-race'),join(here,'../..')].find(p=>p&&existsSync(join(p,'src/simcade/index.js')));
const load=file=>import(pathToFileURL(join(web,file)));
const [{createVehicleCatalog},presets,{createVehicleFromPreset,createAnalyticPlaneRaycaster,Quat},{createSimcadeInputFilter},{GAME_SURFACES},{presetIds,isRallyCar}]=await Promise.all(
  ['src/vehicles/catalog.js','src/race/simcade-presets.mjs','src/simcade/index.js','src/race/driving-controls.mjs','src/tracks/physical-surfaces.mjs','src/race/engine-selection.mjs'].map(load));

const axles={front:{z:-1.78,trackM:1.50418,radiusM:.36318},rear:{z:1.82,trackM:1.526,radiusM:.36318}};
const modes=['sport','pro','simulation'],surfaces=['asphalt_dry','curb_rumble','grass','gravel_loose','asphalt_wet','dirt_mud','snow_ice','snow_packed','snow_loose','ice'];
const lowGripSurfaces=new Set(['grass','gravel_loose','dirt_mud','snow_ice','snow_packed','snow_loose','ice']);
const cars=[['mclaren','stock'],['puma','tarmac'],['puma','gravel'],['puma','snow'],['skoda','tarmac'],['skoda','gravel'],['skoda','snow'],['polo','tarmac'],['polo','gravel'],['polo','snow'],['mazda6','stock'],['polo2009','stock']];
const folder=mkdtempSync(join(tmpdir(),'simcade-')),binary=join(folder,'trace');
execFileSync('c++',['-std=c++20','-O2','-Wall','-Wextra','-Werror',join(here,'simcade_test.cpp'),'-o',binary]);
test.after(()=>rmSync(folder,{recursive:true}));

// The same four drives as in simcade_test.cpp: starting speed, starting climb speed, seconds and inputs.
const drives=[
  {name:'long run',speed:0,climb:0,seconds:20,read:t=>({throttle:t<7?1:t>9&&t<14?.6:0,brake:t>7&&t<9?1:t>16?1:0,steering:t>5&&t<6?.3:t>9.5&&t<11?-1:t>11&&t<12?1:t>13&&t<13.6?.7:0,handbrake:t>13&&t<13.5?1:0,aero:t>3&&t<6.5})},
  {name:'slide',speed:22,climb:0,seconds:7,read:t=>({throttle:t<4?.9:0,brake:0,steering:t<.2?0:t<1.8?.8:t<2.6?-.6:t<4?.9:0,handbrake:t>.3&&t<.4||t>2.7&&t<3.1?1:0,slip:t>1&&t<2?28:undefined})},
  {name:'stop and reverse',speed:12,climb:0,seconds:10,read:t=>({brake:t<4?.35:t<7?1:0,throttle:t>7?1:0,steering:t>5&&t<6?.6:0,handbrake:0})},
  {name:'jump',speed:25,climb:5,seconds:5,read:t=>({throttle:t<.8||t>1.6?.7:0,brake:0,steering:t>.3&&t<.7?.4:t>2&&t<3?-.5:0,handbrake:0})}];

function replay(kind,setup,mode,surface,drive,nudge={}){
  const ray=createAnalyticPlaneRaycaster({surfaceResolver:surfaces[surface]}),profile=presets.resolveSimcadeAssists(modes[mode]).profile,vehicle=createVehicleCatalog()[kind];
  const car=createVehicleFromPreset(presetIds[kind],{subStepHz:120,setupVariant:setup,assistPreset:profile,
    customSurfaces:isRallyCar(kind)?presets.rallySurfacesForSetup(setup,GAME_SURFACES):GAME_SURFACES,
    tuningOverrides:kind==='puma'?presets.pumaPhysicsOverrides(vehicle,setup):kind==='mclaren'?presets.mclarenPhysicsOverrides(vehicle,axles):undefined});
  car.surfaces=presets.surfacesForAssistMode(car.surfaces,modes[mode]);
  car.resetOnSurface({x:0,y:0,z:0,...nudge},new Quat(),ray);
  car.body.linearVelocity.set(0,drive.climb,-drive.speed);if(drive.climb)car.body.angularVelocity.set(.4,.2,.3);
  for(const wheel of car.suspension.wheels)wheel.angularVelocityRad=drive.speed/wheel.tireCfg.radiusM;
  const filter=createSimcadeInputFilter(kind),rows=[];
  for(let i=0;i<120*drive.seconds;i++){
    const before=car.getTelemetry(),input=drive.read(i/120);
    const lowGrip=before.wheels.filter(w=>w.isGrounded&&lowGripSurfaces.has(w.surfaceId)).length>=2;
    const f=filter.update(input,1/120,{speedMps:before.chassis.forwardSpeedKmh/3.6,sideslipDeg:before.chassis.sideslipAngleDeg,mode:modes[mode],lowGrip,surfaces:car.surfaces,telemetry:{...before,assistSettings:{profile}},sources:{}});
    car.setInputs({throttle:f.throttle,brake:f.brake,steer:f.steering,handbrake:f.handbrake,activeAeroXMode:Boolean(input.aero),rallySlipTargetDeg:input.slip});
    car._stepSingleSubstep(1/120,ray);
    if(i%12)continue;
    const s=car.getTelemetry(),c=s.chassis;
    rows.push([i,c.position.x,c.position.y,c.position.z,c.speedKmh,c.sideslipAngleDeg,s.drivetrain.rpm,s.wheels[0].slipRatio,s.wheels[2].slipRatio,s.drivetrain.gear,c.gForceLateral,s.aerodynamics.downforceRearN,s.assists.yawAssistTorqueNm,Number(s.assists.driftActive)]);
  }
  return rows;
}
const names=['tick','x','y','z','km/h','sideslip','rpm','front slip','rear slip','gear','lateral g','rear downforce','yaw assist','drifting'];
const TOLERANCE=1e-7,TWINS=[{x:1e-12},{x:-1e-12},{z:1e-12},{x:7e-13,z:-7e-13}];
const difference=(a,b)=>Math.max(...a.map((v,k)=>Math.abs(v-b[k])/Math.max(1,Math.abs(b[k]))));
const covered=drives.map(()=>[0,0]);let worst=0;
for(const [kind,setup] of cars)for(let mode=0;mode<3;mode++)test(`native engine matches the web engine: ${kind} on ${setup} setup, ${modes[mode]}`,()=>{
  for(let surface=0;surface<surfaces.length;surface++)for(const [n,drive] of drives.entries()){
    const native=execFileSync(binary,[kind,setup,String(mode),String(surface),String(n)],{encoding:'utf8'}).trim().split('\n').map(l=>l.split(' ').map(Number));
    // Rough ground and locked wheels are chaotic: a rounding difference grows until two web runs disagree as well.
    // So more web cars start 1e-12 m to the side. Samples count until a twin is a tenth of the tolerance away, whatever the native car does.
    const expected=replay(kind,setup,mode,surface,drive),twins=TWINS.map(nudge=>replay(kind,setup,mode,surface,drive,nudge));
    assert.equal(native.length,expected.length);
    const split=expected.findIndex((row,i)=>twins.some(twin=>difference(twin[i],row)>TOLERANCE/10)),last=split<0?expected.length:split;
    covered[n][0]+=last;covered[n][1]+=expected.length;
    assert.ok(last>=5,`${surfaces[surface]}, ${drive.name}: only ${last} samples can be compared`);
    for(let i=0;i<last;i++)for(const [k,value] of expected[i].entries()){
      const error=Math.abs(native[i][k]-value)/Math.max(1,Math.abs(value));worst=Math.max(worst,error);
      assert.ok(error<=TOLERANCE,`${surfaces[surface]}, ${drive.name}: ${names[k]} at tick ${expected[i][0]}: native ${native[i][k]}, web ${value}`);
    }
  }
});
test('most of every drive was compared',()=>{
  const share=covered.map(([a,b],n)=>`${drives[n].name} ${a} of ${b}`).join(', ');
  console.log(`samples compared: ${share}; largest relative difference ${worst.toExponential(1)}`);
  assert.ok(covered.every(([a,b])=>a>.8*b),share);
});
