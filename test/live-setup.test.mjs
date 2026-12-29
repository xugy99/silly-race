import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../three.module.js';
import {COURSES} from '../src/tracks/courses.mjs';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';
import {buildTrackData} from '../src/tracks/track-data.js';
import {createRaceConfig,configureCourse} from '../src/race/config.js';

// Exercise the production lifecycle with real Three scene graphs and real
// course coordinates. GPU, DOM and file loading are mocked; this is not a
// screenshot or a rendering acceptance test.
const stub=code=>'data:text/javascript,'+encodeURIComponent(code);
let source=readFileSync(new URL('../src/ui/live-setup.js',import.meta.url),'utf8');
source=source.replace("'../edition.mjs'",JSON.stringify(new URL('../src/edition.mjs',import.meta.url).href));
source=source.replace("'./preview-placement.mjs'",JSON.stringify(new URL('../src/ui/preview-placement.mjs',import.meta.url).href));
source=source.replace("'three'",JSON.stringify(new URL('../three.module.js',import.meta.url).href))
 .replace("'./garage.js'",JSON.stringify(stub('export async function loadCourse(m,build){build()}')));
const {createLighting}=await import(stub('export async function createLighting(o){return globalThis.liveSetupHarness.light(o)}'));
const {createCourseWorld}=await import(stub('export function createCourseWorld(o){return globalThis.liveSetupHarness.world(o)}'));
const {makeLiveSetup}=await import(stub(source));
function fixture(stage,postcards,rivals){
 globalThis.matchMedia=()=>({matches:true});
 let disposed=0,rendered=0,frames=0;
 globalThis.liveSetupHarness={
  async light({scene}){const geometry=new T.BoxGeometry();geometry.addEventListener('dispose',()=>disposed++);scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial()));const sprite=new T.Sprite(new T.SpriteMaterial());scene.add(sprite);return {};},
  world(){return {frame(subject){assert.equal(subject.motion.roll,0);assert.ok(Number.isFinite(subject.pos.y));frames++;}};}
 };
 const renderer={compileAsync:async()=>{},render(scene,camera){assert.ok(scene.isScene&&camera.isCamera);rendered++;},info:{memory:{},render:{calls:1}}};
 const status={hidden:false,textContent:''};
 const preview=makeLiveSetup(renderer,status,stage,{postcards,rivals,createLighting,createCourseWorld});
 return {preview,status,renderer,get disposed(){return disposed;},get frames(){return frames;},get rendered(){return rendered;}};
}
function options(courseKey){const CFG=createRaceConfig();configureCourse(CFG,COURSES[courseKey]);return {courseKey,CFG,track:buildTrackData(COURSES[courseKey],CFG),conditions:{time:'day',weather:'clear'},LOWFX:true};}
function car(kind){return {kind,group:new T.Group(),v:{length:4,height:1.3}};}
test('all nine selectable cartoon vehicle IDs and nine routes pass through the live scene lifecycle',async()=>{
 const f=fixture();
 for(const course of Object.keys(COURSES)){
  f.preview.request(options(course));await f.preview.ready();
  for(const kind of cartoonVehicleKeys){
   const vehicle=car(kind);f.preview.show(vehicle);f.preview.render(.016,'setup');
   assert.equal(f.preview.state.course,course);assert.equal(f.preview.state.car,kind);
   assert.ok(vehicle.group.parent?.isScene);assert.equal(f.status.hidden,true);
  }
 }
 assert.equal(f.rendered,81);assert.equal(f.frames,81);
 await f.preview.dispose();assert.equal(f.disposed,9);
});
test('rapid changes keep the old scene and discard obsolete prepared worlds',async()=>{
 const f=fixture();f.preview.show(car('mclaren'));f.preview.request(options('lake'));await f.preview.ready();f.preview.render(.016,'setup');
 let resume;globalThis.liveSetupHarness.light=()=>new Promise(resolve=>{resume=resolve;});
 f.preview.request(options('alpine'));
 assert.equal(f.preview.state.course,'lake');assert.equal(f.status.hidden,false);
 f.preview.request(options('city'));
 globalThis.liveSetupHarness.light=async()=>({});resume({});await f.preview.ready();
 assert.equal(f.preview.state.course,'city');assert.equal(f.disposed,0);f.preview.render(.016,'setup');assert.equal(f.disposed,1);
 await f.preview.dispose();
});
test('closing during preparation waits before releasing the renderer and never publishes the new world',async()=>{
 const f=fixture();let resume;globalThis.liveSetupHarness.light=()=>new Promise(resolve=>{resume=resolve;});
 f.preview.request(options('lake'));const closed=f.preview.dispose();resume({});await closed;
 assert.equal(f.preview.state.course,undefined);assert.equal(f.rendered,0);
});

