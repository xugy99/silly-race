import { open } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES, paceNotes } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { createVehicleCatalog, applyCourseSurface, DIMENSIONS, BASE_VEHICLE_ORDER } from '../src/vehicles/catalog.js';
import { DATA, onSurface, limits } from '../src/race/vehicle-physics.mjs';

test('track data and its queries belong to each selected course', () => {
  const config = createRaceConfig();
  const tracks = Object.entries(COURSES).map(([key, course]) => {
    configureCourse(config, course);
    assert.equal(config.wallLimit, course.width - .8);
    const track = buildTrackData(course, config);
    assert.equal(track.pos.length, config.samples);
    assert.deepEqual(track.notes, paceNotes(track));
    assert.ok(track.vSafe.every(speed => speed > 0 && Number.isFinite(speed)));
    return [key, track];
  });
  // Build every track first, then query each one. A later selection must
  // not change the route or query functions of an existing track.
  for (const [key, track] of tracks) {
    const idx = 150;
    const pose = new Vector3();
    assert.equal(track.sToIdx(track.ds * (idx + .25)), idx, key);
    assert.equal(track.sToIdx(-track.ds / 2), track.N - 1, key);
    assert.equal(track.locateIdx(track.pos[idx], idx), idx, key);
    const angles = track.trackPose(track.ds * (idx + .5), 0, pose);
    assert.ok(pose.distanceTo(track.pos[idx].clone().lerp(track.pos[idx + 1], .5)) < 1e-7, key);
    assert.ok(Number.isFinite(angles.yaw), key);
    assert.equal(track.farFromTrack(pose.x, pose.z, 10), false, key);
  }
});

test('vehicle catalog keeps all models and restores asphalt tuning after snow', () => {
  const vehicles = createVehicleCatalog();
  const kinds = Object.keys(DATA);
  assert.deepEqual(new Set(Object.keys(vehicles)), new Set(kinds));
  assert.deepEqual(BASE_VEHICLE_ORDER,['comet','manta','rose','ember','abyss','star','polo2009','mazda6','pelican']);
  assert.equal(vehicles.f1.label, 'F1 Prototype');
  assert.equal(vehicles.puma.label, 'Ford Puma Rally1');
  assert.ok(Math.abs(vehicles.puma.wheelRZ-vehicles.puma.wheelFZ-DATA.puma.base)<1e-6);
  assert.equal(vehicles.mclaren.label, 'McLaren F1 Concept');
  assert.notEqual(vehicles.f1.tint, vehicles.mclaren.tint);

  for (const course of [COURSES.alpine, COURSES.mesa, COURSES.lake]) {
    applyCourseSurface(vehicles, kinds, course);
    for (const kind of kinds) {
      const expected = onSurface(kind, !!course.gravel, course.snow);
      const vehicle = vehicles[kind];
      for (const [key, value] of Object.entries(expected)) {
        assert.deepEqual(vehicle[key], value, kind + ' ' + key);
      }
      assert.equal(vehicle.grip, limits(expected, 40).lateral);
      assert.ok(vehicle.cock && vehicle.exhaust);
    }
  }
  assert.equal(vehicles.mclaren.mu, DATA.mclaren.mu);
  assert.equal(createVehicleCatalog().mclaren.mu, DATA.mclaren.mu);
});

test('each car has a measured body and axles in the same metre scale',()=>{
  const vehicles=createVehicleCatalog();
  assert.deepEqual(Object.keys(DIMENSIONS).sort(),Object.keys(vehicles).sort());
  for(const [kind,v] of Object.entries(vehicles)){
    for(const value of [v.length,v.width,v.height,...v.shellScale])
      assert.ok(Number.isFinite(value) && value>0,kind);
    const base=v.wheelRZ-v.wheelFZ;
    // The Duck keeps its kart proportions with F1 steering.
    assert.ok(Math.abs(base-(kind==='duck'?1.15:v.base))<.002,kind);
    assert.ok(base<v.length && v.wheelX*2<v.width,kind);
  }
  const truck=vehicles.truck;
  assert.ok(Math.abs(truck.tagAxleZ-truck.wheelRZ-1.37)<1e-6);
});

test('garage files retain the credits and reduce both bytes and triangles',async()=>{
  async function model(file){
    const input=await open(new URL('../assets/vehicle-previews/'+file+'.glb',import.meta.url));
    try{
      const header=Buffer.alloc(20);
      await input.read(header);
      assert.equal(header.toString('ascii',0,4),'glTF');
      const size=(await input.stat()).size;
      assert.equal(header.readUInt32LE(8),size);
      const chunk=Buffer.alloc(header.readUInt32LE(12));
      await input.read(chunk);
      const {asset,meshes,accessors}=JSON.parse(chunk.toString());
      const triangles=meshes.flatMap(m=>m.primitives)
        .reduce((sum,p)=>sum+accessors[p.indices].count/3,0);
      return {credit:asset.extras,triangles,size};
    }finally{
      await input.close();
    }
  }
  for(const name of ['ford-puma-rally1','mclaren-mcl39']){
    const full=await model(name),preview=await model(name+'-garage');
    assert.ok(full.credit.author && full.credit.source && full.credit.license.includes('CC-BY-4.0'));
    assert.deepEqual(preview.credit,full.credit);
    assert.ok(preview.size<full.size/4 && preview.triangles<full.triangles/2,name);
  }
});
