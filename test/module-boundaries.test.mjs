import test from 'node:test';
import assert from 'node:assert/strict';
import {editionProfiles,resolveProfile,compatibleRules} from '../src/editions/profiles.mjs';
import {createGameSession} from '../src/app/game-session.js';
import {createGarageAssets} from '../src/render/garage-assets.js';
import {readFileSync} from 'node:fs';

test('edition style can change without changing multiplayer rules',()=>{
  const {cartoon,modern,simulation}=editionProfiles;
  assert.equal(cartoon.rules,modern.rules);
  assert.notEqual(cartoon.presentation,modern.presentation);
  assert.deepEqual(modern.presentation.selectable.length,6);
  assert.ok(cartoon.presentation.music&&!modern.presentation.music&&!simulation.presentation.music);
  assert.equal(resolveProfile('?edition=modern'),modern);
  assert.equal(resolveProfile('?edition=bogus'),cartoon);
  const room={edition:cartoon.rules.id,mode:'fun',time:'day',weather:'clear'};
  assert.ok(compatibleRules(room,modern.rules));
  assert.ok(!compatibleRules(room,simulation.rules));
  assert.ok(!compatibleRules({...room,mode:'simulation'},modern.rules));
});

test('each game session owns independent mutable state',()=>{
  const a=createGameSession({gridSize:6}),b=createGameSession({gridSize:11,cameraMode:'cockpit'});
  a.G.time=4;a.player.pos.x=20;a.ais.push({id:1});a.player.lapTimes.push(5);
  assert.equal(b.G.time,0);assert.equal(b.G.rank,11);assert.equal(b.G.camMode,'cockpit');
  assert.equal(b.player.pos.x,0);assert.deepEqual(b.ais,[]);assert.deepEqual(b.player.lapTimes,[]);
});

test('garage asset manager shares pending loads, clears safely and disposes once',async()=>{
  const removed=[];const assets=createGarageAssets({release:car=>removed.push(car)});
  let resolve;const car={ready:new Promise(r=>{resolve=r;})};
  assert.equal(assets.acquire('polo',()=>car),car);
  assert.equal(assets.acquire('polo',()=>assert.fail('duplicate load')),car);
  const waiting=assets.ready('polo',car);assets.clear();assert.equal(assets.size,0);assert.deepEqual(removed,[]);
  resolve();assert.equal(await waiting,false);await Promise.resolve();assert.deepEqual(removed,[car]);
  const failed={ready:Promise.reject(new Error('missing'))};assets.acquire('missing',()=>failed);
  await assert.rejects(assets.ready('missing',failed),/missing/);assert.equal(assets.size,0);assert.deepEqual(removed,[car,failed]);
});

test('simulation engine does not import the URL-bound edition facade or DOM',()=>{
  const source=readFileSync(new URL('../src/race/simulation.js',import.meta.url),'utf8');
  assert.doesNotMatch(source.replace(/^\s*\/\/.*$/gm,''),/from\s*['"][^'"]*edition\.mjs['"]|\b(?:window|document|location)\./);
});

import {createRaceController} from '../src/app/race-controller.js';
import {onSurface} from '../src/race/vehicle-physics.mjs';
test('race launch is a cancellable sequence, with no half-built race published',async()=>{
  const calls=[];let active=true;
  const loading={get active(){return active;},begin:()=>calls.push('begin'),report:(_p,n)=>calls.push(n),reveal:async()=>calls.push('reveal')};
  const step=name=>async()=>calls.push(name);
  const controller=createRaceController({loading,nextPaint:async()=>{},prepareGarage:step('garage'),preparePlayer:step('player'),
    prepareWorld:async()=>{calls.push('world');active=false;},prepareRivals:step('rivals'),attachPlayer:step('attach'),configureRace:step('configure'),warmRace:async()=>true,complete:step('complete'),beginAudio:()=>calls.push('audio'),showError:assert.fail});
  await controller.start({first:true,courseName:'lake',vehicleName:'car'});
  assert.deepEqual(calls,['audio','begin','garage','player','world']);
});

test('surface behavior is explicit and repeatable across two rules profiles',()=>{
  const road=onSurface('polo2009',true,false,editionProfiles.simulation.rules);
  const arcade=onSurface('polo2009',true,false,editionProfiles.modern.rules);
  assert.notEqual(arcade.mu,road.mu);
  assert.deepEqual(onSurface('polo2009',true,false,editionProfiles.simulation.rules),road);
});

import {readdirSync,statSync} from 'node:fs';
import {dirname,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../src/',import.meta.url));
function modules(dir){return readdirSync(dir).flatMap(name=>{const path=resolve(dir,name);return statSync(path).isDirectory()?modules(path):/\.(m?js)$/.test(name)?[path]:[];});}
test('static dependency graph is acyclic with no lower-layer imports of application controllers',()=>{
 const files=new Set(modules(root)),edges=new Map();
 const relativePath=p=>relative(root,p).replaceAll('\\','/');
 for(const p of files){
   const source=readFileSync(p,'utf8'),deps=[];
   for(const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*)['"](\.[^'"]+)['"]/g)){
     const dep=resolve(dirname(p),m[1]);if(!files.has(dep))continue;deps.push(dep);
     if(!relativePath(p).startsWith('app/')&&relativePath(p)!=='app.js')assert.ok(!relativePath(dep).startsWith('app/')&&relativePath(dep)!=='app.js',`${relativePath(p)} imports the composition root/controller`);
   }
   edges.set(p,deps);
 }
 const visiting=new Set(),done=new Set();
 function walk(p){if(done.has(p))return;assert.ok(!visiting.has(p),`Static import cycle at ${relativePath(p)}`);visiting.add(p);for(const q of edges.get(p))walk(q);visiting.delete(p);done.add(p);}
 for(const p of files)walk(p);
});

test('no new URL-bound edition dependency enters the race domain',()=>{
 const allowed=new Set(['launch-options.mjs']); // legacy entry adapter; new domain functions take a profile explicitly
 for(const p of modules(resolve(root,'race'))){
   const source=readFileSync(p,'utf8');
   if(/from\s*['"][^'"]*edition\.mjs['"]/.test(source))assert.ok(allowed.has(relative(resolve(root,'race'),p)),`Extract an explicit profile from ${relative(root,p)}`);
 }
});
