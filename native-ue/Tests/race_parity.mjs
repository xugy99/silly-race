// Drives the same races on the web game's Fun model and on the native port, then compares every sample.
// The web game is read from OCTANE_WEB, by default ~/src/silly-race.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const web=process.env.OCTANE_WEB??join(homedir(),'src/silly-race'),source=file=>pathToFileURL(join(web,file)).href;
if(!existsSync(join(web,'src/race/simulation.js')))throw Error(`No web game at ${web}; set OCTANE_WEB`);
registerHooks({resolve:(name,context,next)=>name==='three'?{url:source('three.module.js'),shortCircuit:true}:next(name,context)});
// Native compares the original Fun rules, not the separately balanced Cartoon edition.
globalThis.location={search:'?edition=simulation'};
const T=await import('three');
const [{DATA,limits,steerYaw},{createSimulation},{raceItems},{COURSES},{buildTrackData},{createRaceConfig,configureCourse,LEVELS},{createVehicleCatalog,applyCourseSurface},{resolveVehiclePair},{ITEMS},{SPECIALS}]=await Promise.all(
  ['src/race/vehicle-physics.mjs','src/race/simulation.js','src/render/item-effects.js','src/tracks/courses.mjs','src/tracks/track-data.js','src/race/config.js','src/vehicles/catalog.js','src/race/obb-contact.mjs','src/race/items.mjs','src/race/abilities.mjs'].map(f=>import(source(f))));

const folder=mkdtempSync(join(tmpdir(),'race-'));test.after(()=>rmSync(folder,{recursive:true}));
function build(name){const out=join(folder,name);execFileSync('c++',['-std=c++20','-O2','-Wall','-Wextra','-Werror',new URL(`${name}.cpp`,import.meta.url).pathname,'-o',out]);return out;}
const native=build('race_test'),contact=build('race_contact_test');
const run=(file,input)=>execFileSync(file,{input,encoding:'utf8',maxBuffer:1<<28}).trim().split('\n');

