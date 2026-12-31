import {F1_YOKE_LOCK_RAD} from '../vehicles/steering-grip.mjs';
import {balancedTarget,activeDriveProfile} from './arcade-balance.mjs';
import * as THREE from 'three';
import { clamp, lerp, angleLerp } from '../shared/math.js';
import { power, steeringGrip } from './abilities.mjs';
import { dynamics, recover, crest, vertical, contact, newImpact, impact } from './race-dynamics.mjs';
import { accelerate, steerYaw, driftStep, DRIFT_MIN_SPEED } from './vehicle-physics.mjs';
import { nextNote } from '../tracks/courses.mjs';
import { engineRev, gearFor, updateShift } from '../vehicles/instruments.js';
import { createArcadeDriver, resetDrift } from './arcade-driver.js';
import { createSimcadeDriver } from './simcade-driver.mjs';
import { createSnapshotInterpolator } from './simulation-clock.mjs';
import { GAME_SURFACES } from '../tracks/physical-surfaces.mjs';
import { SURFACES } from '../simcade/index.js';
import { createBodyContactProxy } from './body-contact.mjs';
import { createBarrierContactProxy } from './barrier-contact.mjs';
import {polo2009} from '../simcade/presets/polo2009.js';
import {mazda6} from '../simcade/presets/mazda6.js';
import {presetIds,isRallyCar} from './engine-selection.mjs';
import { pumaPhysicsOverrides,rallyArtAlignment,rallySetupForCourse,rallySurfacesForSetup,mclarenPhysicsGeometry,mclarenPhysicsOverrides,mclarenArtAlignment,surfacesForAssistMode } from './simcade-presets.mjs';
import { createSimcadePhysicsVisuals } from '../vehicles/simcade-art.js';
import { createSimcadeInputFilter } from './driving-controls.mjs';
import { resolveVehiclePair } from './obb-contact.mjs';
import { createRescueController } from './rescue.mjs';
import { createSimcadeAutopilot } from './simcade-autopilot.mjs';
import {createRallyAutopilot} from './rally-autopilot.mjs';
import { createSdkRaceProgress } from './sdk-race-progress.mjs';

export { resetDrift } from './arcade-driver.js';

const LOW_GRIP_SURFACES = new Set(['grass','gravel_loose','dirt_mud','snow_ice','snow_packed','snow_loose','ice']);

