import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Quaternion, Vector3 } from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalRoad, buildPhysicalShoulders } from '../src/tracks/physical-road.mjs';
import { createPhysicalRoadRaycast, createHeightfieldRaycast, combineGroundQueries } from '../src/tracks/physical-raycast.mjs';
import { GAME_SURFACES, roadSurface, alpineRoadSurface } from '../src/tracks/physical-surfaces.mjs';
import { pumaPhysicsOverrides, pumaSurfacesForSetup } from '../src/race/simcade-presets.mjs';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createAnalyticPlaneRaycaster } from '../src/simcade/index.js';

const down = {x:0,y:-1,z:0};

test('terrain grid intersects both triangles and respects a higher bridge deck', () => {
  const grid={positions:new Float32Array([-2,0,-2,2,0,-2,-2,1,2,2,1,2]),columns:2,rows:2,spacing:4,minX:-2,minZ:-2};
  const terrain=createHeightfieldRaycast(grid,'grass');
  assert.equal(terrain({x:0,y:8,z:0},down,10).point.y,0.5);
  assert.ok(Math.abs(terrain({x:1,y:8,z:1},down,10).point.y-.75)<1e-8);
  assert.equal(terrain({x:3,y:8,z:0},down,10),null);
  const deck=createPhysicalRoadRaycast({positions:new Float64Array([-2,4,2,2,4,2,-2,4,-2,2,4,-2]),
    indices:new Uint32Array([0,1,3,0,3,2]),segmentCount:1,trianglesPerSegment:2,surfaceId:'asphalt_dry'});
  const query=combineGroundQueries(deck,terrain);
  assert.equal(query({x:0,y:8,z:0},down,10).surfaceId,'asphalt_dry');
  assert.equal(query({x:0,y:3,z:0},down,10).surfaceId,'grass');
});

test('Lakeside curb geometry and separate wheel surfaces use the correct materials', () => {
  const cfg=createRaceConfig();configureCourse(cfg,COURSES.lake);
  const track=buildTrackData(COURSES.lake,cfg);
  const mesh=buildPhysicalRoad(track,{courseKey:'lake',halfWidth:cfg.trackHalfWidth,curbs:true,surfaceId:'asphalt_wet'});
  const road=createPhysicalRoadRaycast(mesh);
  const index=track.kAbs.findIndex((k,i)=>k>.0045&&i>400&&i<650&&track.kAbs[i-1]>.0045&&track.kAbs[i+1]>.0045);
  assert.ok(index>0);
  const at=x=>track.pos[index].clone().addScaledVector(track.right[index],x);
  const cast=x=>{const p=at(x);return road({x:p.x,y:p.y+2,z:p.z},down,3);};
  assert.equal(cast(0).surfaceId,'asphalt_wet');
  const curb=cast(6.8);
  assert.equal(curb.surfaceId,'curb_rumble');
  assert.ok(curb.point.y-track.pos[index].y>.02);

  const terrainQuery=(origin)=>({point:{...origin,y:track.pos[index].y-.22}});
  const shoulders=buildPhysicalShoulders(track,{courseKey:'lake',halfWidth:cfg.trackHalfWidth,terrainQuery});
  const query=combineGroundQueries(road,...shoulders.map(m=>createPhysicalRoadRaycast(m)));
  const off=at(8.5);
  assert.equal(query({x:off.x,y:off.y+2,z:off.z},down,3).surfaceId,'grass');

  const driver=createSimcadeDriver({presetId:'f1_2026',raycast:query,customSurfaces:GAME_SURFACES});
  const spawn=at(5.95);
  const orientation=new Quaternion().setFromEuler(new Euler(0,track.yaw[index],0));
  driver.reset({position:spawn,surfacePoint:spawn,quaternion:orientation});
  const surfaces=driver.getTelemetry().wheels.map(w=>w.surfaceId);
  assert.ok(surfaces.includes('asphalt_wet')&&surfaces.includes('curb_rumble'),surfaces.join(','));
});

test('Alpine snow banks join the road edge, including the bridge shoulders', () => {
  const cfg=createRaceConfig();configureCourse(cfg,COURSES.alpine);
  const track=buildTrackData(COURSES.alpine,cfg);
  const shoulders=buildPhysicalShoulders(track,{courseKey:'alpine',halfWidth:cfg.trackHalfWidth});
  for (const index of [100,1450,1512]) {
    const p=track.pos[index].clone().addScaledVector(track.right[index],cfg.trackHalfWidth);
    const query=createPhysicalRoadRaycast(shoulders[1]);
    const hit=query({x:p.x,y:p.y+2,z:p.z},down,3);
    assert.ok(hit);
    assert.ok(Math.abs(hit.point.y-p.y-.045)<1e-6);
    assert.equal(hit.surfaceId,'snow_loose');
  }
  assert.equal(roadSurface(COURSES.lake,'rain'),'asphalt_wet');
  assert.equal(roadSurface(COURSES.lake,'clear'),'asphalt_dry');
  assert.equal(roadSurface(COURSES.mesa,'clear'),'gravel_loose');
  assert.equal(roadSurface(COURSES.alpine,'clear'),'snow_packed');
});