const cars=['mclaren','f1','ferrari','puma','skoda','polo','mazda6','polo2009','golf','comet','manta','duck','pelican'];
function vehicle(kind,catalog){
  const v=catalog[kind],group=new T.Group(),chassis=new T.Group();group.add(chassis);
  return {kind,v,group,chassis,steerPivots:[],spinners:[],pads:[],setBrakeLights(){},turnWheel(){}};
}
function racer(kind,catalog){
  return {car:vehicle(kind,catalog),pos:new T.Vector3(),yaw:0,speed:0,steer:0,slide:0,driftDistance:0,skid:{angle:0,rate:0,lock:0,lateral:0},kick:0,get drift(){return this.skid.angle;},get locked(){return this.skid.lock>.45;},
    idx:0,s:0,sPrev:0,lat:0,lap:0,lapStart:0,lapTimes:[],best:0,sectorsMask:0,totalTime:0};
}
const DT=1/120;
/** Plays one race on the web game. `drive(i,player)` gives the player's controls and is recorded for the native side. */
function play({course:key,field,difficulty='Normal',laps=1,seconds,drive,items=true,assist=false,gap=8.1,legacyPig=false}){
  const course=COURSES[key],CFG=createRaceConfig();configureCourse(CFG,course);CFG.laps=laps;const track=buildTrackData(course,CFG),catalog=createVehicleCatalog();applyCourseSurface(catalog,Object.keys(catalog),course);
  if(legacyPig){
    const k=field[0],v=catalog[k],base=DATA[k];
    Object.assign(v,{mu:course.snow?.57:.70,brakeMu:course.snow?.61:.74,
      launch:course.snow?.50:.61,top:base.top,steer:base.steer,angle:base.angle});
    v.grip=limits(v,40).lateral;
  }
  const G={mode:'racing',time:0,assist,shake:0,rank:1,countdown:0},level=LEVELS[difficulty],[player,...ais]=field.map(k=>racer(k,catalog)),scene=new T.Group();
  // The drift getter must not be copied, so rivals keep the plain fields the game gives them.
  ais.forEach((ai,i)=>Object.assign(ai,{skill:level.pace*(1-.012*i),top:ai.car.v.top,gripFrac:Math.min(1,Math.sqrt(ai.car.v.grip/CFG.alatMax)),phase:i*.7,finished:false}));
  const items_=raceItems(scene,track,player,ais,track.trackPose,()=>{},()=>{},items),none=()=>{},controls={current:{throttle:0,brake:0,steering:0,handbrake:0},clear:none};
  const sim=createSimulation({G,player,ais,track,CFG,playerV:player.car.v,level,controls,gravel:!!course.gravel,snow:!!course.snow,itemSystem:items_,tireMarks:{land:none},particles:{spawnFx:none},AudioSys:{beep:none},mapPts:[],finishRace(){G.mode='finished';player.totalTime=G.time;player.finished=true;},showToast:none});
  items_.reset();
  const slot=i=>({s:10+(field.length-1-i)*gap,lat:i%2?2.4:-2.4}),slots=[slot(ais.length),...ais.map((_,i)=>slot(i))];
  [player,...ais].forEach((p,i)=>{
    const {s,lat}=slots[i],a=track.trackPose(s,lat,p.pos),grade=track.tan[track.sToIdx(s)].y;p.yaw=a.yaw;p.s=p.sPrev=s;p.idx=track.sToIdx(s);p.lat=lat;p.latBase=lat;
    p.motion={y:p.pos.y,vy:0,air:false,pitch:0,airTime:0,clearance:0,landed:0,jumps:0,compression:0,spring:0,roll:0,load:0,spin:0,side:0,front:0,rear:0,pull:0,lastHit:'',flash:0,hits:0,touches:{}};void grade;
  });
  const steps=Math.round(seconds*120),rows=[],inputs=[];
  for(let i=0;i<steps;i++){
    const c={throttle:0,brake:0,steering:0,handbrake:0,kick:0,use:0,power:0,...drive(i/120,player,{track,ais})};inputs.push([c.throttle,c.brake,c.steering,c.handbrake,c.kick,c.use,c.power].join(' '));
    Object.assign(controls.current,{throttle:c.throttle,brake:c.brake,steering:c.steering,handbrake:c.handbrake});
    if(c.kick&&player.speed>=10&&!assist)player.kick=.15;if(c.use)items_.use(player);if(c.power)items_.skills.use(player);
    G.time+=DT;sim.updatePlayer(DT);sim.updateAIs(DT);sim.resolveCollisions(DT);items_.update(G.time,DT,G.mode==='racing');
    if(i%12===0||i+1===steps)[player,...ais].forEach((p,k)=>rows.push([i,k,p.pos.x,p.pos.y,p.pos.z,p.yaw,p.speed,p.s,p.lat,p.drift??0,p.motion.spin,p.motion.front,p.motion.rear,p.lap,p.best,p.motion.air?1:0,p.item.wait,p.item.stun,p.special.wait,p.special.shield,p.item.hits,p.special.hits,p.totalTime]));
  }
  sim.updateRanking();
  const {width,gravel=false,snow=false}=course,scenario=[[width,+gravel,+snow,laps,Object.keys(LEVELS).indexOf(difficulty),+items,+assist,track.length,track.N].join(' '),...track.pos.map(p=>`${p.x} ${p.y} ${p.z}`),track.jumps.length,...track.jumps.map(([i,r,h])=>`${i*track.ds} ${r} ${h}`),
    field.length,...field.map((k,i)=>`${k} ${slots[i].s} ${slots[i].lat} ${i?(i-1)*.7:0}`),steps,...inputs].join('\n');
  return {rows,scenario,G,player,ais,track};
}
const names=['tick','car','x','y','z','yaw','speed','s','lateral','drift','spin','front damage','rear damage','lap','best lap','in the air','item wait','stun','power wait','shield','item hits','power hits','total time'];
function compare(setup,tolerance=1e-6){
  const {rows,scenario,G,player,ais,track}=play(setup),lines=run(native,scenario),place=lines.pop();assert.equal(lines.length,rows.length);
  for(const [i,row] of rows.entries()){const other=lines[i].split(' ').map(Number);for(const [k,value] of row.entries())assert.ok(Math.abs(other[k]-value)<=tolerance*Math.max(1,Math.abs(value)),`${names[k]} of car ${row[1]} at ${(row[0]/120).toFixed(2)} s: native ${other[k]}, web ${value}`);}
  assert.equal(place,`place ${G.rank}`);return {G,player,ais,rows,track};
}
/** Steers along the centre line with a slow weave, so the run stays on the road but uses every part of the model. */
function weave(t,p,{track}){
  const aim=track.pos[track.sToIdx(p.s+9+.5*Math.abs(p.speed))],error=Math.atan2(-(aim.x-p.pos.x),-(aim.z-p.pos.z))-p.yaw,target=track.vSafe[p.idx]*.8;
  return {steering:Math.max(-1,Math.min(1,-2.6*Math.atan2(Math.sin(error),Math.cos(error))+.12*Math.sin(t))),throttle:p.speed<target?1:0,brake:p.speed>target+2?.8:0};
}

