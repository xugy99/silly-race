import test from 'node:test';
import assert from 'node:assert/strict';
import {readLaunchOptions,STARTUP_DEFAULTS,configuredGridSize} from '../src/race/launch-options.mjs';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';
test('cartoon edition starts clear daytime Fun with eight racers',()=>{
 const o=readLaunchOptions('');
 assert.deepEqual(o,{...STARTUP_DEFAULTS,reel:false,captureDemo:false,returning:false,physicsDebug:false});
 assert.equal(o.car,'comet');assert.equal(o.engine,'arcade');assert.equal(o.mode,'fun');assert.equal(o.weather,'clear');assert.equal(o.time,'day');assert.equal(o.demo,false);assert.equal(o.blur,true);assert.equal(o.items,true);assert.equal(configuredGridSize(o),8);
});
test('explicit flags still control items, sound, render quality and race setup',()=>{
 const o=readLaunchOptions('?lowfx=0&mute=0&items=0&laps=8&difficulty=Hard&grid=5&view=track');
 assert.equal(readLaunchOptions('?blur=0').blur,false);
 assert.equal(readLaunchOptions('?sharp&blur=1').blur,false);
 assert.equal(readLaunchOptions('?lowfx&blur=1').blur,true);
 assert.equal(o.lowfx,false);assert.equal(o.mute,false);assert.equal(o.items,false);assert.equal(o.laps,8);assert.equal(o.difficulty,'Hard');assert.equal(o.grid,5);assert.equal(o.view,'track');
 assert.equal(readLaunchOptions('?mute&lowfx').mute,true);assert.equal(readLaunchOptions('?mute&lowfx').lowfx,true);
 assert.deepEqual(readLaunchOptions('?laps=999&engine=not-real&time=invalid'),readLaunchOptions(''));
});
test('old driving modes, weather, photoreal intro and removed cars cannot be activated via query',()=>{
 for(const mode of ['sport','pro','simulation']){
   const o=readLaunchOptions('?engine=simcade&time=night&weather=snow&mode='+mode+'&car=mclaren&demo=on&blur=1&setup=snow');
   assert.equal(o.mode,'fun');assert.equal(o.engine,'arcade');assert.equal(o.time,'day');assert.equal(o.weather,'clear');assert.equal(o.car,'comet');assert.equal(o.demo,false);assert.equal(o.blur,true);assert.equal(o.setup,'auto');
 }
 for(const car of cartoonVehicleKeys)assert.equal(readLaunchOptions('?car='+car).car,car);
 for(const car of ['puma','skoda','golf','truck','van','f1','rally','pelican','duck'])assert.equal(readLaunchOptions('?car='+car).car,'comet');
});
test('embedded reel tooling accepts only cartoon roster and the fixed day profile',()=>{
 const o=readLaunchOptions('?reel=1',{embedded:true});assert.equal(o.reel,true);assert.equal(o.time,'day');assert.equal(o.car,'comet');
 assert.equal(readLaunchOptions('?reel=1').reel,false);
 assert.equal(readLaunchOptions('?reel=1&car=star',{embedded:true}).car,'star');
});
test('live demo capture is explicit and outdated opening never auto plays',()=>{
 assert.equal(readLaunchOptions('').captureDemo,false);assert.equal(readLaunchOptions('?cinemaCapture=1').captureDemo,true);
 assert.equal(readLaunchOptions('?demo=1').demo,false);
});
test('cartoon races default to eight TOTAL cars; lower grid overrides remain available',()=>{
 for(const [q,n] of [['',8],['?grid=11',8],['?grid=5',5],['?grid=1',1],['?grid=100',8],['?full=0&grid=11',8]])assert.equal(configuredGridSize(readLaunchOptions(q)),n);
});
