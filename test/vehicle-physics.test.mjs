import test from 'node:test';
import assert from 'node:assert/strict';
import {DATA, accelerate, limits, steerYaw, onSurface} from '../src/race/vehicle-physics.mjs';

const h=1/120;
function sprint(k,target) {
  const v=DATA[k];
  let t=0, speed=0;
  for(;t<80 && speed<target;t+=h) speed=accelerate(v,speed,1,0,h);
  return +t.toFixed(2);
}
function stop(k,speed) {
  const v=DATA[k];
  let d=0,t=0;
  while(speed>0 && t<15){d+=speed*h;speed=accelerate(v,speed,0,1,h);t+=h;}
  return +d.toFixed(2);
}
test('each selectable car has a finite, positive physical profile',()=>{
  assert.equal(Object.keys(DATA).length,19);
  for(const [name,v] of Object.entries(DATA)){
    assert.ok(v.mass>0 && v.kw>0 && v.base>0,name);
    for(const input of [0,5,15,25,v.top]) {
      assert.ok(steerYaw(v,input)>=0 && Number.isFinite(steerYaw(v,input)),name);
      assert.ok(accelerate(v,input,1,0,h)<=v.top,name);
    }
    console.log(name,'0–72 km/h:',sprint(name,20),'s, 72–0:',stop(name,20),'m');
  }
});
test('measurable class differences and realistic taper',()=>{
  assert.ok(sprint('f1',20)<sprint('ferrari',20));
  assert.ok(sprint('ferrari',20)<sprint('golf',20));
  assert.ok(sprint('golf',20)<sprint('mazda6',20));
  assert.ok(sprint('mazda6',20)<sprint('van',20));
  assert.ok(sprint('van',20)<sprint('truck',20));
  assert.ok(stop('f1',20)<stop('ferrari',20) && stop('ferrari',20)<stop('truck',20));
  for(const v of Object.values(DATA)) assert.ok(accelerate(v,v.top*.96,1,0,h)-v.top*.96 < accelerate(v,5,1,0,h)-5);
});
test('aero, wheelbase and combined braking/turning are not global constants',()=>{
  assert.ok(limits(DATA.f1,70).lateral>limits(DATA.f1,25).lateral*1.4);
  assert.equal(limits(DATA.van,70).lateral,limits(DATA.van,30).lateral);
  assert.ok(steerYaw(DATA.skoda,5)>steerYaw(DATA.truck,5));
  let v=DATA.ferrari;
  assert.ok(accelerate(v,25,0,1,h,.95)>accelerate(v,25,0,1,h,0));
});

test('duck matches F1 dynamics on both surfaces',()=>{
  for(const gravel of [false,true]){
    const a=onSurface('f1',gravel), b=onSurface('duck',gravel);
    for(const speed of [0,5,30,60,95]){
      assert.equal(accelerate(a,speed,1,0,h),accelerate(b,speed,1,0,h));
      assert.equal(accelerate(a,speed,0,1,h),accelerate(b,speed,0,1,h));
      assert.equal(steerYaw(a,speed),steerYaw(b,speed));
      assert.deepEqual(limits(a,speed),limits(b,speed));
    }
  }
});
test('rally tires have an advantage on gravel',()=>{
  const r=onSurface('skoda',true);
  for(const k of Object.keys(DATA)){
    const loose=onSurface(k,true);
    assert.ok(loose.mu<onSurface(k,false).mu);
    if(k==='puma'||k==='polo')assert.ok(loose.mu===r.mu && loose.brakeMu===r.brakeMu);
    else if(!['skoda','comet','manta','rose','ember','abyss','star','polo2009','mazda6'].includes(k))assert.ok(r.mu>loose.mu && r.brakeMu>loose.brakeMu);
    if(['rose','ember','abyss','star','polo2009','mazda6'].includes(k))assert.ok(loose.mu>=r.mu&&loose.steer>=7);
  }
});
test('a loaded truck can restart on a 15 percent gravel climb at Easy throttle',()=>{
  const truck=onSurface('truck',true);
  let speed=0;
  for(let i=0;i<600;i++)speed=accelerate(truck,speed,.67,0,h,0,.15);
  assert.ok(speed>1);
  assert.equal(accelerate(truck,0,0,0,h,0,.15),0);
  assert.ok(accelerate(truck,10,0,0,h,0,-.15)>10);
});

test('pig Fun loose-road handling: tighter turns, stronger braking, distinct cars',()=>{
  for(const k of ['comet','manta']){
    assert.deepEqual(onSurface(k,false),DATA[k]);
    for(const snow of [false,true]){
      const v=onSurface(k,true,snow),oldMu=snow?.57:.70,oldBrake=snow?.61:.74;
      const old={...DATA[k],mu:oldMu,brakeMu:oldBrake,aero:v.aero,roll:v.roll,gravel:true};
      assert.ok(v.top<DATA[k].top&&v.steer>DATA[k].steer&&v.angle>DATA[k].angle);
      for(const speed of [15,25,35]){
        assert.ok(steerYaw(v,speed)>steerYaw(old,speed)*1.4);
        assert.ok(limits(v,speed).brake>limits(old,speed).brake*1.4);
      }
      // Actual full-lock turn and brake at the same entry speed, not just a coefficient.
      const travel=(profile)=>{
        let theta=0,speed=25,input=0;
        for(let i=0;i<120;i++){
          input+=(1-input)*(1-Math.exp(-h*profile.steer));
          speed=accelerate(profile,speed,0,.35,h,Math.abs(input)*Math.min(speed/32,1));
          theta+=input*steerYaw(profile,speed)*h;
        }
        return {theta,speed};
      };
      const a=travel(old),b=travel(v);
      assert.ok(b.theta>a.theta*1.5&&b.speed<a.speed);
      console.log(k,snow?'snow':'gravel','1s corner yaw',a.theta.toFixed(3),'->',b.theta.toFixed(3),'exit m/s',a.speed.toFixed(2),'->',b.speed.toFixed(2));
    }
  }
  assert.ok(onSurface('comet',true).mu>onSurface('manta',true).mu);
  assert.ok(onSurface('manta',true).top>onSurface('comet',true).top);
});