for(const kind of cars)test(`${kind}: acceleration, steering, slides, walls and braking match`,()=>{
  compare({course:'cape',field:[kind],seconds:26,drive:t=>({throttle:t<9||t>15&&t<22?1:0,brake:t>9&&t<10||t>23?1:0,steering:t>4&&t<6?.35:t>10.5&&t<12.4?-1:t>12.4&&t<14?1:t>17&&t<19?.8:0,handbrake:t>10.5&&t<11.4||t>17&&t<17.5?1:0,kick:Math.abs(t-19.5)<.004?1:0})});
});
for(const [course,kind] of [['mesa','skoda'],['blossom','comet'],['alpine','puma'],['forest','golf']])test(`${course}: loose road, jumps and landings match`,()=>{
  const {player}=compare({course,field:[kind],seconds:60,drive:weave});assert.ok(player.motion.jumps>0||course==='alpine'||kind==='golf','the run should include a jump');
});
for(const kind of ['comet','manta'])for(const course of ['mesa','alpine'])test(`${kind}: Fun loose-road keyboard steering and drift on ${course}`,()=>{
  compare({course,field:[kind],seconds:35,items:false,drive:t=>({throttle:t<7||t>13&&t<27?1:0,brake:t>=7&&t<9||t>29?1:0,steering:t>4&&t<7?.65:t>9&&t<12?-1:t>12&&t<13?1:t>18&&t<21?.7:0,handbrake:t>10&&t<10.3||t>19&&t<19.3?1:0})});
});
// Keyboard-only controller looking ahead along the real circuit. No B-assist or
// telemetry injection: it sends ordinary full-key steering/throttle/brake.
function keyboardRally(t,p,{track}){
  const v=p.car.v,look=10+.42*Math.abs(p.speed);
  const aim=track.pos[track.sToIdx(p.s+look)],dx=aim.x-p.pos.x,dz=aim.z-p.pos.z;
  const error=Math.atan2(Math.sin(Math.atan2(-dx,-dz)-p.yaw),Math.cos(Math.atan2(-dx,-dz)-p.yaw));
  const demand=-2*Math.max(6,Math.abs(p.speed))*Math.sin(error)/Math.max(4,Math.hypot(dx,dz))/Math.max(.25,steerYaw(v,p.speed));
  // 1.0/-1.0 steering with a small dead zone, like a keyboard; keep speed
  // target the same between revisions so the comparison tests cornering.
  const target=track.vSafe[p.idx]*.86;
  return {steering:Math.abs(demand)>.12?Math.sign(demand):0,throttle:p.speed<target-1?1:0,brake:p.speed>target+1?1:0};
}
for(const kind of ['comet','manta'])for(const course of ['blossom','forest','mesa','alpine'])test(`${kind}: keyboard rally circuit ${course}`,()=>{
  const setup={course,field:[kind],seconds:course==='alpine'?420:220,laps:1,items:false,drive:keyboardRally};
  const old=play({...setup,legacyPig:true}),fresh=compare(setup,1e-5);
  const metric=r=>({lap:r.player.lap,best:r.player.best,lat:Math.max(...r.rows.map(row=>Math.abs(row[8]))),hits:r.player.motion.hits,s:r.player.s,speed:r.player.speed,mask:r.player.sectorsMask,length:r.track.length});
  console.log('PIG_KEYBOARD',kind,course,JSON.stringify(metric(old)),'->',JSON.stringify(metric(fresh)));
  assert.ok(fresh.player.best>0,'finish one timed lap');
  assert.ok(fresh.player.best<old.player.best,'faster timed lap with the same keyboard controller');
  assert.ok(fresh.player.motion.hits<=old.player.motion.hits,'no increase in wall impacts');
});
for(const [difficulty,course] of [['Easy','lake'],['Normal','city'],['Hard','orbit'],['Expert','mesa']])test(`eight cars race the same on ${course}, ${difficulty}, with items and powers`,()=>{
  const field=['mclaren','manta','ferrari','duck','skoda','golf','comet','pelican'];
  const {player,ais}=compare({course,field,difficulty,seconds:75,drive:(t,p,world)=>({...weave(t,p,world),use:Math.abs(t%9-4)<.004?1:0,power:Math.abs(t%7-3)<.004?1:0})},1e-5);
  assert.ok([player,...ais].some(p=>p.item.hits>0||p.special.hits>0),'someone should be hit');
});
test('self driving, laps, best laps and the finish match',()=>{
  const {G,player}=compare({course:'lake',field:['mclaren','polo','polo2009'],difficulty:'Hard',laps:2,seconds:150,assist:true,items:false,drive:()=>({})});
  assert.equal(G.mode,'finished');assert.ok(player.best>30&&player.totalTime>player.best);
});
test('item and power tables match',()=>{
  const text=execFileSync('sh',['-c',`sed -n '/SpecOf(ItemId id)/,/^}/p;/PowerOf(Kind kind)/,/^}/p' '${new URL('../Source/OctaneNative/Race/Racer.h',import.meta.url).pathname}'`],{encoding:'utf8'});
  for(const spec of Object.values(ITEMS))assert.ok(text.includes(`{"${spec.name}",${spec.reload},${spec.seconds??0},${spec.power??0},${spec.reach??0},`),spec.name);
  for(const kind of cars)assert.ok(text.includes(`"${SPECIALS[kind].name}",${SPECIALS[kind].range??0},${SPECIALS[kind].count??0},${SPECIALS[kind].reload},`),SPECIALS[kind].name);
});