test('Alpine packed snow dominates the road with local ice and loose snow shoulders',()=>{
  const cfg=createRaceConfig();configureCourse(cfg,COURSES.alpine);
  const track=buildTrackData(COURSES.alpine,cfg);
  const mesh=buildPhysicalRoad(track,{courseKey:'alpine',halfWidth:cfg.trackHalfWidth});
  const road=createPhysicalRoadRaycast(mesh);
  const area={snow_packed:0,snow_loose:0,ice:0};
  for(let i=0;i<track.N;i++){
    for(let col=0;col<mesh.offsets.length-1;col++){
      const width=mesh.offsets[col+1]-mesh.offsets[col];
      const lateral=(mesh.offsets[col+1]+mesh.offsets[col])/2;
      const id=mesh.triangleSurfaceIds[i*mesh.trianglesPerSegment+col*2];
      assert.equal(id,alpineRoadSurface(i,lateral,cfg.trackHalfWidth));
      area[id]+=width*track.ds;
      const p=track.pos[i].clone().lerp(track.pos[(i+1)%track.N],.5)
        .addScaledVector(track.right[i],lateral);
      const contact=road({x:p.x,y:p.y+3,z:p.z},down,6);
      assert.equal(contact.surfaceId,id);
    }
  }
  const total=Object.values(area).reduce((a,b)=>a+b,0);
  assert.ok(area.snow_packed/total>.72 && area.ice/total<.002 && area.ice>0 && area.snow_loose>0);
  for(let i=0;i<track.N;i++)assert.equal(alpineRoadSurface(i,0,cfg.trackHalfWidth),'snow_packed');
  assert.ok(GAME_SURFACES.snow_packed.frictionMu>GAME_SURFACES.snow_loose.frictionMu);
  assert.ok(GAME_SURFACES.snow_loose.frictionMu>GAME_SURFACES.ice.frictionMu);
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',setupVariant:'snow',
    raycast:road,customSurfaces:pumaSurfacesForSetup('snow',GAME_SURFACES),
    tuningOverrides:pumaPhysicsOverrides(createVehicleCatalog().puma,'snow')});
  const index=1023,position=track.pos[index];
  driver.reset({position,surfacePoint:position,quaternion:new Quaternion().setFromEuler(new Euler(0,track.yaw[index],0))});
  const surfaces=driver.getTelemetry().wheels.map(w=>w.surfaceId);
  assert.equal(surfaces.filter(id=>id==='ice').length,0);
  assert.equal(surfaces.filter(id=>id==='snow_packed').length,4);
  const edge=position.clone().addScaledVector(track.right[index],-(cfg.trackHalfWidth-3.25));
  driver.reset({position:edge,surfacePoint:edge,quaternion:new Quaternion().setFromEuler(new Euler(0,track.yaw[index],0))});
  const edgeSurfaces=driver.getTelemetry().wheels.map(w=>w.surfaceId);
  assert.ok(edgeSurfaces.includes('ice')&&edgeSurfaces.includes('snow_packed'));
});

test('Puma can return from grass through the physical shoulder onto asphalt',()=>{
  const cfg=createRaceConfig();configureCourse(cfg,COURSES.lake);
  const track=buildTrackData(COURSES.lake,cfg),index=30;
  const center=track.pos[index], right=track.right[index];
  const road=createPhysicalRoadRaycast(buildPhysicalRoad(track,{courseKey:'lake',halfWidth:cfg.trackHalfWidth,curbs:true}));
  const terrain=createAnalyticPlaneRaycaster({groundY:center.y-.22,surfaceResolver:'grass'});
  const shoulders=buildPhysicalShoulders(track,{courseKey:'lake',halfWidth:cfg.trackHalfWidth,terrainQuery:terrain});
  const query=combineGroundQueries(road,...shoulders.map(mesh=>createPhysicalRoadRaycast(mesh)),terrain);
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',setupVariant:'tarmac',raycast:query,customSurfaces:GAME_SURFACES});
  const position=center.clone().addScaledVector(right,10.5);
  position.y=center.y-.22;
  const forward=right.clone().negate(),yaw=Math.atan2(-forward.x,-forward.z);
  driver.reset({position,surfacePoint:position,quaternion:new Quaternion().setFromEuler(new Euler(0,yaw,0)),
    linearVelocity:{x:forward.x*4,y:0,z:forward.z*4}});
  assert.ok(driver.getTelemetry().wheels.every(w=>w.surfaceId==='grass'&&w.isGrounded));
  driver.setInput({throttle:.1});
  let mixed=false;
  for(let i=0;i<240;i++){
    driver.step(1/120);
    const telemetry=driver.getTelemetry();
    const ids=telemetry.wheels.map(w=>w.surfaceId);
    assert.equal(telemetry.chassis.groundedWheelCount,4);
    mixed ||= ids.includes('grass')&&ids.includes('asphalt_dry');
  }
  assert.ok(mixed);
  assert.ok(driver.getTelemetry().wheels.every(w=>w.surfaceId==='asphalt_dry'&&w.isGrounded));
});
