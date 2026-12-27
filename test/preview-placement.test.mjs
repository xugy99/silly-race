import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../three.module.js';
import {groundBicycle,wheelBottoms,fitPreviewCamera,corners,blockedSightLines} from '../src/ui/preview-placement.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {buildTrackData} from '../src/tracks/track-data.js';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
const url=(path)=>new URL(path,import.meta.url).href;
const moduleFrom=async(path,replacements)=>{let source=readFileSync(new URL(path,import.meta.url),'utf8');for(const [from,to]of replacements)source=source.replaceAll(from,JSON.stringify(url(to)));return import('data:text/javascript,'+encodeURIComponent(source));};
const {pelicanBike}=await moduleFrom('../src/vehicles/pelican-bike.js',[["'three'",'../three.module.js'],["'./bike-motion.mjs'",'../src/vehicles/bike-motion.mjs']]);
const {buildRoadGeometry}=await moduleFrom('../src/tracks/road-geometry.js',[["'three'",'../three.module.js']]);
globalThis.document={createElement(){return {getContext(){return {fillRect(){},fillText(){}};}};}};
test('actual Pelican wheel vertices contact actual nine-course road ribbons without changing scale or wheel transforms',()=>{
 for(const [key,course] of Object.entries(COURSES)){
  const cfg=createRaceConfig();configureCourse(cfg,course);const track=buildTrackData(course,cfg);
  const bike=pelicanBike({exhaust:[0,0,0]},0xffffff,new T.Texture(),true);
  const road=new T.Mesh(buildRoadGeometry(track,cfg.trackHalfWidth*2,0,4),new T.MeshStandardMaterial({side:T.DoubleSide}));road.updateMatrixWorld(true);
  const originals=bike.spinners.map(w=>w.matrix.clone());
  for(const station of [90,160,260,380]){
   const a=track.trackPose(station,0,bike.group.position);bike.group.rotation.set(a.pitch,a.yaw,a.roll,'YXZ');
   const proof=groundBicycle(bike,road);
   assert.equal(proof.valid,true,key);assert.ok(proof.after.every(g=>Math.abs(g)<.006),key+JSON.stringify(proof));
   assert.deepEqual(bike.group.scale.toArray(),[1,1,1]);bike.spinners.forEach((w,i)=>assert.ok(w.matrix.equals(originals[i])));
  }
  bike.group.position.set(0,0,0);bike.group.rotation.set(0,0,0);
  const bottoms=wheelBottoms(bike);assert.ok(bottoms.every(p=>Math.abs(p.y)<.002));
 }
});
test('camera fits original truck envelope and rejects real foreground geometry',()=>{
 const camera=new T.PerspectiveCamera(34,16/9,.065,9000),scene=new T.Scene(),car={group:new T.Group()};scene.add(car.group);
 const box=new T.Box3(new T.Vector3(-1.5,0,-7),new T.Vector3(1.5,4,7));fitPreviewCamera(camera,box,.25);
 for(const p of corners(box)){p.project(camera);assert.ok(p.x>-.87&&p.x<.87&&p.y>-.55&&p.y<.44);}
 const centre=box.getCenter(new T.Vector3());assert.equal(blockedSightLines(scene,car,camera.position,[centre]),0);
 const pillar=new T.Mesh(new T.BoxGeometry(5,8,5),new T.MeshBasicMaterial());pillar.position.lerpVectors(camera.position,centre,.5);scene.add(pillar);scene.updateMatrixWorld(true);
 assert.equal(blockedSightLines(scene,car,camera.position,[centre]),1);assert.equal(pillar.visible,true);
});
test('Sprite-containing scene ignores non-surfaces and hidden ancestors but detects opaque geometry',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),car={group:new T.Group()};scene.add(car.group);
 const eye=new T.Vector3(0,0,10),targets=[new T.Vector3()];
 const sprite=new T.Sprite(new T.SpriteMaterial());sprite.position.z=5;scene.add(sprite,new T.PointLight());
 // Fail the test if a Sprite ever reaches raycasting, with or without a camera.
 sprite.raycast=()=>assert.fail('Sprite is not an opaque surface');
 const hidden=new T.Group();hidden.visible=false;scene.add(hidden);
 const blocker=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());blocker.position.z=5;hidden.add(blocker);
 const shadow=new T.Mesh(new T.BoxGeometry(3,3,3),new T.ShadowMaterial());shadow.position.z=6;scene.add(shadow);
 const sky=new T.Mesh(new T.SphereGeometry(100),new T.MeshBasicMaterial({side:T.DoubleSide}));sky.name='sky';scene.add(sky);
 const check=()=>{
  scene.updateMatrixWorld(true);const original=T.Mesh.prototype.raycast;
  T.Mesh.prototype.raycast=function(ray,hits){assert.equal(ray.camera,camera);return original.call(this,ray,hits);};
  try{return blockedSightLines(scene,car,eye,targets,camera);}finally{T.Mesh.prototype.raycast=original;}
 };
 assert.equal(check(),0);hidden.visible=true;assert.equal(check(),1);
 blocker.material.visible=false;assert.equal(check(),0);blocker.material.visible=true;
 blocker.layers.set(2);assert.equal(check(),0);camera.layers.enable(2);assert.equal(check(),1);
 blocker.material.transparent=true;blocker.material.opacity=.2;assert.equal(check(),0);
 blocker.material.opacity=1;assert.equal(check(),1);
 blocker.visible=false;assert.equal(check(),0);
});
test('opaque material groups and instances remain blockers with bounded conservative work',async()=>{
 const {createSightQuery}=await import('../src/ui/preview-placement.mjs');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),car={group:new T.Group()};
 const materials=[new T.MeshBasicMaterial({transparent:true,opacity:.1}),new T.MeshBasicMaterial()];
 const geometry=new T.BoxGeometry(2,2,2);geometry.groups.forEach(g=>g.materialIndex=1);
 const batch=new T.InstancedMesh(geometry,materials,1000);
 for(let i=0;i<1000;i++)batch.setMatrixAt(i,new T.Matrix4().makeTranslation(i===999?0:20,0,5));
 scene.add(batch);const eye=new T.Vector3(0,0,10),targets=[new T.Vector3()];
 const exact=createSightQuery(scene,camera);assert.equal(exact.blocked(car,eye,targets),1);
 assert.equal(exact.stats.triangleTests,12);assert.equal(exact.stats.conservative,0);
 const limited=createSightQuery(scene,camera,{maxInstances:10});assert.equal(limited.blocked(car,eye,targets),1);
 assert.equal(limited.stats.instanceTests,10);assert.equal(limited.stats.conservative,1);
 const triangleLimit=createSightQuery(scene,camera,{maxTriangles:1});assert.equal(triangleLimit.blocked(car,eye,targets),1);
 assert.equal(triangleLimit.stats.triangleTests,0);assert.equal(triangleLimit.stats.conservative,1);
 batch.visible=false;assert.equal(limited.blocked(car,eye,targets),0);
});
