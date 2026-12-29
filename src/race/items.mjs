import {boostProfile,catchupBonus,BALANCED_HITS} from './arcade-balance.mjs';
// Each car carries one item. Time is measured in race seconds.
export const ITEMS={
  pelican:{name:'Tailwind',reload:7,seconds:1.65,power:8,reach:6,color:0x00ffcf},
  duck:   {name:'Egg drop',reload:6,egg:true},
  comet:  {name:'Solar flare',reload:8,seconds:1.7,power:9,reach:8,color:0xff5120},
  manta:  {name:'Plasma jets',reload:8,seconds:2.2,power:7,reach:6,color:0x00cfff},
  f1:     {name:'Afterburner',reload:8,seconds:1.6,power:10,reach:5,color:0xff8421},
  skoda:  {name:'Gravel torch',reload:7,seconds:1.7,power:6,reach:7,color:0xff5210},
  ferrari:{name:'Twin flame',reload:8,seconds:2,power:8,reach:6,color:0xff3058},
  golf:   {name:'Hot hatch',reload:6,seconds:1.4,power:8,reach:6,color:0xf267ff},
  mazda6: {name:'Blue jet',reload:7,seconds:1.8,power:7,reach:6,color:0x228aff},
  truck:  {name:'Blast furnace',reload:9,seconds:2.6,power:4,reach:9,color:0xff3209},
  van:    {name:'Rocket bus',reload:8,seconds:2.3,power:6,reach:7,color:0xff9a00}
};
ITEMS.rose={name:'Petal boost',reload:6.5,seconds:2,power:8,reach:6,color:0xff77c8};
ITEMS.ember={name:'Blazing comet',reload:7,seconds:1.7,power:10,reach:7,color:0xff8b28};
ITEMS.abyss={name:'Shadow surge',reload:7,seconds:2,power:8,reach:7,color:0xa55cff};
ITEMS.star={name:'Starlight dash',reload:6.5,seconds:2.1,power:8,reach:6,color:0x60ecff};
ITEMS.mclaren=ITEMS.f1;
ITEMS.polo2009=ITEMS.golf;
ITEMS.polo=ITEMS.puma=ITEMS.skoda;
export function itemState(wait=0){
  return {wait,active:0,uses:0,stun:0,hits:0,targets:new Set(),pickups:0,reserve:0,catchup:0};
}
export function activate(p){
  const item=ITEMS[p.car.kind],state=p.item,boost=boostProfile(p.car.v??{});
  if(state.wait>0||(boost&&state.active>0)||state.stun>0||p.motion.air||p.finished||p.speed<0)return false;
  state.wait=item.reload*(state.reserve?.55:1)/(1+(state.catchup||0));
  state.catchup=0;
  state.reserve=0;
  state.active=boost?.seconds??item.seconds??0;
  state.targets.clear();
  state.uses++;
  return true;
}
export function stepItem(p,dt){
  const state=p.item;
  const spec=ITEMS[p.car.kind];
  const boost=boostProfile(p.car.v??{}),top=p.car.v?.top*(1+(boost?.extra??0));
  if(state.active>0&&!p.motion.air && p.speed>=0 && p.speed<top){
    p.speed=Math.min(top,p.speed+(boost?.power??spec.power)*Math.min(dt,state.active));
  }
  for(const k of ['active','wait','stun'])state[k]=Math.max(0,state[k]-dt);
}
export function strike(p,egg,side){
  if(p.item.stun>0||p.motion.air||p.finished)return false;
  const balanced=p.car.v?.balance?BALANCED_HITS[egg?'egg':'flame']:null;
  p.item.stun=balanced?.duration??(egg?1.6:1.2);p.item.hits++;
  p.speed*=balanced?.factor??(egg?.64:.79);
  if(balanced&&p.special)p.special.immune=p.item.stun+4;
  p.motion.rear=Math.min(1,p.motion.rear+(balanced?.duration? .11:egg?.95:.48));
  p.motion.spin=side*(balanced?.duration?.12:egg?.96:.42);
  p.motion.side=side*(balanced?.duration?.35:egg?3.5:1.6);
  p.motion.flash=1.5;p.motion.lastHit=egg?'EGG SLIP':'FLAME HIT';
  return true;
}
export function inJet(source,target){
  const {reach}=ITEMS[source.car.kind];
  const x=target.pos.x-source.pos.x,z=target.pos.z-source.pos.z;
  const s=Math.sin(source.yaw),c=Math.cos(source.yaw);
  const back=x*s+z*c-source.car.v.exhaust[2];
  return back>0 && back<reach+target.car.v.base*.5 &&
    Math.abs(x*c-z*s)<1.25+back*.125 && Math.abs(source.pos.y-target.pos.y)<1.75;
}

// Deterministic pickup stations, three lanes apart so chasing racers can choose a box.
export function pickupLayout(length,halfWidth=7,curvature=()=>0){
  const stations=Math.max(3,Math.min(12,Math.round(length/145)));
  const pitch=length/stations, lane=Math.max(.8,halfWidth*.45);
  const rows=[];
  for(let i=0;i<stations;i++){
    let s=(i+.56)*pitch;
    // Prefer the calmest point nearby without changing route geometry.
    let best=Infinity;
    for(let j=-2;j<=2;j++){
      const candidate=s+j*12;
      const score=Math.abs(curvature(candidate))+.0003*Math.abs(j);
      if(score<best){best=score;rows[i]=candidate;}
    }
  }
  return rows.flatMap((s,row)=>[-lane,0,lane].map((lat,i)=>({s,lat,row,i,wait:0,type:['boost','dual','special'][(i+row)%3]})));
}
export function grantPickup(p,type='dual',bonus=0,authoritative=false){
  if(!authoritative&&(p.finished||p.motion.air||p.speed<=0))return false;
  p.item.pickups=(p.item.pickups||0)+1;
  if(type!=='special'){p.item.wait=0;p.item.reserve=1;p.item.catchup=bonus;}
  if(type!=='boost'){p.special.wait=p.car.v?.balance?Math.max(0,p.special.wait-3*(1+bonus)):0;p.special.catchup=bonus;}
  return true;
}
export function collectPickup(box,field,length,dt,enabled=true){
  if(!enabled)return null;
  if(box.wait>0){box.wait=Math.max(0,box.wait-dt);return null;}
  for(const p of field){
    const ds=Math.abs(((p.s-box.s+length*2)%length));
    const along=Math.min(ds,length-ds);
    if(along>Math.max(2.2,p.speed*dt/2+1.2)||Math.abs(p.lat-box.lat)>1.38)continue;
    if(grantPickup(p,box.type,p.car.v?.balance?catchupBonus(p,field,length):0)){box.wait=5.5;return p;}
  }
  return null;
}
