import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tour,routes,reelSeconds,titleSeconds,shotOffset,chapterCast,shotMotion} from '../src/cinema/screenplay.mjs';
import {BASE_VEHICLE_ORDER} from '../src/vehicles/catalog.js';
import {DATA} from '../src/race/vehicle-physics.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {SPECIALS} from '../src/race/abilities.mjs';

test('the opening gives every course and stock racer a featured shot',()=>{
  assert.deepEqual([...routes].sort(),Object.keys(COURSES).sort());
  const shots=Object.values(tour).flat();
  assert.equal(shots.length,36);
  assert.equal(shots.filter(s=>s.action).length,4);
  assert.deepEqual([...new Set(shots.map(s=>s.car))].sort(),[...BASE_VEHICLE_ORDER,'mclaren','puma'].sort());
  assert.ok(Math.abs(reelSeconds+titleSeconds-30)<.0001);
  assert.ok(titleSeconds>=1&&titleSeconds<=2);
  assert.ok(shots.every(s=>s.seconds>=.42&&s.seconds<=1.35));
  assert.ok(shots.filter(s=>s.rig==='cockpit').length>=5);
  assert.ok(shots.filter(s=>s.rig==='wheel').length>=4);
  assert.ok(shots.reduce((n,s)=>n+s.seconds,0)/shots.length<.85);
  assert.equal(shotOffset(routes.at(-1))+tour[routes.at(-1)].length,shots.length);
  for(const key of routes){
    assert.equal(tour[key].length,4);
    assert.ok(chapterCast(key).length<=11);
    let lineup=[];
    for(const shot of tour[key]){
      if(shot.start!==null)lineup=[shot.car,...shot.cast];
      assert.ok(lineup.includes(shot.car),'missing actor on '+key);
      if(shot.rig==='cockpit')assert.equal(shot.car,tour[key][0].car);
      assert.equal(new Set(lineup).size,lineup.length);
      assert.ok(lineup.every(k=>Object.hasOwn(DATA,k)));
      if(shot.rig==='jump')assert.ok(COURSES[key].jumps.some(([i])=>i===shot.start));
      if(shot.action==='egg')assert.equal(shot.car,'duck');
      else if(shot.action)assert.equal(SPECIALS[shot.car].type,shot.action);
      if(shot.action==='shield')assert.equal(SPECIALS[shot.cast[0]].type,'missile');
    }
  }
});

test('intentional freeze beats and slow-motion / acceleration stay within each shot',()=>{
  const shots=Object.values(tour).flat();
  const impacts=shots.filter(s=>s.beat==='impact');
  assert.ok(impacts.length>=4);
  for(const s of impacts){
    assert.equal(shotMotion(s,s.seconds*.5).rate,0);
    assert.equal(shotMotion(s,s.seconds*.4).pose,shotMotion(s,s.seconds*.6).pose);
    assert.ok(shotMotion(s,s.seconds*.95).rate>s.rate);
  }
  for(const s of shots.filter(s=>s.beat==='slow')){
    assert.ok(shotMotion(s,s.seconds*.57).rate<s.rate*.3);
    assert.ok(shotMotion(s,s.seconds*.99).rate>s.rate);
  }
});

test('cinema has no unused legacy exterior camera branches',()=>{
  const runtime=readFileSync(new URL('../src/cinema/cinema.js',import.meta.url),'utf8');
  const rigs=new Set(Object.values(tour).flat().map(s=>s.rig));
  rigs.delete('cockpit'); // cockpit uses the actual driving camera before the switch.
  const exterior=[...runtime.matchAll(/case '([^']+)'/g)].map(m=>m[1]);
  assert.deepEqual(exterior.sort(),[...rigs].sort());
});
