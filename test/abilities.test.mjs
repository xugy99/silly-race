import test from 'node:test';
import assert from 'node:assert/strict';
import {abilities,SPECIALS,power,steeringGrip} from '../src/race/abilities.mjs';
import {activate,itemState,stepItem} from '../src/race/items.mjs';
import {contact,dynamics} from '../src/race/race-dynamics.mjs';
import {DATA,accelerate,onSurface} from '../src/race/vehicle-physics.mjs';

function grid(...kinds){
  const cars=kinds.map((kind,i)=>({car:{kind,v:DATA[kind]},s:8*i,lat:0,speed:32,
    pos:{x:0,y:0,z:-8*i},yaw:0,item:itemState(),motion:dynamics()}));
  const skills=abilities(cars,1000);
  skills.reset();
  return [skills,...cars];
}
test('F and E have independent timers on the full grid',()=>{
  assert.deepEqual(Object.keys(SPECIALS).sort(),Object.keys(DATA).sort());
  for(const k of Object.keys(DATA)){
    const [skills,p]=grid(k,'golf');
    assert.equal(skills.use(p),'');
    assert.ok(activate(p));
    assert.equal(skills.use(p),'RECHARGING');
    assert.equal(activate(p),false);
    skills.update(9,true);stepItem(p,9);
    assert.ok(p.special.wait>0);assert.ok(activate(p));
    skills.reset();
    assert.equal(skills.missiles.length,0);
    assert.equal(p.special.uses,0);
  }
});
test('a Simcade race locks every special ability even if an enabled update or direct use is requested',()=>{
  const [,player,rival]=grid('mclaren','duck');
  const skills=abilities([player,rival],1000,()=>{},false);
  skills.reset();
  assert.equal(skills.use(player),'ITEMS DISABLED');
  assert.equal(skills.use(rival),'ITEMS DISABLED');
  for(let i=0;i<20;i++)skills.update(1,true);
  assert.ok([player,rival].every(car=>car.special.uses===0&&car.special.hits===0&&car.special.shield===0));
  assert.equal(skills.missiles.length,0);
});
test('missiles lock over lap zero, arrive later, and can be dodged',()=>{
  const [s,p,q]=grid('ferrari','duck');
  p.s=980;
  assert.equal(s.use(p),'');
  s.update(.55,true);assert.equal(q.speed,32);
  assert.equal(q.special.incoming,1);
  q.motion.air=true;s.update(1,true);assert.equal(q.speed,32);
  assert.equal(q.special.incoming,0);q.motion.air=false;
  s.reset();s.use(p);s.update(1.5,true);
  assert.ok(q.speed<18 && q.motion.rear>0 && p.special.hits===1);
});
test('no cooldown cost for invalid targets, reverse or a jump',()=>{
  const [s,p,q]=grid('comet','duck');
  q.s=999;assert.equal(s.use(p),'NO TARGET');
  q.s=111;q.finished=true;assert.equal(s.use(p),'NO TARGET');
  q.finished=false;p.speed=-1;assert.equal(s.use(p),'DRIVE FORWARD');
  p.speed=15;p.motion.air=true;assert.equal(s.use(p),'LAND FIRST');
  assert.equal(p.special.wait,0);
});
test('ice affects both directions and eases off gradually',()=>{
  const [s,p,q,r,t]=grid('rally','duck','van','f1');
  q.s=994;t.s=21;
  s.use(p);assert.equal(p.special.hits,2);
  assert.ok(power(q)<.2 && steeringGrip(r)<.4 && power(t)===1);
  s.update(1.8,true);assert.ok(power(q)>.4 && power(q)<1);
  s.update(.5,true);assert.equal(steeringGrip(q),1);
});
test('a shield breaks a lightning chain and can block repeated impacts',()=>{
  const [s,p,q,r,t]=grid('golf','f1','van','rally');
  r.special.wait=0;s.use(r);s.use(p);
  assert.equal(power(q),0);assert.equal(power(r),1);assert.equal(power(t),1);
  assert.equal(r.special.blocks,1);assert.ok(s.block(r));
  s.update(4.1,true);assert.equal(power(q),1);assert.equal(s.block(r),false);
});
test('rivals shield against missiles and use attacks only with items on',()=>{
  const [s,p,q,r]=grid('ferrari','duck','manta');
  q.special.wait=r.special.wait=0;
  s.update(.5,false);assert.equal(r.special.uses,0);assert.equal(q.special.uses,0);
  s.use(p);s.update(.1,true);s.update(1.4,true);
  assert.ok(q.special.blocks>=2);assert.equal(q.speed,32);
  assert.equal(r.special.uses,1);assert.ok(p.special.ice);
});
test('pelican matches GT straight line performance and contacts every vehicle',()=>{
  for(const k of Object.keys(DATA)){
    const [,p,q]=grid('pelican',k);q.pos.z=-1;
    assert.ok(contact(p,q)?.depth>0);
  }
  for(const [gravel,snow] of [[false,false],[true,false],[true,true]]){
    const a=onSurface('pelican',gravel,snow),b=onSurface('ferrari',gravel,snow);
    assert.equal(a.top,b.top);
    for(const speed of [0,20,40,70,90])assert.ok(Math.abs(accelerate(a,speed,1,0,.05)-accelerate(b,speed,1,0,.05))<1e-9);
  }
  assert.ok(onSurface('rally',true,true).mu<onSurface('rally',true).mu);
});

import {cyclePose,pedalStep} from '../src/vehicles/bike-motion.mjs';
test('the top pedal moves forward, and turns lean inward then settle upright',()=>{
  const pose=cyclePose();pose.angle=0;
  pedalStep(pose,24,.01,0);
  assert.ok(Math.sin(pose.angle)<0);
  for(const dir of [-1,1]){
    for(let j=0;j<90;j++)pedalStep(pose,24,.01,pose.yaw+dir*.004);
    assert.ok(pose.lean*dir>.49 && Math.abs(pose.lean)<=.59);
  }
  for(let j=0;j<100;j++)pedalStep(pose,24,.01,pose.yaw);
  assert.ok(Math.abs(pose.lean)<.001);
  pose.yaw=Math.PI-.001;pedalStep(pose,24,.01,-Math.PI+.001);
  assert.ok(pose.rate>0);
});
