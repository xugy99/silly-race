import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {setupArt} from '../src/ui/native-menus.js';
import {nativeCars,nativeCourses} from '../src/ui/native-menu-catalog.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {VEHICLE_ASSETS} from '../assets/vehicles/catalog.mjs';
test('Native browser menu uses the same tracked photos for every car and circuit',()=>{
 for(const car of Object.keys(VEHICLE_ASSETS))for(const [course,t] of Object.entries(COURSES)){
   const art=setupArt(car,course,!!t.night);
   assert.ok(existsSync(art.background),art.background);
   assert.ok(existsSync(art.event),art.event);
   if(art.hero)assert.ok(existsSync(art.hero),art.hero);
   if(art.placeholder)assert.ok(['van','truck'].includes(car),car);
 }
});
test('UI selectors use UE theme and configurable race fields',()=>{
 const native=readFileSync('native-ue/Source/OctaneNative/UI/Painter.h','utf8');
 const css=readFileSync('src/ui/native-menus.css','utf8');
 const html=readFileSync('index.html','utf8');
 for(const color of ['090c10','f4f1ea','ff8000'])assert.ok(native.includes('0x'+color)&&css.includes('#'+color));
 for(const id of ['nativeConfigure','gridCount','lapCount','difficulty','useItems','precipWeather','sdkAssistMode','pumaSetup','nativeGarage','nativeTrack3D'])assert.ok(html.includes('id="'+id+'"'),id);
});

test('Native names, classes and course stories match main UE catalog',()=>{const cpp=readFileSync('native-ue/Source/OctaneNative/Vehicle/OctaneCatalog.cpp','utf8');for(const [k,c] of Object.entries(nativeCars))assert.ok(cpp.includes(['key','maker','name','class','drive','story'].map(x=>'TEXT(\"'+(x==='key'?k:c[x])+'\")').join(',')),k);for(const [k,c] of Object.entries(nativeCourses))assert.ok(cpp.includes(['key','name','place','surface','story'].map(x=>'TEXT(\"'+(x==='key'?k:c[x])+'\")').join(',')),k);});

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
