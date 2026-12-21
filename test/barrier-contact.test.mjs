import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Quaternion, Vector3 } from '../three.module.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalBarriers } from '../src/tracks/physical-barriers.mjs';
import { createBarrierContactProxy } from '../src/race/barrier-contact.mjs';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createAnalyticPlaneRaycaster } from '../src/simcade/index.js';

function world(key){
  const cfg=createRaceConfig();configureCourse(cfg,COURSES[key]);
  const track=buildTrackData(COURSES[key],cfg);
  const segments=buildPhysicalBarriers(track,{courseKey:key,halfWidth:cfg.trackHalfWidth});
  return {track,segments};
}

test('physical barriers match closed Lakeside walls and open Alpine sections',()=>{
  const lake=world('lake');
  assert.equal(lake.segments.length,2*lake.track.N);
  const alpine=world('alpine');
  assert.ok(alpine.segments.length<2*alpine.track.N);
  assert.ok(alpine.segments.some(s=>s.index===1450&&s.side===1));
  assert.ok(alpine.segments.some(s=>s.index===1020&&s.side===-1));
  assert.ok(!alpine.segments.some(s=>s.index===1020&&s.side===1));
  assert.ok(alpine.segments.every(s=>s.length>0&&Math.abs(s.normal.length()-1)<1e-8));
});

for(const [presetId,setupVariant,length,width,height] of [
  ['f1_2026',undefined,5.15,1.9,1.09],['wrc_ford_puma_rally1','tarmac',4.22,1.875,1.32]
]){
  test(`${presetId} physical barrier stops a 12 m/s approach with an impulse`,()=>{
    const {track,segments}=world('lake'),index=30;
    const center=track.pos[index],right=track.right[index];
    const raycast=createAnalyticPlaneRaycaster({groundY:center.y});
    const errors=[];
    const driver=createSimcadeDriver({presetId,setupVariant,raycast,
      customSurfaces:{asphalt_dry:{roughnessAmplitude:0}},onAnomaly:error=>errors.push(error)});
    const barrier=createBarrierContactProxy({track,segments,length,width,height});
    const position=center.clone().addScaledVector(right,2),yaw=Math.atan2(-right.x,-right.z);
    driver.reset({position,surfacePoint:position,quaternion:new Quaternion().setFromEuler(new Euler(0,yaw,0)),
      linearVelocity:{x:right.x*12,y:0,z:right.z*12}});
    let maxLat=0,maxImpact=0;
    for(let i=0;i<3*120;i++){
      driver.step(1/120);
      const contact=barrier.resolve(driver);
      if(contact)maxImpact=Math.max(maxImpact,contact.impactSpeed);
      maxLat=Math.max(maxLat,new Vector3().copy(driver.getState().position).sub(center).dot(right));
    }
    assert.ok(barrier.hitCount>0&&maxImpact>8);
    assert.ok(maxLat<7.48-length/2+.2);
    assert.ok(driver.getTelemetry().chassis.speedMps<1);
    assert.deepEqual(errors,[]);
  });
}

test('swept Lakeside barrier prevents a high-speed F1 crossing on the first physics step',()=>{
  const {track,segments}=world('lake'),index=30;
  const center=track.pos[index],right=track.right[index];
  const raycast=createAnalyticPlaneRaycaster({groundY:center.y});
  const errors=[];
  const driver=createSimcadeDriver({presetId:'f1_2026',raycast,onAnomaly:error=>errors.push(error)});
  const barrier=createBarrierContactProxy({track,segments,length:5.15,width:1.9,height:1.09});
  const position=center.clone().addScaledVector(right,4.6),yaw=Math.atan2(-right.x,-right.z);
  driver.reset({position,surfacePoint:position,quaternion:new Quaternion().setFromEuler(new Euler(0,yaw,0)),
    linearVelocity:{x:right.x*90,y:0,z:right.z*90}});
  const before=driver.getState();
  driver.step(1/120);
  const contact=barrier.resolve(driver,before);
  assert.ok(contact?.swept&&contact.time>=0&&contact.time<=1);
  const after=driver.getState();
  assert.ok(new Vector3().copy(after.position).sub(center).dot(right)<7.48-5.15/2+.1);
  assert.ok(new Vector3().copy(after.linearVelocity).dot(right)<85);
  for(let i=0;i<359;i++){
    const prior=driver.getState();
    driver.step(1/120);
    barrier.resolve(driver,prior);
    assert.ok(new Vector3().copy(driver.getState().position).sub(center).dot(right)<7.48-5.15/2+.1);
  }
  assert.ok(driver.getTelemetry().chassis.speedMps<2);
  assert.deepEqual(errors,[]);
});
