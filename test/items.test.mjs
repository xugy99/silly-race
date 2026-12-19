import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEMS,activate,itemState,inJet,strike,stepItem} from '../src/race/items.mjs';
import {DATA,onSurface,driftStep} from '../src/race/vehicle-physics.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {dynamics,recover} from '../src/race/race-dynamics.mjs';
const racer=kind=>({car:{kind,v:{...DATA[kind],exhaust:[0,.5,2]}},yaw:0,pos:{x:0,y:0,z:0},
  motion:dynamics(),speed:16,item:itemState()});
test('all cars have rechargeable items and only the duck lays eggs',()=>{
  assert.deepEqual(Object.keys(ITEMS).sort(),Object.keys(DATA).sort());
  for(const [kind,spec] of Object.entries(ITEMS)){
    const p=racer(kind);
    assert.ok(activate(p));assert.ok(!activate(p));
    stepItem(p,.2);
    assert.equal(p.speed===16,kind==='duck');
    assert.equal(!!spec.egg,kind==='duck');
    stepItem(p,spec.reload);
    assert.ok(activate(p));assert.equal(p.item.uses,2);
    p.item=itemState();p.motion.air=true;assert.ok(!activate(p));
  }
});
test('an exhaust jet only hits a nearby car behind the source',()=>{
  const a=racer('manta'),b=racer('comet');
  b.pos.z=6;assert.ok(inJet(a,b));
  b.pos.z=14;assert.ok(!inJet(a,b));
  b.pos.z=-6;assert.ok(!inJet(a,b));
  a.yaw=Math.PI;assert.ok(inJet(a,b));
  b.pos.x=4;assert.ok(!inJet(a,b));
});
test('egg and flame hits reduce speed and grip, then recover without repeated hits',()=>{
  for(const egg of [true,false]){
    const p=racer('comet');
    assert.ok(strike(p,egg,-1));assert.ok(!strike(p,egg,-1));
    assert.ok(p.speed<14 && p.motion.rear>.4 && p.motion.spin<0);
    for(let i=0;i<300;i++){stepItem(p,1/60);recover(p.motion,1/60);}
    assert.ok(p.motion.rear<.02 && p.item.stun===0);
    p.motion.air=true;assert.ok(!strike(p,egg,1));
  }
});
test('all eleven racers can initiate and recover a drift on all nine routes',()=>{
  assert.equal(Object.keys(COURSES).length,9);
  for(const track of Object.values(COURSES))for(const kind of Object.keys(DATA)){
    const v=onSurface(kind,!!track.gravel,track.snow);
    let s={angle:0,lock:0,rate:0,speed:22};
    for(let i=0;i<14;i++)s=driftStep(v,s.speed,s,1,1,1,true,1/60);
    assert.ok(s.angle>.19,kind+' '+track.name);
    for(let i=0;i<115;i++)s=driftStep(v,s.speed,s,-1,-1,0,false,1/60);
    assert.ok(Math.abs(s.angle)<.015,kind+' '+track.name);
  }
});
