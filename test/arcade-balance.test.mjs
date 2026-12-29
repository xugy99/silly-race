import test from 'node:test';
import assert from 'node:assert/strict';
import {cartoonVehicleKeys as keys} from '../assets/vehicles/catalog.mjs';
import {createVehicleCatalog,applyCourseSurface} from '../src/vehicles/catalog.js';
import {DATA,accelerate} from '../src/race/vehicle-physics.mjs';
import {ARCADE_BALANCE,balancedProfile,balancedTarget,activeDriveProfile,boostProfile,catchupBonus,BALANCED_HITS} from '../src/race/arcade-balance.mjs';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
import {COURSES} from '../src/tracks/courses.mjs';
import {buildTrackData} from '../src/tracks/track-data.js';
import {activate,stepItem,itemState,grantPickup,strike} from '../src/race/items.mjs';
import {abilities} from '../src/race/abilities.mjs';
import {dynamics} from '../src/race/race-dynamics.mjs';
const h=1/120,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const racer=(kind,s=0)=>({car:{kind,v:balancedProfile(kind,DATA[kind])},s,lap:0,lat:0,speed:30,motion:dynamics(),item:itemState(),finished:false,special:{wait:0}});
test('nine balanced profiles meet 0–100 targets and preserve physical model geometry',()=>{
 const catalog=createVehicleCatalog({balanced:true});
 for(const k of keys){
  const v=catalog[k],p=ARCADE_BALANCE[k];let speed=0,t=0;
  while(speed<100/3.6&&t<8){speed=accelerate(v,speed,1,0,h);t+=h;}
  assert.ok(Math.abs(t-p.sprint)<.04,k+': '+t);assert.equal(v.top*3.6,p.top);
  assert.equal(v.mass,DATA[k].mass);assert.equal(v.base,DATA[k].base);
  assert.deepEqual(v.tires,DATA[k].tires);
 }
 applyCourseSurface(catalog,keys,COURSES.alpine);for(const k of keys)assert.ok(catalog[k].gravel&&catalog[k].mu>.9);
 applyCourseSurface(catalog,keys,COURSES.lake);for(const k of keys)assert.equal(catalog[k].top*3.6,ARCADE_BALANCE[k].top);
 assert.equal(createVehicleCatalog().polo2009.kw,DATA.polo2009.kw,'legacy profile unchanged');
});
test('81 car/course combinations: identical no-item centerline driver, three laps, normalized fairness',()=>{
 const means=Object.fromEntries(keys.map(k=>[k,[]]));
 for(const [name,course] of Object.entries(COURSES)){
  const cfg=createRaceConfig();configureCourse(cfg,course);const t=buildTrackData(course,cfg);
  const results=keys.map(k=>{
    const v=balancedProfile(k,DATA[k],course.gravel,course.snow);let s=0,time=0,speed=0;
    while(s<t.length*3&&time<900){
      const i=t.sToIdx(s%t.length),target=balancedTarget(t,i,v,.98),err=target-speed;
      speed=accelerate(v,speed,clamp(err*.65,0,1),clamp(-err*.32,0,1),h,0,t.tan[i].y);s+=speed*h;time+=h;
    }
    assert.ok(time<900,k+' '+name);return [k,time/3];
  });
  const avg=results.reduce((a,x)=>a+x[1],0)/results.length;
  const gap=Math.max(...results.map(x=>x[1]))/Math.min(...results.map(x=>x[1]))-1;
  assert.ok(gap<=.05,name+' '+gap);
  for(const [k,time] of results)means[k].push(time/avg);
  console.log(name, (gap*100).toFixed(2)+'%',Object.fromEntries(results.map(([k,t])=>[k,t.toFixed(2)])));
 }
 const avg=Object.values(means).map(a=>a.reduce((x,y)=>x+y,0)/a.length);
 const gap=Math.max(...avg)/Math.min(...avg)-1;
 assert.ok(gap<=.03,String(gap));console.log('normalized mean spread', (gap*100).toFixed(2)+'%');
});
test('boosts exceed each base limit without a sudden clamp and share comparable speed impulse',()=>{
 const impulses=[];
 for(const k of keys){const p=racer(k);const v=p.car.v,b=boostProfile(v);impulses.push(b.seconds*b.power);
  p.speed=v.top;assert.ok(activate(p));assert.ok(activeDriveProfile(p,v).top>v.top);
  stepItem(p,.3);assert.ok(p.speed>v.top);assert.ok(p.speed<=v.top*(1+b.extra));
  p.item.active=0;const previous=p.speed;
  p.speed=accelerate(v,p.speed,0,0,h);assert.ok(p.speed>v.top&&p.speed<previous);
 }
 assert.ok(Math.max(...impulses)/Math.min(...impulses)<1.45);
});
test('catch-up is capped at 20% and cannot create free speed or shorten a cooldown without a pickup',()=>{
 const a=racer('comet',900),b=racer('polo2009',50);a.lap=1;b.lap=1;
 assert.equal(catchupBonus(a,[a,b],1000),0);assert.equal(catchupBonus(b,[a,b],1000),.20);
 const speed=b.speed;grantPickup(b,'dual',catchupBonus(b,[a,b],1000));assert.equal(b.speed,speed);assert.ok(activate(b));assert.equal(b.item.catchup,0);
 assert.equal(catchupBonus(a,[a,{...b,lap:0}],1000),0);
});
test('balanced impacts preserve control, grant immunity and single-use shield',()=>{
 const a=racer('comet',0),b=racer('rose',5);const skill=abilities([a,b],1000);skill.reset();
 b.special.wait=0;assert.equal(skill.use(b),'');assert.ok(skill.block(b));assert.equal(b.special.shield,0);
 skill.update(2,false);const before=b.speed;assert.ok(strike(b,false,1));assert.equal(b.speed,before*BALANCED_HITS.flame.factor);
 assert.ok(b.special.immune>2&&b.item.stun<1);
});
