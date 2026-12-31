import test from 'node:test';
import assert from 'node:assert/strict';
import {trimGarageCache} from '../src/render/garage-cache.mjs';
import {VEHICLE_ASSETS} from '../assets/vehicles/catalog.mjs';
test('revisiting all cars across nine courses reuses the selected Polo with three settled slots',()=>{
 const cache=new Map(),loads=new Map();let polo;
 for(let course=0;course<9;course++)for(const key of Object.keys(VEHICLE_ASSETS)){
  let car=cache.get(key);
  if(!car){car={kind:key};loads.set(key,(loads.get(key)||0)+1);}
  cache.delete(key);cache.set(key,car);
  trimGarageCache(cache,car,()=>false,old=>{old.disposed=true;});
  assert.ok(cache.size<=3);assert.equal(car.disposed,undefined);
  if(key==='polo2009'){if(polo)assert.equal(car,polo);polo=car;}
 }
 assert.equal(loads.get('polo2009'),1);assert.equal(polo.disposed,undefined);
});
test('never frees the displayed old car or an in-flight selection',()=>{
 const old={},pending={ready:Promise.resolve()},current={},polo={};
 const cache=new Map([['old',old],['pending',pending],['polo2009',polo],['current',current]]),freed=[];
 trimGarageCache(cache,current,car=>car===old,car=>freed.push(car));
 assert.deepEqual(freed,[]);
 pending.ready=null;
 trimGarageCache(cache,current,car=>car===old,car=>freed.push(car));
 assert.deepEqual(freed,[pending]);assert.equal(cache.size,3);
});
