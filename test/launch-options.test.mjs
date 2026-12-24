import test from 'node:test';
import assert from 'node:assert/strict';
import {readLaunchOptions,STARTUP_DEFAULTS,configuredGridSize} from '../src/race/launch-options.mjs';
import {selectPhysicsEngine} from '../src/race/engine-selection.mjs';

test('blank URLs launch the approved sunny full-quality Sport profile',()=>{
  const o=readLaunchOptions('');
  assert.deepEqual(o,{...STARTUP_DEFAULTS,reel:false,captureDemo:false,returning:false,physicsDebug:false});
  assert.equal(o.engine,'simcade');
  assert.equal(o.time,'day');
  assert.equal(o.weather,'clear');
  assert.equal(o.blur,true);
  assert.equal(o.mute,false);
  assert.equal(o.lowfx,false);
  assert.equal(o.demo,true);
  assert.equal(o.full,true);assert.equal(o.grid,8);assert.equal(configuredGridSize(o),8);
  assert.equal(selectPhysicsEngine(o.engine,o.car,o.track,o.mode),'simcade');
});

test('URL flags are explicit and do not accidentally turn on when set to zero',()=>{
  const o=readLaunchOptions('?lowfx=0&mute=0&sharp=0&demo=0&full=0&items=0');
  assert.equal(o.lowfx,false);assert.equal(o.mute,false);assert.equal(o.blur,true);
  assert.equal(o.demo,false);assert.equal(o.full,false);assert.equal(o.items,false);
  assert.equal(readLaunchOptions('?mute&lowfx&sharp').blur,false);
  assert.equal(readLaunchOptions('?lowfx=1').blur,true);
  assert.equal(readLaunchOptions('?lowfx=1&blur=0').blur,false);
  assert.equal(readLaunchOptions('?blur=1&sharp=1').blur,false);
});

test('valid overrides affect only named parameters and invalid overrides fall back',()=>{
  const o=readLaunchOptions('?engine=arcade&time=night&weather=rain&laps=8&difficulty=Hard&car=puma&track=alpine&mode=pro&setup=snow&view=track&full=1&demo=on&mute=1&lowfx=1&blur=off');
  assert.deepEqual(o,{...STARTUP_DEFAULTS,engine:'arcade',time:'night',weather:'rain',laps:8,difficulty:'Hard',car:'puma',track:'alpine',mode:'pro',setup:'snow',view:'track',full:true,demo:true,mute:true,lowfx:true,blur:false,reel:false,captureDemo:false,returning:false,physicsDebug:false});
  assert.deepEqual(readLaunchOptions('?engine=foo&time=invalid&laps=999&blur=what&mute=florp'),readLaunchOptions(''));
  assert.equal(selectPhysicsEngine('simcade','mclaren','cape'),'arcade');
  assert.equal(selectPhysicsEngine('simcade','puma','lake','fun'),'arcade');
});

test('embedded reels keep their legacy F1 and course time unless a car is supplied',()=>{
  const o=readLaunchOptions('?reel=1',{embedded:true});
  assert.equal(o.reel,true);assert.equal(o.time,null);assert.equal(o.engine,'arcade');assert.equal(o.car,'f1');
  assert.equal(readLaunchOptions('?reel=1').reel,false);
  assert.equal(readLaunchOptions('?reel=1&car=puma',{embedded:true}).car,'puma');
});

test('legacy rally URL selects the new Škoda without changing other settings',()=>{assert.equal(readLaunchOptions('?car=rally&track=alpine').car,'skoda');});

test('live demo capture is explicit and normal players get buffered movie playback',()=>{
  assert.equal(readLaunchOptions('').captureDemo,false);
  assert.equal(readLaunchOptions('?cinemaCapture=1').captureDemo,true);
});

test('normal races default to eight TOTAL cars; explicit overrides and practice/cinema are preserved',()=>{
  assert.equal(configuredGridSize(readLaunchOptions('')),8);
  assert.equal(configuredGridSize(readLaunchOptions('?full=1')),8);
  assert.equal(configuredGridSize(readLaunchOptions('?grid=11')),11);
  assert.equal(configuredGridSize(readLaunchOptions('?grid=5')),5);
  assert.equal(configuredGridSize(readLaunchOptions('?grid=1')),8);
  assert.equal(configuredGridSize(readLaunchOptions('?grid=100')),8);
  assert.equal(configuredGridSize(readLaunchOptions('?full=0&grid=11')),1);
  assert.equal(configuredGridSize(readLaunchOptions('?reel=1&grid=5',{embedded:true})),11);
});
