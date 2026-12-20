import * as THREE from 'three';
import { clamp, lerp, angleLerp } from '../shared/math.js';
import { power, steeringGrip } from './abilities.mjs';
import { recover, crest, vertical, contact, newImpact, impact } from './race-dynamics.mjs';
import { accelerate, steerYaw, driftStep, DRIFT_MIN_SPEED } from './vehicle-physics.mjs';
import { nextNote } from '../tracks/courses.mjs';
import { engineRev, gearFor, updateShift } from '../vehicles/instruments.js';

export function resetDrift(player) {
  player.skid={angle:0,rate:0,lock:0,lateral:0};
  player.kick=player.driftDistance=0;
  player.car?.chassis.rotation.set(0,0,0);
}

export function createSimulation({
  G, player, ais, track, CFG, playerV, level, keys, gravel,
  itemSystem, tireMarks, particles, AudioSys, mapPts, finishRace, showToast
}) {
  const { locateIdx, sToIdx, trackPose } = track;
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
  function onPlayerLap() {
    if (G.mode !== "racing") return;
    const lapTime = G.time - player.lapStart;
    player.lapStart = G.time;
    player.lap++;
    if (lapTime > 5 && lapTime < 900) {
      player.lapTimes.push(lapTime);
      if (!player.best || lapTime < player.best) player.best = lapTime;
    }
    if (player.lap >= CFG.laps) finishRace();
    else if (player.lap === CFG.laps - 1) showToast('FINAL LAP!', 1800);
    else showToast('LAP ' + (player.lap + 1) + '/' + CFG.laps, 1400);
  }

  function onAiLap(ai) {
    if (ai.finished) return;
    const lapTime = G.time - ai.lapStart;
    ai.lapStart = G.time;
    ai.lap++;
    if (lapTime > 5 && lapTime < 900) {
      if (!ai.best || lapTime < ai.best) ai.best = lapTime;
    }
    if (ai.lap === CFG.laps) {
      ai.finished = true;
      ai.totalTime = G.time;
    }
  }

  function updatePlayer(dt) {
    const P = player,d=P.motion;
    recover(d,dt);
    const oldSpeed=P.speed;
    let throttle = 0, brake = 0, steerT = 0;
    const auto = G.assist || G.mode === 'finished';

    if (G.mode === 'racing' || G.mode === 'finished') {
      if (auto) {
        // Follow a point on the centre line. A fixed heading preview made
        // slow cars turn too early on the narrow gravel switchbacks.
        const lookDistance=clamp(7+.53*Math.abs(P.speed),10,41);
        const aim=track.pos[sToIdx(P.s+lookDistance)];
        const dx=aim.x-P.pos.x,dz=aim.z-P.pos.z;
        const error=Math.atan2(-dx,-dz)-P.yaw;
        const yawRate=Math.max(.78,steerYaw(playerV,P.speed));
        const turnRate=2*Math.max(7,Math.abs(P.speed))*Math.sin(error)/Math.max(4,Math.hypot(dx,dz));
        steerT=clamp(-turnRate/yawRate,-1,1);
        const target = track.vSafe[P.idx] * Math.sqrt(playerV.grip / CFG.alatMax) * (G.mode === 'finished' ? 0.5 : 0.98);
        if (P.speed < target) throttle = 1;
        else brake = clamp((P.speed - target) / 8, 0, 1);
        if (keys.Space) brake = 1;
      } else {
        throttle = (keys.KeyW || keys.ArrowUp) ? 1 : 0;
        brake = (keys.KeyS || keys.ArrowDown) ? 1 : 0;
        const left = (keys.KeyA || keys.ArrowLeft) ? 1 : 0;
        const right = (keys.KeyD || keys.ArrowRight) ? 1 : 0;
        steerT = right - left;
      }
    }

    if(auto && P.drift){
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
      P.speed=accelerate(playerV,P.speed,throttle*power(P)*(1-.38*d.front),brake*(1-.18*d.front),dt,lateralUse,grade);
      if(!auto && gravel && Math.abs(P.lat)>CFG.trackHalfWidth-1.45)P.speed*=Math.exp(-dt*.085);
    } else if(brake && !auto) {
      P.speed = Math.max(-6, P.speed - 4*dt);
    } else {
      P.speed = Math.min(0, P.speed + (throttle ? 5 : .8)*dt);
    }
    const tug=keys.Space || P.kick>0;
    P.kick=auto?0:Math.max(0,P.kick-dt);
    const drifting=!auto && (P.drift!==0 || (tug && steerT && P.speed>=DRIFT_MIN_SPEED));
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
      if (keys.Space && !auto) P.speed *= Math.exp(-1.6*dt);
      const maxYaw = auto ? Math.max(.78,steerYaw(playerV,P.speed)) : steerYaw(playerV,P.speed);
      P.yaw -= P.steer * maxYaw * (1+.35*d.rear) * Math.sign(P.speed) * dt;
      const slipTarget = P.steer * clamp(Math.abs(P.speed) / 45, 0, 1) * ((gravel?3.4:2.0) / playerV.mu);
      P.slide += (slipTarget*(1+d.rear*2.1) - P.slide) * (1 - Math.exp(-dt*(4-2*d.rear)));
    }
    P.yaw+=d.spin*dt;
    d.load+=(clamp((P.speed-oldSpeed)/dt/13,-1,1)-d.load)*(1-Math.exp(-dt*7));
    d.roll+=((d.air?0:P.steer*Math.min(1,Math.abs(P.speed)/23))-d.roll)*(1-Math.exp(-dt*8));
    P.car.setBrakeLights((brake>.05 && P.speed>=0) || keys.Space || P.locked);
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

    syncPlayerMesh(dt,!auto && tug);
  }

  function syncPlayerMesh(dt,handbrake=false) {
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
    P.car.turnWheel(mclaren?-1.9*Math.tanh(steerAngle*4):-wheelInput*1.65,P.shift,handbrake,dt);
    P.car.pedal?.(P.speed,dt,wheelInput,P.yaw+P.drift,P.motion.air,P.shift);
    P.car.pig?.pose(wheelInput,P.motion.load);
    const body=P.car.chassis.rotation;
    const travel=clamp(playerV.roll/.023,.34,1);
    if(!P.car.pose)body.z+= ((.031*P.motion.roll+.024*clamp(P.skid.lateral/9.81,-1,1))*travel-body.z)*(1-Math.exp(-dt*9));
    body.x+= (.022*P.motion.load*travel-.026*P.skid.lock-body.x)*(1-Math.exp(-dt*12));
    P.car.chassis.position.y=P.motion.compression;

    // rpm LEDs
    if (G.mode === 'countdown') {
      P.rev = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) * (0.55 + 0.4 * Math.sin((4-G.countdown) * 9));
    } else {
      P.rev = engineRev(playerV,P.speed);
    }
    P.car.paintInstruments?.(P.speed, P.rev, gear,mapPts,P.idx,gravel?nextNote(track,P.s):null);
  }

  function updateAIs(dt) {
    const L = track.length;
    const traffic=[...ais,player];
    const gap=(a,b)=>((b.s-a.s+1.5*L)%L)-L*.5;
    for (const ai of ais) {
      const d=ai.motion;recover(d,dt);
      const idx = sToIdx(ai.s);
      let target = track.vSafe[idx] * ai.skill * ai.gripFrac;
      const pProg = player.lap * L + player.s;
      const aProg = ai.lap * L + ai.s;
      const band = clamp((pProg - aProg) / 350, -1, 1);
      target *= (1 + 0.04 * band);
      if (ai.finished) target *= 0.55;
      target = Math.min(target, ai.top);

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
      if(!d.air)ai.speed=accelerate(ai.car.v,ai.speed,clamp(err*.65,0,level.throttle)*power(ai)*(1-.38*d.front),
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
        AudioSys.beep(73,.16,.16);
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
      AudioSys.beep(95+Math.min(force*8,180),.088,.16);
    }
  }

  function resolveCollisions(){
    const racers=[player,...ais];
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
        p.speed=clamp(p.speed+localF*impulse,p===player?-4:0,p.car.v.top);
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
    entries.push({ me: true, prog: player.lap * L + player.s });
    entries.sort((x, y) => y.prog - x.prog);
    G.rank = entries.findIndex(e => e.me) + 1;
  }
  return { updatePlayer, syncPlayerMesh, updateAIs, resolveCollisions, updateRanking };
}
