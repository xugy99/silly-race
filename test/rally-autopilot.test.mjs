import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Euler} from '../three.module.js';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
import {buildTrackData} from '../src/tracks/track-data.js';
import {COURSES} from '../src/tracks/courses.mjs';
import {buildPhysicalRoad} from '../src/tracks/physical-road.mjs';
import {createPhysicalRoadRaycast} from '../src/tracks/physical-raycast.mjs';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
import {createSimcadeDriver} from '../src/race/simcade-driver.mjs';
import {createSimcadeAutopilot} from '../src/race/simcade-autopilot.mjs';
import {createRallyAutopilot} from '../src/race/rally-autopilot.mjs';
import {presetIds} from '../src/race/engine-selection.mjs';
import {pumaPhysicsOverrides,rallySurfacesForSetup} from '../src/race/simcade-presets.mjs';
import {GAME_SURFACES,roadSurface} from '../src/tracks/physical-surfaces.mjs';

const bendTrack={N:100,ds:4,length:400,kSmooth:Array(100).fill(.020),
  pos:Array.from({length:100},(_,i)=>({x:-i,z:-i*4})),right:Array.from({length:100},()=>({x:1,z:0})),
  sToIdx:s=>Math.floor(s/4)%100};
const player={pos:{x:0,z:0},s:0,idx:0,lat:0,yaw:0,speed:11,drift:0,motion:{air:false}};
const telemetry={setupVariant:'snow',chassis:{groundedWheelCount:4}};
const make=(track=bendTrack)=>createRallyAutopilot({track,halfWidth:6,snow:true,maxSpeed:34,lateralAccel:2.6,
  brakingAccel:2.7,steerFor:()=>-.22});

test('rally controller powers through a long bend longer than a short bend and releases at the exit',()=>{
  function follow(bendSamples){
    const track={...bendTrack,kSmooth:bendTrack.kSmooth.map((k,i)=>i<bendSamples?k:0)};
    const drive=make(track),dt=1/120;
    let grab=0,power=0,releasedAt=null,started=false;
    for(let i=0;i<12*120;i++){
      const s=i*dt*player.speed,idx=track.sToIdx(s);
      const p={...player,s,idx,pos:{x:-s/4,z:-s},drift:i<25?0:.20};
      const input=drive(p,[],false,{dt,telemetry});
      if(input.handbrake){started=true;grab+=dt;assert.ok(input.steering<0);}
      else if(started&&input.throttle>0&&releasedAt===null)power+=dt;
      else if(started&&releasedAt===null){releasedAt=s;break;}
      assert.ok(Math.abs(input.steering)<=1&&input.throttle>=0&&input.throttle<=1&&input.brake>=0&&input.brake<=1);
    }
    assert.ok(grab>.05&&grab<.4&&power>1.3&&releasedAt!==null);
    assert.ok(releasedAt>bendSamples*track.ds-18&&releasedAt<=bendSamples*track.ds,
      JSON.stringify({bendSamples,releasedAt,power}));
    drive.reset();
    assert.equal(drive(player,[],false,{telemetry}).handbrake,1);
    return power;
  }
  const short=follow(10),long=follow(22);
  assert.ok(long>short*1.7,JSON.stringify({short,long}));
});

test('rally driver does not request drift beside barriers, traffic, in the air, or on mismatched snow setup',()=>{
  for(const p of [{...player,lat:4.5},{...player,motion:{air:true}}]){
    const context={...telemetry,chassis:{groundedWheelCount:p.motion.air?0:4}};
    assert.equal(make()(p,[],false,{telemetry:context}).handbrake,0);
  }
  assert.equal(make()(player,[{s:10,speed:3,lat:0}],false,{telemetry}).handbrake,0);
  assert.equal(make()(player,[],false,{telemetry:{...telemetry,setupVariant:'tarmac'}}).handbrake,0);
  assert.equal(make()(player,[],true,{telemetry}).handbrake,0);
  const drive=make();
  assert.equal(drive(player,[],false,{telemetry}).handbrake,1);
  assert.equal(drive({...player,lat:4.6},[],false,{telemetry}).handbrake,0);
});

