import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {nativeCars,nativeCourses} from '../src/ui/native-menu-catalog.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {VEHICLE_ASSETS} from '../assets/vehicles/catalog.mjs';
test('Setup uses the real scene instead of layered car photos',()=>{
 const web=readFileSync('src/ui/native-menus.js','utf8');
 const html=readFileSync('index.html','utf8');
 const cpp=readFileSync('native-ue/Source/OctaneNative/UI/Menus.cpp','utf8');
 const setup=cpp.slice(cpp.indexOf('void SetupPage'),cpp.indexOf('void GaragePreparation'));
 assert.ok(!web.includes('CarPreviews/')&&!html.includes('nativeHero'));
 assert.ok(!setup.includes('FindHero')&&!setup.includes('FindScene')&&!setup.includes('FindRoadPhoto'));
});
test('Native Track previews decode only track images, not retired layered garage photos',()=>{
 const cache=readFileSync('native-ue/Source/OctaneNative/UI/TrackPreviews.cpp','utf8');
 const header=readFileSync('native-ue/Source/OctaneNative/UI/TrackPreviews.h','utf8');
 const overlay=readFileSync('native-ue/Source/OctaneNative/UI/SOctaneOverlay.h','utf8');
 assert.match(cache,/TEXT\("TrackPreviews"\)/);
 assert.ok(!cache.includes('CarPreviews')&&!header.includes('FindRoadPhoto'));
 assert.ok(overlay.includes('TrackPreviews.Tick()'));
});
test('UI selectors use UE theme and configurable race fields',()=>{
 const native=readFileSync('native-ue/Source/OctaneNative/UI/Painter.h','utf8');
 const css=readFileSync('src/ui/native-menus.css','utf8');
 const html=readFileSync('index.html','utf8');
 for(const color of ['090c10','f4f1ea','ff8000'])assert.ok(native.includes('0x'+color)&&css.includes('#'+color));
 for(const id of ['nativeConfigure','gridCount','lapCount','difficulty','useItems','precipWeather','sdkAssistMode','pumaSetup','nativeGarage','nativeTrack3D'])assert.ok(html.includes('id="'+id+'"'),id);
});

test('cartoon Web UI has the nine selected models and all nine unchanged circuits',()=>{
  for(const key of ['comet','manta','rose','ember','abyss','star','polo2009','mazda6','pelican'])assert.ok(nativeCars[key],key);
  assert.deepEqual(Object.keys(nativeCourses).sort(),Object.keys(COURSES).sort());
  // Main UE catalog remains intact; cartoon Web labels intentionally differ.
  const cpp=readFileSync('native-ue/Source/OctaneNative/Vehicle/MenuCatalog.generated.inl','utf8');
  for(const k of Object.keys(nativeCourses))assert.ok(cpp.includes('TEXT("'+k+'")'),k);
});


import {nativeCircuitFacts} from '../src/ui/native-circuit-facts.mjs';
import {buildTrackData} from '../src/tracks/track-data.js';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
test('Native circuit UI corner/straight/climb figures match the main UE Circuit.bin references',()=>{
 const expected={cape:[19,561,16],blossom:[19,370,22],orbit:[17,564,0],lake:[8,1013,10],forest:[16,208,18],city:[12,386,0],mesa:[19,438,27],alpine:[37,433,159],neon:[13,556,0]};
 for(const [key,course] of Object.entries(COURSES)){
   const cfg=createRaceConfig();configureCourse(cfg,course);const f=nativeCircuitFacts(buildTrackData(course,cfg));
   assert.deepEqual([f.corners,Math.round(f.straight),Math.round(f.climb)],expected[key],key);
 }
});
