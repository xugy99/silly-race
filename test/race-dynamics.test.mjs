import test from 'node:test';
import assert from 'node:assert/strict';
import {newImpact,contact,dynamics,impact,recover,crest,vertical} from '../src/race/race-dynamics.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
function drive(speed,rise,half,hz=120){
  const d=dynamics();
  let peak=0,landing=0,bump=0;
  for(let x=-half-5;x<half+speed*2;x+=speed/hz){
    const road=crest(x,rise,half);
    recover(d,1/hz);
    landing+=vertical(d,road.height,road.grade,road.curvature,speed,1/hz);
    peak=Math.max(peak,d.clearance);bump=Math.min(bump,d.compression);
  }
  return {d,peak,landing,bump};
}
for(const course of Object.values(COURSES).filter(c=>c.gravel)){
  test(course.name+' has one takeoff and landing per fast crossing and none at low speed',()=>{
    for(const [,rise,half] of course.jumps){
      assert.equal(drive(12,rise,half).d.jumps,0);
      const a=drive(40,rise,half),b=drive(40,rise,half,20);
      assert.equal(a.d.jumps,1);assert.equal(b.d.jumps,1);
      assert.ok(a.peak>.5 && a.landing>1 && !a.d.air && a.bump<-.025);
      assert.ok(Math.abs(a.peak-b.peak)<.27);
      assert.ok(Math.abs(a.d.compression)<.01);
    }
  });
}
const car=(x,z,speed=12,kind='skoda',mass=1260)=>({
  pos:{x,y:0,z},yaw:0,speed,car:{kind,v:{mass}},motion:dynamics()
});
test('impact points distinguish front, rear, side, offset, mass and airborne clearance',()=>{
  const a=car(0,0,31),b=car(.85,-3.82,13);
  const c=contact(a,b);
  assert.ok(c.a.along>.85 && c.b.along<-.85 && c.a.across>0);
  assert.equal(c.closing,18);
  const side=contact(a,car(-1.78,.1));
  assert.ok(side.a.across<-.85 && Math.abs(side.a.along)<.2);
  assert.ok(contact(a,car(0,-6,8,'truck',18000)).share>.9);
  b.pos.y=2;assert.equal(contact(a,b),null);
  b.pos.y=0;b.yaw=Math.PI/2;assert.equal(contact(a,b),null);
});
test('damage is directional, bounded and temporary',()=>{
  const f=dynamics(),r=dynamics(),s=dynamics();
  impact(f,1,.8,-10,0,11);impact(r,-1,0,8,0,10);impact(s,0,-1,0,4,9);
  assert.ok(f.front===1 && f.pull>0 && f.spin<0 && !f.rear);
  assert.ok(r.rear===1 && !r.front);
  assert.ok(s.side>0 && s.pull<0);
  for(const d of [f,r,s]){
    for(let i=0;i<300;i++)recover(d,1/60);
    assert.ok(d.front+d.rear+Math.abs(d.side)+Math.abs(d.pull)<.022);
    assert.equal(d.flash,0);
  }
});
test('a sustained scrape counts once and separate obstacles stay independent',()=>{
  const d=dynamics();
  assert.equal(newImpact(d,3,0),true);
  for(let tick=1;tick<=100;tick++)assert.equal(newImpact(d,3,tick/30),false);
  assert.equal(newImpact(d,'left',3.34),true);
  assert.equal(newImpact(d,2,3.35),true);
  assert.equal(newImpact(d,3,3.8),true);
});
