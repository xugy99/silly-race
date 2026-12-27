import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {VEHICLE_ASSETS,vehicleAsset,vehicleModelURL,sharedModelKeys,detailedModelKeys,publishedVehicleFiles} from '../assets/vehicles/catalog.mjs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';

test('all player vehicle identifiers are registered in the one source catalog',()=>{
  assert.deepEqual(Object.keys(VEHICLE_ASSETS).sort(),Object.keys(createVehicleCatalog()).sort());
  assert.equal(sharedModelKeys.length,8);assert.equal(detailedModelKeys.length,5);
  assert.throws(()=>vehicleAsset('not-a-vehicle'));
});
test('every approved published model and credit exists once; no oversized binary',()=>{
  const files=publishedVehicleFiles();assert.equal(new Set(files).size,files.length);
  for(const f of files){const path=new URL('../assets/vehicle-previews/'+f,import.meta.url);assert.ok(existsSync(path),f);assert.ok(statSync(path).size<100_000_000,f);}
  for(const id of sharedModelKeys){const entry=vehicleAsset(id);assert.ok(entry.loader&&entry.fit);assert.ok(files.includes(entry.model));assert.ok(vehicleModelURL(id).endsWith('/'+entry.model));}
  for(const id of detailedModelKeys)assert.throws(()=>vehicleModelURL(id));
});

test('reviewed pig GLBs carry both actual rigs and embedded face textures',async()=>{
  const {readFileSync,openSync,readSync,closeSync}=await import('node:fs');
  for(const [id,version] of [['comet',32],['manta',34]]){
    const file=new URL('../'+vehicleModelURL(id).replace(/^\.\//,''),import.meta.url);
    // Resolve directly against this test file rather than the game URL root.
    const fd=openSync(file,'r');const header=Buffer.alloc(20);
    try{
      readSync(fd,header,0,20,0);assert.equal(header.toString('ascii',0,4),'glTF');
      const json=Buffer.alloc(header.readUInt32LE(12));readSync(fd,json,0,json.length,20);const d=JSON.parse(json.toString());
      const meta=d.scenes[d.scene].extras;assert.equal(meta.artVersion,version);
      assert.deepEqual(new Set(d.meshes.map(m=>m.name)),new Set(['Body','Cockpit','SteeringWheel','WheelFL','WheelFR','WheelRL','WheelRR']));
      assert.equal(meta.pigRig.wheels.length,4);assert.ok(meta.pigRig.hidden_in_cockpit.some(n=>n.endsWith('PigSkinRevised')));
      assert.ok(d.materials.find(m=>m.name==='PigSkinRevised').pbrMetallicRoughness.baseColorTexture);
      assert.ok(d.images.every(i=>Number.isInteger(i.bufferView)));
      {
        const canopyPrefix=id==='manta'?'LeopardCanopy':'V28CometCanopyGlass';
        const material=d.materials.findIndex(m=>m.name.startsWith(canopyPrefix)&&m.alphaMode==='BLEND');
        assert.ok(material>=0,'full transparent canopy material');
        assert.ok(d.meshes.find(m=>m.name==='Body').primitives.some(p=>p.material===material));
        assert.ok(!meta.pigRig.hidden_in_cockpit.some(n=>n.includes(canopyPrefix)));
        assert.ok(Math.abs(d.materials[material].pbrMetallicRoughness.baseColorFactor[3]-.26)<1e-6);
      }
    }finally{closeSync(fd);}
  }
});
