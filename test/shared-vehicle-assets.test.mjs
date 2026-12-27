import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {VEHICLE_ASSETS,vehicleAsset,vehicleModelURL,sharedModelKeys,detailedModelKeys,publishedVehicleFiles} from '../assets/vehicles/catalog.mjs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';

test('all player vehicle identifiers are registered in the one source catalog',()=>{
  assert.deepEqual(Object.keys(VEHICLE_ASSETS).sort(),Object.keys(createVehicleCatalog()).sort());
  assert.equal(sharedModelKeys.length,6);assert.equal(detailedModelKeys.length,7);
  assert.throws(()=>vehicleAsset('not-a-vehicle'));
});
test('every approved published model and credit exists once; no oversized binary',()=>{
  const files=publishedVehicleFiles();assert.equal(new Set(files).size,files.length);
  for(const f of files){const path=new URL('../assets/vehicle-previews/'+f,import.meta.url);assert.ok(existsSync(path),f);assert.ok(statSync(path).size<100_000_000,f);}
  for(const id of sharedModelKeys){const entry=vehicleAsset(id);assert.ok(entry.loader&&entry.fit);assert.ok(files.includes(entry.model));assert.ok(vehicleModelURL(id).endsWith('/'+entry.model));}
  for(const id of detailedModelKeys)assert.throws(()=>vehicleModelURL(id));
});