export function createSimulation({
  G, player, ais, track, CFG, playerV, level, controls, gravel, snow = false, weather = 'clear',
  itemSystem, tireMarks, particles, AudioSys, mapPts, finishRace, showToast, engine = 'arcade', groundQuery, barriers,
  physicsDebug = false, rallySetup, assistMode, assistOverrides, canRecordBest = () => true, networked = false, rules = {balanced:true}, effects = {gameCues:true}
}) {
  const { locateIdx, sToIdx, trackPose } = track;
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  const sdkMode = engine === 'simcade';
  const interpolator = sdkMode ? createSnapshotInterpolator() : null;
  const rally=isRallyCar(player.car.kind);
  const roadPreset=player.car.kind==='polo2009'?polo2009:player.car.kind==='mazda6'?mazda6:null;
  const roadCar=!!roadPreset;
  const setupVariant=roadCar?'stock':rally?(rallySetup??rallySetupForCourse({gravel,snow})):gravel?'gravel':'tarmac';
  const mclarenAxles=sdkMode&&player.car.kind==='mclaren'?mclarenPhysicsGeometry(player.car):null;
  const playerDriver = sdkMode ? createSimcadeDriver({
    presetId: presetIds[player.car.kind],
    setupVariant, assistMode, assistOverrides, raycast: groundQuery,
    customSurfaces:rally?rallySurfacesForSetup(setupVariant,GAME_SURFACES):GAME_SURFACES,
    tuningOverrides:player.car.kind==='puma'?pumaPhysicsOverrides(playerV,setupVariant):mclarenAxles?mclarenPhysicsOverrides(playerV,mclarenAxles):undefined,
    onAnomaly: message => console.warn(message),debug:physicsDebug
  }) : createArcadeDriver(player, stepPlayerMotion);
  const rallyAlignment=sdkMode&&rally?rallyArtAlignment(playerV):null;
  const alignment=sdkMode&&roadCar
    ? {axleMidpointZ:(playerV.wheelFZ+playerV.wheelRZ)/2,referenceClearanceM:roadPreset.chassis.dimensions.nominalClearanceM}
    : rallyAlignment??(mclarenAxles?mclarenArtAlignment(mclarenAxles):null);
  const bodyDimensions=sdkMode?{length:playerV.length,width:playerV.width,
    height:playerV.height-alignment.referenceClearanceM}:null;
  const bodyContact=sdkMode?createBodyContactProxy({...bodyDimensions,raycast:groundQuery}):null;
  const barrierContact=sdkMode?createBarrierContactProxy({...bodyDimensions,track,segments:barriers}):null;
  const physicsVisuals=alignment?createSimcadePhysicsVisuals(player.car,alignment):null;
  const inputFilter=sdkMode?createSimcadeInputFilter(player.car.kind):null;
  let lowGrip=false, inputTelemetry=null;
  const inputSurfaces={...SURFACES,...(rally?rallySurfacesForSetup(setupVariant,GAME_SURFACES):GAME_SURFACES)};
  const sportInputSurfaces=surfacesForAssistMode(inputSurfaces,'sport');
  let aeroRequest=false,aeroMode='Z_MODE';
  const playerContact=sdkMode?{racer:player,driver:playerDriver,dimensions:bodyDimensions}:null;
  let aiContacts=[],mixedContact=null,mixedContactCount=0;
  const sdkFx={landings:0,bodyImpacts:0,barrierImpacts:0,mixedImpacts:0,bottoming:0};
  const rescue=sdkMode?createRescueController():null;
  const sdkProgress=sdkMode?createSdkRaceProgress({length:track.length,sectors:CFG.sectors,sampleSpacing:track.ds}):null;
  const sdkAutopilot=sdkMode?createSimcadeAutopilot({track,kind:player.car.kind,
    wheelbase:playerDriver.getTelemetry().rigidBody.dimensions.wheelbaseM,halfWidth:CFG.trackHalfWidth,snow,gravel,weather}):null;
  const arcadeRally=!sdkMode&&gravel&&rally?createRallyAutopilot({
    track,halfWidth:CFG.trackHalfWidth,snow,arcade:true,maxSpeed:snow?39:46,
    lateralAccel:snow?5.8:7.1,brakingAccel:snow?5.5:6,
    steerFor(p,error,distance){
      const turnRate=2*Math.max(7,Math.abs(p.speed))*Math.sin(error)/Math.max(4,distance);
      const demand=clamp(-turnRate/Math.max(.78,steerYaw(playerV,p.speed)),-1,1);
      const slip=clamp((p.drift||0)/.63,-1,1);
      return clamp((demand-.74*slip)/(1-.52*Math.abs(slip)),-1,1);
    }
  }):null;
  let renderedState=null,arcadeRescuedLap=false;
  function onPlayerLap() {
    if (G.mode !== "racing") return;
    const lapTime = G.time - player.lapStart;
    player.lapStart = G.time;
    player.lap++;
    if (lapTime > 5 && lapTime < 900) {
      player.lapTimes.push(lapTime);
      if (canRecordBest() && !arcadeRescuedLap && (!player.best || lapTime < player.best)) player.best = lapTime;
    }
    arcadeRescuedLap=false;
    if (player.lap >= CFG.laps) finishRace();
    else if (player.lap === CFG.laps - 1) showToast('FINAL LAP!', 1800);
    else showToast('LAP ' + (player.lap + 1) + '/' + CFG.laps, 1400);
  }

  function onAiLap(ai) {
    if(sdkMode&&G.mode==='finished')return;
    if (ai.finished) return;
    const lapTime = G.time - ai.lapStart;
    ai.lapStart = G.time;
    ai.lap++;
    if (lapTime > 5 && lapTime < 900) {
      if (canRecordBest() && (!ai.best || lapTime < ai.best)) ai.best = lapTime;
    }
    if (ai.lap === CFG.laps) {
      ai.finished = true;
      ai.totalTime = G.time;
    }
  }

  function updatePlayer(dt) {
    if(rescue?.waiting){
      const safe=rescue.advance(dt);
      if(safe)restoreSafePose(safe);
      return;
    }
    const P = player;
    let throttle = 0, brake = 0, steerT = 0, autoHandbrake=0, rallySlipTargetDeg;
    const auto = G.assist || G.mode === 'finished';
    const driving = controls.current;
    if(!auto){sdkAutopilot?.reset();arcadeRally?.reset();}

    if (G.mode === 'racing' || G.mode === 'finished') {
      if(auto&&sdkAutopilot){
        const demand=sdkAutopilot(P,ais,G.mode==='finished',{dt,telemetry:inputTelemetry});
        throttle=demand.throttle;
        brake=demand.brake;
        steerT=demand.steering;
        autoHandbrake=demand.handbrake??0;
        rallySlipTargetDeg=demand.rallySlipTargetDeg;
        if(driving.handbrake&&!mclarenAxles)brake=1;
      }else if(auto&&arcadeRally&&G.mode==='racing'){
        const demand=arcadeRally(P,ais,false,{dt});
        ({throttle,brake,steering:steerT,handbrake:autoHandbrake}=demand);
        if(driving.handbrake)brake=1;
      }else if (auto) {
        // Follow a point on the centre line. A fixed heading preview made
        // slow cars turn too early on the narrow gravel switchbacks.
        const lookDistance=clamp(7+.53*Math.abs(P.speed),10,41);
        const aim=track.pos[sToIdx(P.s+lookDistance)];
        const dx=aim.x-P.pos.x,dz=aim.z-P.pos.z;
        const error=Math.atan2(-dx,-dz)-P.yaw;
        const yawRate=Math.max(.78,steerYaw(playerV,P.speed));
        const turnRate=2*Math.max(7,Math.abs(P.speed))*Math.sin(error)/Math.max(4,Math.hypot(dx,dz));
        steerT=clamp(-turnRate/yawRate,-1,1);
        const target = playerV.balance?balancedTarget(track,P.idx,activeDriveProfile(P,playerV),G.mode==='finished'?.5:.98):track.vSafe[P.idx] * Math.sqrt(playerV.grip / CFG.alatMax) * (G.mode === 'finished' ? 0.5 : 0.98);
        if (P.speed < target) throttle = 1;
        else brake = clamp((P.speed - target) / 8, 0, 1);
        if (driving.handbrake && !mclarenAxles) brake = 1;
      } else {
        throttle = driving.throttle;
        brake = driving.brake;
        steerT = driving.steering;
      }
    }

    let input={throttle,brake,steering:steerT,handbrake:mclarenAxles&&controls.sources.handbrake!=='gamepad'?0:Math.max(driving.handbrake,autoHandbrake)};
    if(auto && Number.isFinite(rallySlipTargetDeg) && brake<.18)input.rallySlipTargetDeg=rallySlipTargetDeg;
    if(mclarenAxles){
      // A strong turn or braking cancels the straight-line aero request.
      // Require a new button press to enter X again after an automatic exit.
      if(brake>.08||Math.abs(steerT)>.15||Math.abs(P.drift)>5*Math.PI/180)aeroRequest=false;
      input.aeroRequest=aeroRequest;
    }
    if(inputFilter&&!auto)input=inputFilter.update(input,dt,{speedMps:P.speed,sideslipDeg:P.drift*180/Math.PI,
      sources:controls.sources,revision:controls.revision,lowGrip,mode:inputTelemetry?.assistSettings.mode,
      telemetry:inputTelemetry,surfaces:inputTelemetry?.assistSettings.mode==='sport'?sportInputSurfaces:inputSurfaces});
    else inputFilter?.reset();
    const previousState=sdkMode?playerDriver.getState():null;
    if(playerContact)playerContact.previousState=previousState;
    playerDriver.setInput(input);
    playerDriver.step(dt);
    if(sdkMode){
      const bodyHit=bodyContact.resolve(playerDriver);
      const barrierHit=barrierContact.resolve(playerDriver,previousState);
      const state=playerDriver.getState();
      const telemetry=syncSimcadeState(state);
      for(const [key,hit] of [['bodyImpacts',bodyHit],['barrierImpacts',barrierHit]]){
        if(hit?.impactSpeed>1.05&&newImpact(P.motion,key,G.time)){
          sdkFx[key]++;
          hitFX(P,...hit.point,hit.normal[0],hit.normal[2],Math.min(23,hit.impactSpeed));
        }
      }
      if(telemetry.chassis.speedMps>10&&telemetry.chassis.bottomingIntensity>.45&&newImpact(P.motion,'bottoming',G.time)){
        const wheel=telemetry.wheels.reduce((deepest,w)=>w.bottomingIntensity>deepest.bottomingIntensity?w:deepest);
        if(wheel.isGrounded){
          sdkFx.bottoming++;
          const {x,y,z}=wheel.contactPoint;
          hitFX(P,x,y,z,0,0,telemetry.chassis.bottomingIntensity*4);
        }
      }
      if(previousState.wheels.every(w=>!w.contact)&&state.wheels.some(w=>w.contact)&&previousState.linearVelocity.y < -1){
        const force=-previousState.linearVelocity.y;
        sdkFx.landings++;
        tireMarks?.landSdk(telemetry,force);
        G.shake=Math.max(G.shake,Math.min(.49,force*.048));
        if(effects.gameCues)AudioSys.gameCue?.('hit',Math.min(1,force*.10));
        else AudioSys.beep(73,.16,Math.min(.16,force*.025));
      }
    }
  }

  // Legacy race/UI consumers read a view of actual SDK motion. The driver
  // remains the only SDK motion owner; track/race coordination follows in M7.
  function syncSimcadeState(state) {
    const t=playerDriver.getTelemetry(), P=player;
    inputTelemetry=t;
    if(mclarenAxles){
      const mode=t.aerodynamics.activeMode;
      if(mode==='Z_MODE')aeroRequest=false;
      if(mode!==aeroMode&&G.mode==='racing')showToast(mode==='X_MODE'?'AERO X MODE':'AERO Z MODE',900);
      aeroMode=mode;
    }
    P.pos.copy(state.position);
    const q=new THREE.Quaternion(state.quaternion.x,state.quaternion.y,state.quaternion.z,state.quaternion.w);
    const angles=new THREE.Euler().setFromQuaternion(q,'YXZ');
    P.yaw=angles.y;
    P.speed=t.chassis.forwardSpeedKmh/3.6;
    P.steer=t.input.steering;
    P.skid.angle=t.chassis.sideslipAngleDeg*Math.PI/180;
    lowGrip=t.wheels.filter(w=>w.isGrounded&&LOW_GRIP_SURFACES.has(w.surfaceId)).length>=2;
    P.gear=t.drivetrain.gear;
    P.rev=t.drivetrain.normalizedRpm;
    P.motion.y=P.pos.y;
    P.motion.vy=state.linearVelocity.y;
    P.motion.pitch=angles.x;
    P.motion.air=t.chassis.groundedWheelCount===0;
    P.motion.airTime=t.chassis.airborneTimeSec;
    P.idx=locateIdx(P.pos,P.idx);
    const relative=tmpV3.subVectors(P.pos,track.pos[P.idx]), tangent=track.tan[P.idx];
    P.lat=relative.dot(track.right[P.idx]);
    P.s=(track.cum[P.idx]+(relative.x*tangent.x+relative.z*tangent.z)/Math.max(.8,tangent.x*tangent.x+tangent.z*tangent.z)+track.length)%track.length;
    return t;
  }

  const displayShift={shift:0,shiftTime:0,gear:0};
  function drawSimcade(alpha=1,dt=0) {
    const state=interpolator.sample(alpha);
    if(!state)return;
    renderedState=state;
    const car=player.car;
    physicsVisuals.update(state);
    const t=playerDriver.getTelemetry();
    car.setBrakeLights(t.input.brake>.05 || t.input.handbrake>.05);
    const steer=clamp(t.assists.effectiveSteerDeg/(rallyAlignment?34:22),-1,1);
    if(car.kind==='polo'||car.kind==='skoda')updateShift(displayShift,player.gear,dt);
    const wheelAngle=roadCar?-t.assists.effectiveSteerDeg*Math.PI/180*roadPreset.steering.ratio:-F1_YOKE_LOCK_RAD*steer;
    car.turnWheel(wheelAngle,displayShift.shift,t.input.handbrake>0,dt,t.drivetrain);
    car.paintInstruments?.(t.chassis.speedMps,player.rev,player.gear,mapPts,player.idx,gravel?nextNote(track,player.s):null,t.drivetrain.rpm);
  }

  function resetPlayer(spawn) {
    arcadeRescuedLap=false;
    player.car.resetHands?.();
    displayShift.gear=displayShift.shiftTime=displayShift.shift=0;
    aeroRequest=false;
    aeroMode='Z_MODE';
    sdkAutopilot?.reset();arcadeRally?.reset();
    if(sdkMode){
      aiContacts=ais.map(ai=>({racer:ai,driver:createArcadeDriver(ai,dt=>stepAI(ai,dt),()=>track.yaw[ai.idx]),
        dimensions:{length:ai.car.v.length,width:ai.car.v.width,height:ai.car.v.height}}));
      playerContact.previousState=null;
      mixedContact=null;
      mixedContactCount=0;
      for(const key of Object.keys(sdkFx))sdkFx[key]=0;
      const origin=new THREE.Vector3(spawn.position.x,spawn.position.y+5,spawn.position.z);
      const hit=groundQuery(origin,new THREE.Vector3(0,-1,0),10);
      if(!hit)throw Error('SDK grid spawn has no physical road contact');
      const align=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3().copy(hit.normal));
      const quaternion=align.multiply(spawn.quaternion);
      playerDriver.reset({...spawn,quaternion,surfacePoint:hit.point});
    }else playerDriver.reset(spawn);
    if(sdkMode){
      bodyContact.reset();
      barrierContact.reset();
      inputFilter?.reset();
      player.motion=dynamics();
      resetDrift(player);
      player.slide=player.lateralSpeed=0;
      player.scraping=false;
      const state=playerDriver.getState();
      syncSimcadeState(state);
      rescue.reset(legalPose(state));
      sdkProgress.reset(player.s);
      publishProgress();
      interpolator.reset(state);
      drawSimcade();
    }
  }

  function resetSdkPose(spawn){
    if(!sdkMode)return false;
    aeroRequest=false;
    aeroMode='Z_MODE';
    playerContact.previousState=null;
    mixedContact=null;
    mixedContactCount=0;
    rescue.clearTimers();
    playerDriver.reset(spawn);
    bodyContact.reset();
    barrierContact.reset();
    inputFilter?.reset();
    const state=playerDriver.getState();
    syncSimcadeState(state);
    sdkProgress.relocate(player.s,false);
    publishProgress();
    interpolator.reset(state);
    return true;
  }

  function legalPose(state){
    const point=state.position;
    const hit=groundQuery({x:point.x,y:point.y+3,z:point.z},{x:0,y:-1,z:0},8);
    if(!hit)return null;
    const normal=new THREE.Vector3().copy(hit.normal);
    return {position:{...hit.point},s:player.s,idx:player.idx,normal:normal.toArray()};
  }

  function beginRescue(){
    playerDriver.setInput({});
    sdkAutopilot?.reset();
    inputFilter.reset();
    aeroRequest=false;
    showToast('RECOVERING',1500);
  }

  function requestRescue(){
    if(!sdkMode){
      if(G.mode!=='racing'||player.locked)return false;
      // Same station and lap; no forward teleport or race restart.
      const position=new THREE.Vector3();
      const pose=trackPose(player.s,0,position);
      const quaternion=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,pose.yaw,0,'YXZ'));
      playerDriver.reset({position,quaternion});
      player.idx=sToIdx(player.s);
      player.sPrev=player.s;
      player.lat=0;
      player.wrongWay=false;
      arcadeRescuedLap=true;
      controls.clear();
      syncPlayerMesh(0);
      showToast('RECOVERED — LAP NOT ELIGIBLE FOR BEST TIME',1500);
      return true;
    }
    if(!rescue?.request('manual'))return false;
    beginRescue();
    return true;
  }

  function restoreSafePose(safe){
    const quaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...safe.normal))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),track.yaw[safe.idx]));
    playerDriver.reset({position:safe.position,surfacePoint:safe.position,quaternion});
    bodyContact.reset();
    barrierContact.reset();
    controls.clear();
    inputFilter.reset();
    aeroRequest=false;
    aeroMode='Z_MODE';
    player.motion=dynamics();
    resetDrift(player);
    player.slide=player.lateralSpeed=0;
    player.scraping=false;
    player.wrongWay=false;
    const state=playerDriver.getState();
    syncSimcadeState(state);
    // Only the route position changes. Existing lap and checkpoint counts
    // stay intact, and the next real step starts at the restored location.
    player.sPrev=player.s;
    sdkProgress.relocate(player.s,true);
    publishProgress();
    playerContact.previousState=state;
    interpolator.reset(state);
    showToast('BACK ON TRACK',900);
  }

  function checkRescue(dt,state){
    const telemetry=playerDriver.getTelemetry(),q=state.quaternion;
    const upright=1-2*(q.x*q.x+q.z*q.z);
    const input=telemetry.input;
    const stuck=telemetry.chassis.speedMps<.8&&input.throttle>.35&&input.brake<.1&&input.handbrake<.1;
    const legal=upright>.75&&telemetry.chassis.groundedWheelCount>=3
      &&Math.abs(player.lat)<CFG.trackHalfWidth-playerV.width/2-.35;
    if(rescue.observe(dt,{legalPose:legal&&!stuck?legalPose(state):null,overturned:upright<.35,stuck}))beginRescue();
  }

  function publishProgress(){
    const progress=sdkProgress.status;
    player.raceS=progress.s;
    player.sectorsMask=progress.mask;
    player.sPrev=player.s;
  }

  function updateSdkProgress(state){
    const prior=playerContact.previousState??state;
    const travel=new THREE.Vector3().copy(state.position).distanceTo(prior.position);
    const legal=Math.abs(player.lat)<=CFG.trackHalfWidth&&Math.abs(player.pos.y-track.pos[player.idx].y)<3;
    const event=sdkProgress.observe({s:player.s,legal,travel,hasLap:player.lap>0});
    publishProgress();
    const tangent=track.tan[player.idx],velocity=state.linearVelocity;
    const speed=Math.hypot(velocity.x,velocity.z);
    player.wrongWay=speed>5&&(velocity.x*tangent.x+velocity.z*tangent.z)<-.25*speed;
    if(event==='lap')onPlayerLap();
    else if(event==='reverse'&&player.lap>0)player.lap--;
  }

  function stepPlayerMotion(dt, input) {
    const P = player,d=P.motion;
    recover(d,dt);
    const oldSpeed=P.speed;
    const { throttle, brake, steering: steerT, handbrake } = input;
    const auto = G.assist || G.mode === 'finished';

    const autoDrift=Boolean(arcadeRally&&G.assist&&G.mode==='racing');
    if(auto && !autoDrift && P.drift){
      P.yaw+=P.drift;
      resetDrift(player);
    }
    const steering=clamp(steerT*steeringGrip(P)*(1-.44*d.front)+d.pull,-1,1);
    P.steer += (steering - P.steer) * (1 - Math.exp(-dt * playerV.steer));
    const lateralUse = Math.abs(P.steer) * clamp(Math.abs(P.speed) / 32,0,1);
    if(d.air){
      P.speed*=Math.exp(-.004*dt);
    }else if (P.speed >= 0 && !(brake && P.speed < .40 && !auto)) {
      const grade=track.tan[P.idx].y*Math.cos(P.yaw-track.yaw[P.idx]);
      P.speed=accelerate(activeDriveProfile(P,playerV),P.speed,throttle*power(P)*(1-.38*d.front),brake*(1-.18*d.front),dt,lateralUse,grade);
      if(!auto && gravel && Math.abs(P.lat)>CFG.trackHalfWidth-1.45)P.speed*=Math.exp(-dt*.085);
    } else if(brake && !auto) {
      P.speed = Math.max(-6, P.speed - 4*dt);
    } else {
      P.speed = Math.min(0, P.speed + (throttle ? 5 : .8)*dt);
    }
    const tug=handbrake || P.kick>0;
    P.kick=auto?0:Math.max(0,P.kick-dt);
    const drifting=(!auto||autoDrift) && (P.drift!==0 || (tug && steerT && P.speed>=DRIFT_MIN_SPEED));
    if(d.air){
      // Tires have no steering authority off the ground.
      P.kick=0;
    }else if(drifting){
      const travel=P.yaw+P.drift;
      const state=driftStep(playerV,P.speed,P.skid,P.steer,steerT,throttle,tug,dt);
      P.skid=state;
      P.yaw=travel-state.arc-P.drift;
      P.speed=state.speed;
      P.slide=0;
    }else{
      P.skid.lock=P.skid.lateral=0;
      if (handbrake && !auto) P.speed *= Math.exp(-1.6*dt);
      const maxYaw = auto ? Math.max(.78,steerYaw(activeDriveProfile(P,playerV),P.speed)) : steerYaw(activeDriveProfile(P,playerV),P.speed);
      P.yaw -= P.steer * maxYaw * (1+.35*d.rear) * Math.sign(P.speed) * dt;
      const slipTarget = P.steer * clamp(Math.abs(P.speed) / 45, 0, 1) * ((gravel?3.4:2.0) / playerV.mu);
      P.slide += (slipTarget*(1+d.rear*2.1) - P.slide) * (1 - Math.exp(-dt*(4-2*d.rear)));
    }
    P.yaw+=d.spin*dt;
    d.load+=(clamp((P.speed-oldSpeed)/dt/13,-1,1)-d.load)*(1-Math.exp(-dt*7));
    d.roll+=((d.air?0:P.steer*Math.min(1,Math.abs(P.speed)/23))-d.roll)*(1-Math.exp(-dt*8));
    P.car.setBrakeLights((brake>.05 && P.speed>=0) || handbrake || P.locked);
    const travelYaw=P.yaw+P.drift;
    const fwd = tmpV.set(-Math.sin(travelYaw), 0, -Math.cos(travelYaw));
    const rgt = tmpV2.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    P.pos.addScaledVector(fwd, P.speed * dt);
    P.pos.addScaledVector(rgt, (P.slide*.6+d.side)*dt);

    // Project onto the horizontal track frame before applying suspension.
    P.idx = locateIdx(P.pos, P.idx);
    const c = track.pos[P.idx], r = track.right[P.idx], t = track.tan[P.idx];
    let rel = tmpV3.subVectors(P.pos, c);
    let lat = rel.dot(r);

    if (Math.abs(lat) > CFG.wallLimit) {
      const over = Math.abs(lat) - CFG.wallLimit;
      P.pos.addScaledVector(r, -Math.sign(lat) * over);

      P.speed *= (1 - 2.0 * dt);
      const targetYaw = track.yaw[P.idx] + (P.speed < 0 ? Math.PI : 0);
      P.yaw = angleLerp(P.yaw+P.drift, targetYaw, 1 - Math.exp(-5 * dt));
      resetDrift(player);
      P.slide *= 0.5;
      G.shake = Math.max(G.shake, 0.3);
      const sign=Math.sign(lat);
      const outward=sign*(fwd.x*r.x+fwd.z*r.z);
      const severity=Math.abs(P.speed)*(.105+Math.abs(outward)*.86);
      if(Math.abs(P.speed)>4 && newImpact(d,sign>0?"right":"left",G.time)&&!itemSystem.skills.block(P)){
        const end=outward>.06?1:outward<-.06?-1:0;
        impact(d,end,sign,-end*severity*.16,-sign*severity*.26,severity);
        P.speed*=1-Math.min(.36,Math.abs(outward)*.43);
        const along=end*playerV.base*.5;
        hitFX(P,P.pos.x+r.x*sign*playerV.wheelX+fwd.x*along,
          P.pos.y+.24,P.pos.z+r.z*sign*playerV.wheelX+fwd.z*along,r.x*sign,r.z*sign,severity);
      }
      P.scraping = true;
    } else {
      P.scraping = false;
    }
    P.lat = clamp(lat, -CFG.wallLimit, CFG.wallLimit);
    if (Math.abs(lat) > CFG.trackHalfWidth - 1.4 && Math.abs(lat) <= CFG.wallLimit &&
        !d.air && P.speed > 22 && Math.random() < 0.6) {
      particles.spawnFx(
        P.pos.x + (Math.random() - 0.5) * 2, P.pos.y + 0.2, P.pos.z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2,
        0.75, 0.72, 0.62, 0.3
      );
    }

    // progress + lap logic
    const L = track.length;
    rel = tmpV3.subVectors(P.pos, c);
    let newS=(track.cum[P.idx]+(rel.x*t.x+rel.z*t.z)/Math.max(.8,t.x*t.x+t.z*t.z))%L;
    if (newS < 0) newS += L;
    const dS = newS - P.sPrev;
    if (dS < -L / 2) { // crossed the line forwards
      if (P.sectorsMask === (1 << CFG.sectors) - 1) onPlayerLap();
      P.sectorsMask = 0;
    } else if (dS > L / 2) { // crossed it backwards
      if (P.lap > 0) { P.lap--; P.sectorsMask = 0; }
    }
    P.sectorsMask |= 1 << Math.floor(newS / L * CFG.sectors);
    P.sPrev = newS;
    P.s = newS;
    ride(P,dt);

    // wrong way check
    P.wrongWay = false;
    if (G.mode === 'racing' && P.speed > 5) {
      const fwdDot = fwd.x * t.x + fwd.z * t.z;
      P.wrongWay = fwdDot < -0.25;
    }

    syncPlayerMesh(dt,(!auto||autoDrift) && tug);
  }

  function syncPlayerMesh(dt,handbrake=false) {
    if(sdkMode){drawSimcade(1,dt);return;}
    const P = player;
    const grp = P.car.group;
    grp.position.copy(P.pos);
    grp.rotation.order = 'YXZ';
    // Lakeside has a flat cross section. Let the McLaren's suspension
    // roll the body while both contact patches stay against the road.
    const mclaren=P.car.kind==='mclaren';
    grp.rotation.set(P.motion.pitch,P.yaw,mclaren?0:track.bank[P.idx]*.35-P.slide*.012);
    // Caster pulls the fronts toward the path of travel as the tail slides.
    const wheelInput=clamp(P.steer*(1-Math.abs(P.drift)) - P.drift*1.82,-1,1);
    let steerAngle=wheelInput*.45;
    if(mclaren){
      // Draw the angle for this turn radius. Full input at racing speed
      // needs much less lock than the same input in a parking lot.
      const speed=Math.abs(P.speed);
      const lock=speed<3?playerV.angle:Math.atan(playerV.base*steerYaw(playerV,speed)/speed);
      steerAngle=wheelInput*Math.min(playerV.angle,lock+.042+Math.abs(P.drift)*.5);
    }
    for(const p of P.car.steerPivots)p.rotation.y=-steerAngle;
    for(const w of P.car.spinners){
      const yawRate=P.skid.rate+P.skid.lateral/Math.max(1,P.speed);
      const rolling=P.speed*Math.cos(P.drift)-yawRate*w.parent.position.x;
      w.rotation.x-=rolling*(w.userData.front?1:1-P.skid.lock)/w.userData.radius*dt;
    }
    const gear=P.speed<-.5?-1:gearFor(playerV,P.speed);
    updateShift(P,gear,dt);
    P.car.turnWheel(mclaren?-1.9*Math.tanh(steerAngle*4):-wheelInput*F1_YOKE_LOCK_RAD,P.shift,handbrake,dt,{gear});
    P.car.pedal?.(P.speed,dt,wheelInput,P.yaw+P.drift,P.motion.air,P.shift);
    P.car.pig?.pose(wheelInput,P.motion.load);
    const body=P.car.chassis.rotation;
    const travel=clamp(playerV.roll/.023,.34,1);
    if(!P.car.pose)body.z+= ((.031*P.motion.roll+.024*clamp(P.skid.lateral/9.81,-1,1))*travel-body.z)*(1-Math.exp(-dt*9));
    body.x+= (.022*P.motion.load*travel-.026*P.skid.lock-body.x)*(1-Math.exp(-dt*12));
    P.car.chassis.position.y=P.motion.compression;

    // rpm LEDs
    if (G.mode === 'countdown') {
      P.rev = controls.current.throttle * (0.55 + 0.4 * Math.sin((4-G.countdown) * 9));
    } else {
      P.rev = engineRev(playerV,P.speed);
    }
    P.car.paintInstruments?.(P.speed, P.rev, gear,mapPts,P.idx,gravel?nextNote(track,P.s):null);
  }

  function updateAIs(dt){
    if(sdkMode){
      for(const record of aiContacts){
        record.previousState=record.driver.getState();
        record.driver.step(dt);
      }
    }else for(const ai of ais)stepAI(ai,dt);
  }

  function stepAI(ai,dt) {
    const L = track.length;
    const traffic=[...ais,player];
    const gap=(a,b)=>((b.s-a.s+1.5*L)%L)-L*.5;
      const d=ai.motion;recover(d,dt);
      const idx = sToIdx(ai.s);
      const drive=activeDriveProfile(ai,ai.car.v);
      let target = drive.balance?balancedTarget(track,idx,drive,ai.skill):track.vSafe[idx] * ai.skill * ai.gripFrac;
      const pProg = player.lap * L + player.s;
      const aProg = ai.lap * L + ai.s;
      const band = clamp((pProg - aProg) / 350, -1, 1);
      if(!drive.balance)target *= (1 + 0.04 * band);
      if (ai.finished) target *= 0.55;
      target = Math.min(target, drive.balance?drive.top:ai.top);

      // Look further ahead when closing quickly. Commit to a passing side
      // until the rear bumper clears the slower car, including across lap zero.
      const edge=CFG.trackHalfWidth-1.48;
      let lane=ai.latBase+Math.sin(G.time*.5+ai.phase)*.7;
      if(ai.passTarget){
        const ahead=gap(ai,ai.passTarget);
        if(ahead < -9 || ahead>46)ai.passTarget=null;
      }
      if(!ai.passTarget){
        let nearest=Infinity;
        for(const other of traffic){
          if(other===ai)continue;
          const ahead=gap(ai,other);
          const look=14+clamp((ai.speed-other.speed)*1.4,0,28);
          if(ahead>0 && ahead<look && ahead<nearest && Math.abs(other.lat-lane)<2.72){
            nearest=ahead;ai.passTarget=other;
          }
        }
        if(ai.passTarget){
          const other=ai.passTarget;
          const free=side=>{
            const x=other.lat+side*2.95;
            if(Math.abs(x)>edge)return -100;
            let score=-Math.abs(x-ai.lat)*.45;
            for(const rival of traffic){
              if(rival===ai||rival===other)continue;
              const delta=gap(ai,rival);
              if(delta>-8 && delta<nearest+7 && Math.abs(rival.lat-x)<2.55)score-=10;
            }
            return score;
          };
          ai.passSide=free(1)>free(-1)?1:-1;
        }
      }
      if(ai.passTarget){
        const other=ai.passTarget;
        const ahead=gap(ai,other);
        if(ai.passSide*other.lat+2.9>edge+.24 && ahead>8)ai.passSide*=-1;
        lane=other.lat+ai.passSide*2.96;
        const limit=other.car.kind==='truck'||ai.car.kind==='truck'?8:5.6;
        if(ahead>0 && Math.abs(ai.lat-other.lat)<2.3 && ahead<limit+Math.max(0,ai.speed-other.speed)*.72){
          target=Math.min(target,Math.max(0,other.speed)+Math.max(0,ahead-limit)*.6);
        }
      }
      const latT=clamp(lane,-edge,edge);
      const err = target - ai.speed;
      const braking=clamp(-err*.32,0,1);
      ai.car.setBrakeLights(braking>.05);
      if(!d.air)ai.speed=accelerate(drive,ai.speed,clamp(err*.65,0,level.throttle)*power(ai)*(1-.38*d.front),
        braking*(1-.18*d.front),dt,0,track.tan[idx].y);
      if (ai.speed < 0) ai.speed = 0;
      ai.s += ai.speed * dt;
      while (ai.s >= L) { ai.s -= L; onAiLap(ai); }

      const wasLat=ai.lat;
      if(!d.air){
        const lateralLimit=steeringGrip(ai)*Math.min(5.2,ai.speed*.42);
        ai.lateralSpeed=clamp((latT-ai.lat)*level.reaction*(1-.35*d.rear)+d.pull*ai.speed*.65,-lateralLimit,lateralLimit);
      }
      ai.lat=clamp(wasLat+(ai.lateralSpeed+d.side)*dt,-CFG.wallLimit,CFG.wallLimit);

      const i2 = sToIdx(ai.s);
      ai.idx = i2;
      const ang = trackPose(ai.s, ai.lat, ai.pos);
      ai.yaw=ang.yaw-clamp((latT-ai.lat)*.04,-.08,.08)+d.spin*.22;
      ride(ai,dt);

      const grp = ai.car.group;
      grp.position.copy(ai.pos);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(d.pitch,ai.yaw,ang.roll);
      grp.position.y+=d.compression*.48;
      const steerVis = clamp((latT - ai.lat) * 0.15, -0.4, 0.4);

      ai.car.pig?.pose(steerVis,d.compression);
      for (const p of ai.car.steerPivots) p.rotation.y = -steerVis;
      ai.car.pedal?.(ai.speed,dt,steerVis,ai.yaw,d.air);
      for (const w of ai.car.spinners) w.rotation.x -= ai.speed / w.userData.radius * dt;
  }

  // The deck and tires use the same sampled heights. The analytic slope
  // sets launch velocity without a step at a mesh seam.
  function ride(p,dt){
    const d=p.motion;
    const f=p.s/track.ds,i=Math.floor(f)%track.N,j=(i+1)%track.N;
    let road=lerp(track.baseHeight[i],track.baseHeight[j],f-Math.floor(f));
    let grade=(track.baseHeight[j]-track.baseHeight[i])/track.ds,curvature=0;
    for(const [index,rise,half] of track.jumps){
      const offset=p.s-index*track.ds;
      if(Math.abs(offset)>=half)continue;
      const shape=crest(offset,rise,half);
      road+=shape.height;grade+=shape.grade;curvature=shape.curvature;
    }
    const along=Math.cos(p.yaw+(p.drift||0)-track.yaw[p.idx]);
    const landing=vertical(d,road,grade*along,curvature*along*along,p.speed,dt);
    p.pos.y=d.y;
    if(landing>1){
      p.speed*=1-Math.min(.087,landing*.006);
      tireMarks?.land(p,landing);
      if(p===player){
        G.shake=Math.max(G.shake,Math.min(.49,landing*.048));
        if(effects.gameCues)AudioSys.gameCue?.('hit',.65);
        else AudioSys.beep(73,.16,.16);
      }
    }
    for(const pad of p.car.pads)pad.visible=d.clearance<.065;
  }

  function hitFX(a,x,y,z,nx,nz,force){
    const count=Math.min(76,8+Math.floor(force*5.1));
    for(let i=0;i<count;i++){
      // Hot fragments skim along the panel. A few fan out across the road.
      const across=.3+Math.random()**2*Math.min(force+2,17);
      const drag=Math.random()*.68-.12;
      particles.spawnFx(x,y+Math.random()*.22,z,
        (Math.random()-.5)*8-nx*across-Math.sin(a.yaw)*a.speed*drag,
        1.2+Math.random()*Math.min(8.5,force*.56+1.6),(Math.random()-.5)*8-nz*across-Math.cos(a.yaw)*a.speed*drag,
        1.9,.19+Math.random()*.64,.037,.14+Math.random()*.35);
    }
    if(a===player){
      G.shake=Math.max(G.shake,Math.min(.65,.08+force*.032));
      if(effects.gameCues)AudioSys.gameCue?.('hit',Math.min(1.1,.35+force*.075));
      else AudioSys.beep(95+Math.min(force*8,180),.088,.16);
    }
  }

  function syncArcadeContact(record){
    const ai=record.racer,L=track.length;
    ai.idx=locateIdx(ai.pos,ai.idx);
    const relative=tmpV3.subVectors(ai.pos,track.pos[ai.idx]),right=track.right[ai.idx],tangent=track.tan[ai.idx];
    const lateral=relative.dot(right);
    ai.lat=clamp(lateral,-CFG.wallLimit,CFG.wallLimit);
    ai.pos.addScaledVector(right,ai.lat-lateral);
    const s=track.cum[ai.idx]+(relative.x*tangent.x+relative.z*tangent.z)/Math.max(.8,tangent.x*tangent.x+tangent.z*tangent.z);
    const progress=(s-ai.s+L*1.5)%L-L*.5;
    ai.s=clamp(ai.s+progress,0,L-.001);
    if(ai.motion.air)ai.motion.y=ai.pos.y;
    ai.car.group.position.copy(ai.pos);
    ai.car.group.position.y+=ai.motion.compression*.48;
  }

  function resolveMixedCollisions(dt){
    const racers=networked?[]:rescue.waiting?aiContacts:[playerContact,...aiContacts];
    for(let i=0;i<racers.length;i++)for(let j=i+1;j<racers.length;j++){
      const a=racers[i],b=racers[j];
      const p=a.racer.pos,q=b.racer.pos;
      const aRadius=Math.hypot(a.dimensions.width,a.dimensions.height,a.dimensions.length)/2+a.dimensions.height/2;
      const bRadius=Math.hypot(b.dimensions.width,b.dimensions.height,b.dimensions.length)/2+b.dimensions.height/2;
      const travel=p.distanceTo(a.previousState?.position??p)+q.distanceTo(b.previousState?.position??q);
      if(p.distanceToSquared(q)>(aRadius+bRadius+travel)**2)continue;
      const contact=resolveVehiclePair(a,b);
      if(!contact)continue;
      if(a===playerContact){
        syncSimcadeState(playerDriver.getState());
        if(contact.impulse.lengthSq()>0){
          mixedContactCount++;
          mixedContact={rival:b.racer.car.kind,impactSpeed:contact.impactSpeed,impulse:contact.impulse.toArray(),
            beforeA:contact.stateA.linearVelocity,beforeB:contact.stateB.linearVelocity,
            afterA:playerDriver.getState().linearVelocity,afterB:b.driver.getState().linearVelocity};
        }
      }else syncArcadeContact(a);
      syncArcadeContact(b);
      const severity=Math.min(23,contact.impactSpeed);
      if(severity>1.05&&newImpact(a.racer.motion,j,G.time)){
        if(a===playerContact)sdkFx.mixedImpacts++;
        hitFX(a.racer,contact.point.x,contact.point.y,contact.point.z,contact.normal.x,contact.normal.z,severity);
      }
    }
    const state=playerDriver.getState();
    if(!rescue.waiting&&G.mode==='racing'){
      checkRescue(dt,state);
      if(!rescue.waiting)updateSdkProgress(state);
    }
    interpolator.push(state);
  }

  function resolveCollisions(dt){
    if(sdkMode){resolveMixedCollisions(dt);return;}
    const racers=networked?[]:[player,...ais];
    for(let i=0;i<racers.length;i++)for(let j=i+1;j<racers.length;j++){
      const a=racers[i],b=racers[j];
      if(a.pos.distanceToSquared(b.pos)>105)continue;
      const c=contact(a,b);
      if(!c)continue;
      const severity=Math.min(23,c.closing+.17*c.rub);
      const fresh=severity>1.05 && newImpact(a.motion,j,G.time);
      function push(p,share,point){
        const localF=-Math.sin(p.yaw)*c.nx-Math.cos(p.yaw)*c.nz;
        const localR=Math.cos(p.yaw)*c.nx-Math.sin(p.yaw)*c.nz;
        const separation=share*(c.depth+.008);
        const r=track.right[p.idx],t=track.tan[p.idx];
        const oldLat=p.lat;
        p.lat=clamp(oldLat+separation*(r.x*c.nx+r.z*c.nz),-CFG.wallLimit,CFG.wallLimit);
        const forward=separation*(t.x*c.nx+t.z*c.nz);
        // Keep lap crossings in the normal progress update.
        if(p!==player)p.s=clamp(p.s+forward,0,track.length-.001);
        p.pos.addScaledVector(r,p.lat-oldLat);
        p.pos.x+=t.x*forward;p.pos.z+=t.z*forward;
        const impulse=share*Math.min(43,c.closing*1.12);
        p.speed=clamp(p.speed+localF*impulse,p===player?-4:0,rules.balanced?Math.max(p.speed,activeDriveProfile(p,p.car.v).top):p.car.v.top);
        if(fresh&&!itemSystem.skills.block(p)){
          impact(p.motion,point.along,point.across,impulse*localF,impulse*localR,
            severity*clamp(Math.abs(share)*2,.32,1.55));
          p.speed*=1-Math.min(.055,.002*c.rub);
        }
        p.car.group.position.copy(p.pos);
      }
      push(a,-c.share,c.a);push(b,1-c.share,c.b);
      if(fresh)hitFX(a,c.x,Math.max(a.pos.y,b.pos.y)+.32,c.z,c.nx,c.nz,severity);
    }
  }

  function updateRanking() {
    const L = track.length;
    const entries = ais.map(a => ({ me: false, prog: a.lap * L + a.s }));
    entries.push({ me: true, prog: player.lap * L + (sdkMode?player.raceS:player.s) });
    entries.sort((x, y) => y.prog - x.prog);
    G.rank = entries.findIndex(e => e.me) + 1;
  }

  function debugSnapshot(){
    if(!sdkMode||!physicsDebug)return null;
    const state=playerDriver.getState();
    return {state,telemetry:playerDriver.getTelemetry(),diagnostics:playerDriver.getDiagnostics(),
      bodyPoints:bodyContact.worldPoints(state),bodyContact:bodyContact.lastContact,
      barrierContact:barrierContact.lastContact,rayStats:groundQuery.stats()};
  }
  return { playerDriver, resetPlayer, resetSdkPose, updatePlayer, syncPlayerMesh, updateAIs, resolveCollisions, updateRanking,
    toggleAero(){if(mclarenAxles)aeroRequest=!aeroRequest;},
    requestRescue,
    get sdkFx(){return sdkMode?{...sdkFx}:null;},
    get rescueStatus(){return rescue?.status??null;},
    drawInterpolated(alpha,dt){if(sdkMode)drawSimcade(alpha,dt);},
    get renderedState(){return renderedState;},
    clearInterpolation(){if(sdkMode)interpolator.reset(playerDriver.getState());},
    groundRayStats(){return groundQuery?.stats?.();},
    get bodyContact(){return bodyContact?.lastContact??null;},
    get barrierContact(){return barrierContact?.lastContact??null;},
    get barrierHitCount(){return barrierContact?.hitCount??0;},
    get mixedContact(){return mixedContact;},
    get mixedContactCount(){return mixedContactCount;},
    probeGround(origin,direction,distance){return groundQuery?.(origin,direction,distance)??null;},debugSnapshot };
}
