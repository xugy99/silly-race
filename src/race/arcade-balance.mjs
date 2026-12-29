// Cartoon Web competition policy. These numbers describe gameplay, not OEM
// engine output. Geometry, mass, model rig and the native/legacy profile are
// not modified. All nine racers share the same surface modifiers.
export const ARCADE_BALANCE_VERSION = 'arcade-balance-v1';
export const ARCADE_BALANCE = Object.freeze({
  comet:    { sprint:3.15, top:290, launch:.923, grip:1.22, brake:1.30, steer:8.1, boost: 'solar' },
  manta:    { sprint:3.35, top:300, launch:.872, grip:1.22, power:.48, drag:.00068, brake:1.25, steer:7.8, boost: 'burst' },
  rose:     { sprint:3.05, top:282, launch:.954, grip:1.25, power:.39, brake:1.29, steer:8.4, boost: 'defensive' },
  ember:    { sprint:3.10, top:294, launch:.938, grip:1.20, brake:1.27, steer:8.0, boost: 'burst' },
  abyss:    { sprint:3.30, top:284, launch:.886, grip:1.27, power:.38, drag:.00082, brake:1.34, steer:8.2, boost: 'corner' },
  star:     { sprint:3.25, top:296, launch:.899, grip:1.22, brake:1.35, steer:8.0, boost: 'balanced' },
  polo2009: { sprint:3.00, top:280, launch:.969, grip:1.25, power:.37, drag:.00082, brake:1.29, steer:8.6, boost: 'endurance-lite' },
  mazda6:   { sprint:3.35, top:298, launch:.872, grip:1.22, power:.46, drag:.00070, brake:1.30, steer:7.9, boost: 'burst' },
  pelican:  { sprint:3.05, top:286, launch:.954, grip:1.24, power:.40, brake:1.29, steer:8.5, boost: 'endurance' },
});
const SURFACES = {
  asphalt:{ top:1, launch:1, grip:1, brake:1, roll:.013, aero:.26, steer:1 },
  gravel:{ top:.80, launch:.90, grip:.88, brake:.88, roll:.037, aero:.07, steer:1.12 },
  snow:{ top:.66, launch:.80, grip:.77, brake:.77, roll:.046, aero:.05, steer:1.15 },
};
export function balancedProfile(kind, base, gravel=false, snow=false) {
  const p=ARCADE_BALANCE[kind];if(!p)return null;
  const surface=SURFACES[snow?'snow':gravel?'gravel':'asphalt'];
  return {...base, balance:ARCADE_BALANCE_VERSION, boostStyle:p.boost,
    kw:base.mass*(p.power??.41), cda:base.mass*(p.drag??.00078), top:p.top/3.6*surface.top,
    launch:p.launch*surface.launch, mu:p.grip*surface.grip, brakeMu:p.brake*surface.brake,
    // Comparable maximum low-speed turning radius; short vehicles retain a
    // small advantage without making long cars impossible to steer.
    angle:Math.atan(base.base*(gravel?.32:.27)*(p.steer/8.1)),
    steer:p.steer*surface.steer, roll:surface.roll,aero:surface.aero,gravel};
}
const plans=new WeakMap();
export function balancedSpeedPlan(track,v) {
  let cache=plans.get(track);if(!cache){cache=new Map();plans.set(track,cache);}
  const key=[v.top,v.mu,v.brakeMu,v.launch,v.aero].join(':');
  if(cache.has(key))return cache.get(key);
  const n=track.N,ds=track.ds,plan=new Float64Array(n);
  for(let i=0;i<n;i++){
    const curve=Math.max(Math.abs(track.kSmooth[i]),.0001);
    plan[i]=Math.min(v.top,Math.sqrt(v.mu*9.81*(1+v.aero*.25)*.92/curve));
  }
  // Circular braking and acceleration envelopes, including the start line.
  for(let pass=0;pass<3;pass++){
    for(let i=n-1;i>=0;i--)plan[i]=Math.min(plan[i],Math.sqrt(plan[(i+1)%n]**2+2*v.brakeMu*9.81*.76*ds));
    for(let i=0;i<n;i++)plan[i]=Math.min(plan[i],Math.sqrt(plan[(i+n-1)%n]**2+2*v.launch*9.81*.72*ds));
  }
  cache.set(key,plan);return plan;
}
export function balancedTarget(track,idx,v,pace=1) {
  return Math.min(v.top,balancedSpeedPlan(track,v)[idx]*pace);
}
// Race progress uses completed laps, not the wrapped route coordinate.
export function catchupBonus(racer,field,length) {
  const progress=p=>(p.lap??0)*length+(p.s??0);
  const leader=Math.max(progress(racer),...field.filter(p=>!p.finished).map(progress));
  const gapSeconds=Math.max(0,leader-progress(racer))/Math.max(20,racer.car.v.top*.62);
  return Math.min(.20,Math.max(0,(gapSeconds-1)*.025));
}
const BOOST = Object.freeze({
  burst:{ seconds:1.55, power:9.7, extra:.075, grip:1 },
  endurance:{ seconds:2.35, power:6.4, extra:.12, grip:1 },
  corner:{ seconds:1.85, power:6.7, extra:.075, grip:1.015 },
  defensive:{ seconds:1.8, power:7.1, extra:.08, grip:1 },
  'endurance-lite':{ seconds:2.15, power:6.2, extra:.11, grip:1 },
  solar:{ seconds:2.15, power:8.2, extra:.10, grip:1 },
  balanced:{ seconds:2.0, power:8.1, extra:.095, grip:1 },
});
export function boostProfile(v) { return v.balance?BOOST[v.boostStyle]:null; }
export function activeDriveProfile(p,v) {
  const boost=boostProfile(v);
  if(!boost||!p.item?.active||p.item.stun||p.motion.air)return v;
  return {...v,top:v.top*(1+boost.extra),mu:v.mu*boost.grip};
}
// Mild, recoverable cartoon impacts. The shield and immunity are shared
// across every attack source in this edition.
export const BALANCED_HITS=Object.freeze({
  ice:{factor:.97,duration:.32},bolt:{factor:.97,duration:.30},
  missile:{factor:.95,duration:.36},flame:{factor:.98,duration:.25},egg:{factor:.96,duration:.35}
});
