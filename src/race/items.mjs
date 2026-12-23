// Each car carries one item. Time is measured in race seconds.
export const ITEMS={
  pelican:{name:'Tailwind',reload:7,seconds:1.65,power:8,reach:6,color:0x00ffcf},
  duck:   {name:'Egg drop',reload:6,egg:true},
  comet:  {name:'Solar flare',reload:8,seconds:1.7,power:9,reach:8,color:0xff5120},
  manta:  {name:'Plasma jets',reload:8,seconds:2.2,power:7,reach:6,color:0x00cfff},
  f1:     {name:'Afterburner',reload:8,seconds:1.6,power:10,reach:5,color:0xff8421},
  skoda:  {name:'Gravel torch',reload:7,seconds:1.7,power:6,reach:7,color:0xff5210},
  ferrari:{name:'Twin flame',reload:8,seconds:2,power:8,reach:6,color:0xff3058},
  bugatti:{name:'V16 surge',reload:8,seconds:2,power:10,reach:6,color:0x3d7bff},
  golf:   {name:'Hot hatch',reload:6,seconds:1.4,power:8,reach:6,color:0xf267ff},
  mazda6: {name:'Blue jet',reload:7,seconds:1.8,power:7,reach:6,color:0x228aff},
  truck:  {name:'Blast furnace',reload:9,seconds:2.6,power:4,reach:9,color:0xff3209},
  van:    {name:'Rocket bus',reload:8,seconds:2.3,power:6,reach:7,color:0xff9a00}
};
ITEMS.mclaren=ITEMS.f1;
ITEMS.polo=ITEMS.puma=ITEMS.skoda;
export function itemState(wait=0){
  return {wait,active:0,uses:0,stun:0,hits:0,targets:new Set()};
}
export function activate(p){
  const item=ITEMS[p.car.kind],state=p.item;
  if(state.wait>0||state.stun>0||p.motion.air||p.finished||p.speed<0)return false;
  state.wait=item.reload;
  state.active=item.seconds||0;
  state.targets.clear();
  state.uses++;
  return true;
}
export function stepItem(p,dt){
  const state=p.item;
  const spec=ITEMS[p.car.kind];
  if(state.active>0&&!p.motion.air && p.speed>=0 && p.speed<p.car.v.top){
    p.speed=Math.min(p.car.v.top,p.speed+spec.power*Math.min(dt,state.active));
  }
  for(const k of ['active','wait','stun'])state[k]=Math.max(0,state[k]-dt);
}
export function strike(p,egg,side){
  if(p.item.stun>0||p.motion.air||p.finished)return false;
  p.item.stun=egg?1.6:1.2;p.item.hits++;
  p.speed*=egg?.64:.79;
  p.motion.rear=Math.min(1,p.motion.rear+(egg?.95:.48));
  p.motion.spin=side*(egg?.96:.42);
  p.motion.side=side*(egg?3.5:1.6);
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
