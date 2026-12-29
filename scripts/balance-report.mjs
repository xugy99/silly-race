// Deterministic centerline competition benchmark, not a rendered race or
// physical collision test. Uses the production profiles/controller,
// physics step, pickup and ability modules. Every racer rotates both
// grid position and omitted seat (nine cars, eight slots).
import {cartoonVehicleKeys as keys} from '../assets/vehicles/catalog.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {buildTrackData} from '../src/tracks/track-data.js';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
import {DATA,accelerate} from '../src/race/vehicle-physics.mjs';
import {balancedProfile,balancedTarget,activeDriveProfile} from '../src/race/arcade-balance.mjs';
import {abilities,power} from '../src/race/abilities.mjs';
import {ITEMS,itemState,activate,stepItem,pickupLayout,collectPickup} from '../src/race/items.mjs';
import {dynamics} from '../src/race/race-dynamics.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dt=1/30;
const stats=Object.fromEntries(keys.map(k=>[k,{races:0,wins:0,rank:0,boosts:0,hits:0,pickups:0}]));
for(const [id,course] of Object.entries(COURSES)){
 const cfg=createRaceConfig();configureCourse(cfg,course);const track=buildTrackData(course,cfg);
 for(let seed=0;seed<9;seed++){
  // An odd stride yields each driver once in each slot across seeds.
  const roster=Array.from({length:8},(_,i)=>keys[(seed+i*2)%9]);
  const field=roster.map((k,i)=>({car:{kind:k,v:balancedProfile(k,DATA[k],course.gravel,course.snow)},s:10+(7-i)*8.1,lap:0,lat:(i%3-1)*cfg.trackHalfWidth*.45,speed:0,item:itemState(),motion:dynamics(),finished:false}));
  const skills=abilities(field,track.length);skills.reset();
  for(const p of field)p.special.wait=0;
  const boxes=pickupLayout(track.length,cfg.trackHalfWidth,s=>track.kSmooth[track.sToIdx(s)]);
  let time=0,finishes=[];
  while(finishes.length<8&&time<600){
   time+=dt;
   for(const p of field){
    if(p.finished)continue;
    const idx=track.sToIdx(p.s),v=activeDriveProfile(p,p.car.v),target=balancedTarget(track,idx,v,.98),err=target-p.speed;
    p.speed=accelerate(v,p.speed,clamp(err*.65,0,1)*power(p),clamp(-err*.32,0,1),dt,0,track.tan[idx].y);
    p.s+=p.speed*dt;if(p.s>=track.length){p.s-=track.length;p.lap++;p.finished=true;finishes.push(p);}
   }
   for(const b of boxes)collectPickup(b,field,track.length,dt,true);
   // Equal opportunity, no privileged player. Every racer selects by the
   // same rule; auto-cast is explicit so the first slot isn't special.
   for(const p of field){
    if(!p.finished&&p.speed>11){if(!p.item.wait)activate(p);if(!p.special.wait)skills.use(p);}
    stepItem(p,dt);
   }
   skills.update(dt,true,false);
  }
  if(finishes.length!==8)throw Error('incomplete '+id);
  finishes.forEach((p,i)=>{const a=stats[p.car.kind];a.races++;a.rank+=i+1;a.wins+=i===0;a.boosts+=p.item.uses;a.hits+=p.special.hits;a.pickups+=p.item.pickups;});
 }
}
for(const [k,s] of Object.entries(stats))console.log(k,JSON.stringify({...s,winRate:+(s.wins/s.races*100).toFixed(1),meanRank:+(s.rank/s.races).toFixed(2)}));
