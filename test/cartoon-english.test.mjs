import test from 'node:test';
import assert from 'node:assert/strict';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';
import {cartoonRacerNames} from '../src/vehicles/cartoon-names.mjs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
import {nativeCars,nativeCourses} from '../src/ui/native-menu-catalog.mjs';
import {COURSES} from '../src/tracks/courses.mjs';

test('Web hero names are unique English labels shared by garage, HUD and multiplayer',()=>{
  const catalog=createVehicleCatalog();
  assert.deepEqual(Object.keys(cartoonRacerNames),cartoonVehicleKeys.slice(0,6));
  assert.equal(new Set(Object.values(cartoonRacerNames)).size,6);
  for(const [key,name] of Object.entries(cartoonRacerNames)){
    assert.match(name,/^[A-Za-z]+(?: [A-Za-z]+)*$/);
    assert.equal(catalog[key].label,name,key);
    assert.equal(catalog[key].displayName,name,key);
    assert.equal(nativeCars[key].name,name,key);
  }
  for(const key of cartoonVehicleKeys){
    for(const label of [catalog[key].label,nativeCars[key].maker,nativeCars[key].name,nativeCars[key].story]){
      assert.doesNotMatch(label,/\p{Script=Han}/u,key);
    }
  }
  for(const key of Object.keys(COURSES)){
    for(const label of [COURSES[key].name,nativeCourses[key].place,nativeCourses[key].story]){
      assert.doesNotMatch(label,/\p{Script=Han}/u,key);
    }
  }
});