for(const kind of ['puma','skoda','polo'])test(kind+' Sport rally autopilot completes the physical Alpine circuit with actual controlled slips',()=>{
  const course=COURSES.alpine,cfg=createRaceConfig();configureCourse(cfg,course);
  const track=buildTrackData(course,cfg),raycast=createPhysicalRoadRaycast(buildPhysicalRoad(track,{
    courseKey:'alpine',halfWidth:cfg.trackHalfWidth,surfaceId:roadSurface(course,'clear'),curbs:true}));
  const driver=createSimcadeDriver({presetId:presetIds[kind],raycast,setupVariant:'snow',
    customSurfaces:rallySurfacesForSetup('snow',GAME_SURFACES),
    tuningOverrides:kind==='puma'?pumaPhysicsOverrides(createVehicleCatalog().puma,'snow'):undefined,assistMode:'sport'});
  const drive=createSimcadeAutopilot({track,kind,wheelbase:createVehicleCatalog()[kind].base,halfWidth:cfg.trackHalfWidth,snow:true,gravel:true,weather:'clear'});
  let idx=track.sToIdx(10),distance=0,prev=10,driftSeconds=0,contiguous=0,longest=0,grabs=0,maxLat=0,peak=0,seconds=0,slipPeak=0,entries=[],lastGrab=false;
  const pos=new Vector3(),rot=new Quaternion(),delta=new Vector3(),euler=new Euler();
  track.trackPose(10,-2.4,pos);
  const hit=raycast({x:pos.x,y:pos.y+5,z:pos.z},{x:0,y:-1,z:0},10);
  rot.setFromUnitVectors(new Vector3(0,1,0),new Vector3().copy(hit.normal))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),track.yaw[idx]));
  driver.reset({position:hit.point,surfacePoint:hit.point,quaternion:rot});
  for(let i=0;i<440*120&&distance<track.length;i++){
    const t=driver.getTelemetry(),s=driver.getState(),p=s.position;
    idx=track.locateIdx(p,idx);delta.copy(p).sub(track.pos[idx]);
    const tangent=track.tan[idx],lat=delta.dot(track.right[idx]);
    const along=(track.cum[idx]+(delta.x*tangent.x+delta.z*tangent.z)/Math.max(.8,tangent.x*tangent.x+tangent.z*tangent.z)+track.length)%track.length;
    const yaw=euler.setFromQuaternion(new Quaternion().copy(s.quaternion),'YXZ').y;
    const input=drive({pos:p,idx,s:along,lat,yaw,speed:t.chassis.forwardSpeedKmh/3.6,
      drift:t.chassis.sideslipAngleDeg*Math.PI/180},[],false,{telemetry:t,dt:1/120});
    driver.setInput(input);driver.step(1/120);
    distance+=(along-prev+1.5*track.length)%track.length-track.length*.5;prev=along;
    seconds=i/120;maxLat=Math.max(maxLat,Math.abs(lat));
    if(Math.abs(t.chassis.sideslipAngleDeg)>10){
      driftSeconds+=1/120;contiguous+=1/120;longest=Math.max(longest,contiguous);
    }else contiguous=0;
    if(input.handbrake>.1){grabs+=1/120;if(!lastGrab)entries.push(t.chassis.forwardSpeedKmh);}
    lastGrab=input.handbrake>.1;
    slipPeak=Math.max(slipPeak,Math.abs(t.chassis.sideslipAngleDeg));
    peak=Math.max(peak,t.chassis.speedKmh);
    assert.ok(maxLat<cfg.wallLimit,JSON.stringify({idx,distance,maxLat}));
  }
  const averageEntry=entries.reduce((sum,speed)=>sum+speed,0)/entries.length;
  console.log(kind,{distance,seconds,maxLat,grabs,driftSeconds,longest,peak,slipPeak,averageEntry});
  assert.ok(distance>=track.length&&seconds<370&&maxLat<4.2&&grabs>1&&driftSeconds>28&&longest>6&&peak>125&&slipPeak>25&&entries.length>=5&&averageEntry>55,
    JSON.stringify({distance,seconds,maxLat,grabs,driftSeconds,longest,peak,slipPeak,averageEntry,entries}));
});
