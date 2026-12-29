import test from 'node:test';
import assert from 'node:assert/strict';
import {openSync,readSync,closeSync,statSync} from 'node:fs';
import {cartoonVehicleKeys,cartoonVehicleFiles,vehicleModelURL} from '../assets/vehicles/catalog.mjs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
const root=new URL('../assets/vehicle-previews/',import.meta.url);
function meta(name){
 const path=new URL(name,root),fd=openSync(path,'r'),header=Buffer.alloc(20);
 try{
   readSync(fd,header,0,20,0);assert.equal(header.toString('ascii',0,4),'glTF');
   const b=Buffer.alloc(header.readUInt32LE(12));readSync(fd,b,0,b.length,20);
   const d=JSON.parse(b.toString());
   return {d,triangles:d.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+(p.indices!==undefined?d.accessors[p.indices].count:d.accessors[p.attributes.POSITION].count)/3,0),size:statSync(path).size};
 }finally{closeSync(fd);}
}
test('cartoon Web build contains exactly nine approved roster models and six compact rival assets',()=>{
 assert.deepEqual(cartoonVehicleKeys,['comet','manta','rose','ember','abyss','star','polo2009','mazda6','pelican']);
 const files=cartoonVehicleFiles();assert.equal(new Set(files).size,files.length);
 for(const file of files)assert.ok(statSync(new URL(file,root)).size>0,file);
 assert.ok(!files.some(f=>/mclaren|puma|skoda|polo\.glb|f1|golf|van|truck/.test(f)));
 const cars=createVehicleCatalog();
 assert.equal(cars.star.wheelMidZ,-.63);
});
test('six pig LODs preserve rig metadata, node names, canopy and under-75K triangle budget',()=>{
 for(const id of cartoonVehicleKeys.slice(0,6)){
   const full=vehicleModelURL(id).split('/').at(-1),source=meta(full),low=meta(full.replace('.glb','-lod.glb'));
   const sourceRig=source.d.scenes[source.d.scene].extras.pigRig;
   const lowRig=low.d.scenes[low.d.scene].extras.pigRig;
   // JSON serialization normalizes signed zero without changing rig coordinates.
   assert.deepEqual(JSON.parse(JSON.stringify(lowRig)),JSON.parse(JSON.stringify(sourceRig)),id);
   assert.equal(lowRig.wheels.length,id==='star'?6:4);
   assert.deepEqual(low.d.nodes.map(n=>n.name),source.d.nodes.map(n=>n.name),id);
   assert.deepEqual(low.d.materials.map(m=>[m.name,m.alphaMode]),source.d.materials.map(m=>[m.name,m.alphaMode]),id);
   assert.ok(low.d.materials.some(m=>m.alphaMode==='BLEND'),id);
   assert.ok(low.triangles<=75000 && low.triangles<source.triangles*.3,id);
   assert.ok(low.size<4*1024*1024,id);
 }
});