test('rigid contact with a Simcade car matches',()=>{
  let seed=7;const random=(a,b)=>{seed=(seed*16807)%2147483647;return a+(b-a)*seed/2147483647;},flat=v=>[v.x,v.y,v.z].join(' ');
  const state=(z,speed)=>{
    const quaternion=new T.Quaternion().setFromEuler(new T.Euler(random(-.05,.05),random(-.5,.5),random(-.05,.05),'YXZ')),position={x:random(-1.2,1.2),y:random(0,.2),z:z+random(-1.5,1.5)},linearVelocity={x:random(-3,3),y:random(-1,1),z:-speed},angularVelocity={x:random(-.4,.4),y:random(-1,1),z:random(-.4,.4)};return {quaternion,position,linearVelocity,angularVelocity};
  };
  const body=(s,mass)=>({rigidBody:{massKg:mass,inertiaLocal:{x:mass*1.9,y:mass*2.1,z:mass*.5}},chassis:{comPosition:{x:s.position.x,y:s.position.y+.4,z:s.position.z}}});
  const size={width:1.9,height:1.2,length:4.6},text=[],expected=[];
  for(let i=0;i<400;i++){
    const row=[];const make=(z,speed,mass)=>{
      const now=state(z,speed),before={...now,position:{x:now.position.x-now.linearVelocity.x*DT,y:now.position.y-now.linearVelocity.y*DT,z:now.position.z-now.linearVelocity.z*DT}},t=body(now,mass);let push=null;
      for(const s of [before,now])row.push([flat(s.position),s.quaternion.x,s.quaternion.y,s.quaternion.z,s.quaternion.w,flat(s.linearVelocity),flat(s.angularVelocity),flat(t.chassis.comPosition),mass,flat(t.rigidBody.inertiaLocal),size.width,size.height,size.length].join(' '));
      return {previousState:before,dimensions:size,driver:{getState:()=>now,getTelemetry:()=>t,applyImpulse:p=>{push=p;}},get push(){return push;}};
    };
    const a=make(0,random(20,70),798),b=make(-4.2,random(5,40),1300),hit=resolveVehiclePair(a,b);text.push(row.join(' '));
    expected.push(hit?[1,...hit.normal.toArray(),...hit.point.toArray(),...a.push.impulse.toArray(),hit.impactSpeed,Math.hypot(a.push.correction.x,a.push.correction.y,a.push.correction.z)*(798+1300)/1300]:null);
  }
  const lines=run(contact,`${text.length}\n${text.join('\n')}`).map(l=>l.split(' ').map(Number));assert.ok(expected.filter(Boolean).length>150);
  for(const [i,row] of expected.entries()){if(!row){assert.equal(lines[i][0],0);continue;}for(const [k,value] of row.entries())assert.ok(Math.abs(lines[i][k]-value)<=1e-6*Math.max(1,Math.abs(value)),`contact ${i}, value ${k}: native ${lines[i][k]}, web ${value}`);}
});

// The start behind the line, real barriers, item boxes and a Simcade player only exist natively.
const baked=new URL('../Content/Generated/Data/',import.meta.url).pathname,course=build('race_course_test');
for(const key of readdirSync(baked).filter(k=>existsSync(join(baked,k,'Circuit.bin'))))test(`whole races work on the baked circuit ${key}`,()=>{execFileSync(course,[join(baked,key,'Circuit.bin'),key],{encoding:'utf8'});});
