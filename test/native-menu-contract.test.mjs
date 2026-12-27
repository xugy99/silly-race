import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {setupArt} from '../src/ui/native-menus.js';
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