test('preview failure preserves the last ready world and does not abort boot or retry each frame',async()=>{
 const f=fixture();f.preview.show(car('mclaren'));f.preview.request(options('lake'));await f.preview.ready();f.preview.render(.016,'setup');
 globalThis.liveSetupHarness.world=()=>({frame(){throw new Error('injected frame failure');}});
 f.preview.request(options('city'));await f.preview.ready();
 const original=console.error;let errors=0;console.error=()=>errors++;
 try {
  assert.doesNotThrow(()=>f.preview.render(.016,'setup'));
  assert.equal(f.preview.state.course,'lake');assert.equal(f.rendered,1);assert.equal(f.status.hidden,false);
  f.preview.render(.016,'setup');assert.equal(errors,1);assert.equal(f.rendered,1);
 }finally{console.error=original;await f.preview.dispose();}
 assert.equal(f.disposed,2);
});

test('drag frames reuse the checked view and perform one new search on release',async()=>{
 const handlers={};const stage={addEventListener(name,fn){handlers[name]=fn;},closest(){return {dataset:{page:'setup'}};},setPointerCapture(){}};
 const f=fixture(stage);f.preview.show(car('mclaren'));f.preview.request(options('lake'));await f.preview.ready();f.preview.render(.016,'setup');
 const rays=f.preview.state.placement.sight.rays;
 handlers.pointerdown({isPrimary:true,clientX:0,pointerId:1,stopPropagation(){}});
 for(let i=1;i<=12;i++){handlers.pointermove({clientX:i*10});f.preview.render(.016,'setup');}
 assert.equal(f.preview.state.placement.sight.rays,rays);
 handlers.lostpointercapture();f.preview.render(.016,'setup');
 assert.ok(f.preview.state.placement.sight.rays>rays);
 const after=f.preview.state.placement.sight.rays;f.preview.render(.016,'setup');assert.equal(f.preview.state.placement.sight.rays,after);
 await f.preview.dispose();
});
test('selection changed during compile never publishes the stale world',async()=>{
 const f=fixture();f.preview.show(car('mclaren'));f.preview.request(options('lake'));await f.preview.ready();f.preview.render(.016,'setup');
 let resume;f.renderer.compileAsync=()=>new Promise(resolve=>{resume=resolve;});
 f.preview.request(options('city'));await new Promise(resolve=>setImmediate(resolve));
 f.preview.request(options('alpine'));f.renderer.compileAsync=async()=>{};resume();await f.preview.ready();
 assert.equal(f.preview.state.course,'alpine');assert.equal(f.disposed,1);
 f.preview.render(.016,'setup');assert.equal(f.disposed,2);await f.preview.dispose();assert.equal(f.disposed,3);
});

test('circuit art draws once per world and restores the hero before drawing the menu',async()=>{
 const vehicle=car('comet'),draws=[];
 const canvas={dataset:{},width:420,height:236,hidden:true,
  getContext:()=>({drawImage(){draws.push(vehicle.group.visible);}})};
 const f=fixture(undefined,[canvas]);
 f.preview.show(vehicle);
 for(const course of ['lake','cape']){
  f.preview.request(options(course));await f.preview.ready();
  for(const page of ['setup','garage','event'])f.preview.render(.016,page);
  assert.equal(canvas.dataset.course,course);
  assert.equal(canvas.hidden,false);
  assert.equal(vehicle.group.visible,true);
 }
 assert.deepEqual(draws,[false,false]);
 assert.equal(f.rendered,8);
 await f.preview.dispose();
});

test('returning from title reuses the checked main camera and detaches the menu rival',async()=>{
 const rival=car('manta'),released=[];
 const f=fixture(undefined,[],{load:async()=>rival,release:model=>released.push(model)});
 f.preview.show(car('comet'));f.preview.request(options('lake'));await f.preview.ready();
 f.preview.render(.016,'main');await Promise.resolve();
 f.preview.render(.016,'title');
 const rays=f.preview.state.placement.sight.rays;
 f.preview.render(.016,'main');
 assert.equal(f.preview.state.placement.sight.rays,rays);
 assert.equal(rival.group.parent,null);
 await f.preview.dispose();
 assert.deepEqual(released,[rival]);
});
