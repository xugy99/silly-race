import test from 'node:test';
import assert from 'node:assert/strict';
import {tour,routes} from '../src/cinema/screenplay.mjs';
import {BASE_VEHICLE_ORDER} from '../src/vehicles/catalog.js';
import {DATA} from '../src/race/vehicle-physics.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {SPECIALS} from '../src/race/abilities.mjs';

test('the opening gives every course and stock racer a featured shot',()=>{
  assert.deepEqual([...routes].sort(),Object.keys(COURSES).sort());
  const shots=Object.values(tour).flat();
  assert.equal(shots.length,27);
  assert.equal(shots.filter(s=>s.action).length,4);
  assert.deepEqual([...new Set(shots.map(s=>s.car))].sort(),[...BASE_VEHICLE_ORDER].sort());
  assert.ok(Math.abs(shots.reduce((n,s)=>n+s.seconds,0)-92.7)<.01);
  for(const key of routes){
    let lineup=[];
    for(const shot of tour[key]){
      if(shot.start!==null)lineup=[shot.car,...shot.cast];
      assert.ok(lineup.includes(shot.car),'missing actor on '+key);
      assert.equal(new Set(lineup).size,lineup.length);
      assert.ok(lineup.every(k=>Object.hasOwn(DATA,k)));
      if(shot.rig==='jump')assert.ok(COURSES[key].jumps.some(([i])=>i===shot.start));
      if(shot.action==='egg')assert.equal(shot.car,'duck');
      else if(shot.action)assert.equal(SPECIALS[shot.car].type,shot.action);
      if(shot.action==='shield')assert.equal(SPECIALS[shot.cast[0]].type,'missile');
    }
  }
});
