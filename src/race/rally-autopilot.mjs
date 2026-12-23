const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const angle=(n)=>Math.atan2(Math.sin(n),Math.cos(n));

// A drift is an intentional, short maneuver, not a new vehicle physics mode.
// The normal driver remains responsible for the forces, wheel slip and pose.
export function createRallyAutopilot({track,halfWidth,snow,maxSpeed,lateralAccel,brakingAccel,steerFor,arcade=false,wrc=false,driftEntryPeak=.014}){
  let phase='grip',elapsed=0,side=0,lastEntry=null,lastExit=null;
  const ahead=(a,b)=>(b-a+track.length*1.5)%track.length-track.length*.5;
  function reset(){phase='grip';elapsed=0;side=0;lastEntry=lastExit=null;}
  // Integrate the same-sign portion of the sampled bend to its exit. A
  // hairpin and a short kink therefore have different drift horizons.
  function remainingBend(index,direction){
    let distance=0,turn=0,peak=0;
    for(let n=0;n<Math.min(track.N,Math.ceil(180/track.ds));n++){
      const k=track.kSmooth[(index+n)%track.N];
      if(-Math.sign(k)!==direction||Math.abs(k)<.0048)break;
      distance+=track.ds;turn+=Math.abs(k)*track.ds;peak=Math.max(peak,Math.abs(k));
    }
    return {distance,turn,peak};
  }
  function drive(player,traffic,finished=false,{dt=1/120,telemetry}={}){
    const speed=Math.max(0,player.speed);
    const mismatchedSnow=snow&&telemetry&&telemetry.setupVariant!=='snow';
    const aggressive=wrc&&!mismatchedSnow;
    const look=6+speed*(snow?.36:.42);
    const aimIndex=track.sToIdx(player.s+look),aim=track.pos[aimIndex],right=track.right?.[aimIndex];
    // A small inside apex offset (in metres) leaves room for the slide.
    // Approach from the outside just before turn-in; never aim near the wall.
    const here=track.kSmooth[player.idx],upcoming=track.kSmooth[track.sToIdx(player.s+look+16)];
    const apex=-clamp(here*26,-.65,.65);
    const approach=clamp(upcoming*16,-.35,.35)*(1-clamp(Math.abs(here)/.009,0,1));
    const offset=finished||traffic.some(other=>ahead(player.s,other.s)>0&&ahead(player.s,other.s)<25)?0:aggressive&&phase==='power'?-side*.9:apex+approach;
    const dx=aim.x+(right?.x??0)*offset-player.pos.x,dz=aim.z+(right?.z??0)*offset-player.pos.z;
    const beta=player.drift||0;
    // The Arcade and SDK report opposite slip conventions.
    const travelYaw=player.yaw+(arcade?beta:-beta);
    const error=angle(Math.atan2(-dx,-dz)-player.yaw);
    const travelError=angle(Math.atan2(-dx,-dz)-travelYaw);
    const steering=steerFor(player,arcade?travelError:error,Math.hypot(dx,dz));
    const grip=mismatchedSnow?.70:1;
    let target=maxSpeed*(mismatchedSnow?.88:1),peak=0,bend=0;
    for(let n=0;n<20;n++){
      const i=(player.idx+n)%track.N,k=track.kSmooth[i],curvature=Math.max(.0001,Math.abs(k));
      const cornerGrip=aggressive?1+.34*clamp((curvature-.010)/.009,0,1):1;
      const lateBrake=aggressive&&curvature>.014?1.02:1;
      target=Math.min(target,Math.sqrt(grip*(lateralAccel*cornerGrip/curvature+2*brakingAccel*lateBrake*n*track.ds)));
      if(n<=5&&Math.abs(k)>peak){peak=Math.abs(k);bend=k;}
    }
    let blocked=false;
    for(const other of traffic){
      const gap=ahead(player.s,other.s);
      if(gap>0&&gap<Math.max(18,speed*1.1)&&Math.abs(other.lat-player.lat)<3){
        blocked=true;
        target=Math.min(target,Math.max(0,other.speed)+Math.max(0,gap-7)*.55);
      }
    }
    const edge=Math.abs(player.lat);
    const grounded=telemetry?telemetry.chassis.groundedWheelCount>=3:!player.motion?.air;
    const frame=track.right?.[player.idx];
    const velocity=telemetry?.chassis.linearVelocity;
    const lateralVelocity=frame?(velocity?velocity.x*frame.x+velocity.z*frame.z:
      -speed*(Math.sin(travelYaw)*frame.x+Math.cos(travelYaw)*frame.z)):0;
    const projectedEdge=Math.abs(player.lat+lateralVelocity*.35);
    const unsafe=finished||blocked||!grounded||edge>halfWidth-(aggressive?2.3:2.1)||projectedEdge>halfWidth-(aggressive?2.1:1.5)||Math.abs(travelError)>.65||Math.abs(beta)>(aggressive?.70:.55);
    if(Math.abs(error)>Math.PI/2)target=Math.min(target,6);
    // Slow down before lateral momentum carries us out of the road,
    // rather than waiting until the car's centre reaches the barrier.
    const margin=halfWidth-Math.max(edge,projectedEdge);
    if(arcade&&margin<2.7)target=Math.min(target,Math.max(9,maxSpeed*clamp((margin-.7)/2,.28,1)));
    else if(aggressive&&margin<3.15)target=Math.min(target,Math.max(9,maxSpeed*clamp((margin-.6)/2.55,.28,1)));
    else if(edge>halfWidth-1.1)target=Math.min(target,9);
    if(finished)target*=.5;
    let throttle=clamp((target-player.speed)*.24+.14,0,1),brake=clamp((player.speed-target)*.25,0,1);
    if(brake>.05)throttle=0;
    elapsed+=dt;
    const direction=-Math.sign(bend);
    const spacing=lastEntry===null?Infinity:(player.s-lastEntry+track.length)%track.length;
    const candidate=remainingBend(player.idx,direction);
    const entrySpeed=arcade?Math.sqrt(lateralAccel/Math.max(.001,candidate.peak))+.8:target+(aggressive?2.8:1.4);
    const entry=phase==='grip'&&spacing>38&&(lastExit===null||ahead(lastExit,player.s)>-3)&&
      !unsafe&&!mismatchedSnow&&edge<halfWidth-3.5&&
      peak>=(snow?(aggressive?driftEntryPeak:.016):.014)&&Math.abs(here)>.009&&Math.sign(here)===Math.sign(bend)&&
      candidate.distance>18&&candidate.turn>(aggressive?.24:.22)&&speed>(arcade?11:9.5)&&speed<entrySpeed&&speed<(aggressive?24:21)&&Math.abs(beta)<(aggressive?.12:.10)&&direction*steering>.035;
    if(entry){
      phase='entry';elapsed=0;side=direction;lastEntry=player.s;
      lastExit=(player.s+candidate.distance)%track.length;
    }
    if((phase==='entry'||phase==='power')&&(unsafe||speed>target+(aggressive?3.9:2.7)||speed<6)){
      phase='recover';elapsed=0;
    }
    if(phase==='entry'){
      const slipReady=Math.abs(beta)>(arcade?.28:aggressive?.24:.17);
      if(!slipReady&&elapsed<(arcade?.28:aggressive?.40:.34)){
        return {steering:side*clamp(Math.abs(steering)+.55,.55,.85),throttle:.42,brake:0,handbrake:1};
      }
      phase='power';elapsed=0;
    }
    if(phase==='power'){
      const remaining=remainingBend(player.idx,side);
      // Release on the actual approach to the exit, or if safety demands
      // it. Never force the same end time on a hairpin and short bend.
      const exitDistance=Math.max(4,speed*(aggressive?.48:.55));
      const hasCorner=remaining.distance>exitDistance&&remaining.turn>.10;
      if(hasCorner&&!unsafe&&speed<=target+(aggressive?3.9:2.7)){
        const desiredSlip=arcade?clamp(.20+4*remaining.peak,.22,.30):aggressive?clamp(31*Math.PI/180-.05+3*remaining.peak,.17,31*Math.PI/180):clamp(.15+3*remaining.peak,.17,.23);
        const desiredBeta=side*desiredSlip*(arcade?1:-1);
        const correction=arcade?(desiredBeta-beta)*1.8:(beta-desiredBeta)*(aggressive?.62:.55);
        let power=arcade?clamp(throttle,speed<target+.4?.42:.22,.78):clamp(throttle,aggressive?.30:.21,aggressive?.80:.62);
        let turn=steering+correction;
        if(arcade&&side*beta>=0&&Math.abs(beta)<desiredSlip&&edge<halfWidth-3.0&&side*steering>-.15&&speed<target+.6){
          // Maintain power oversteer as long as the projected line allows it.
          turn=side*Math.max(side*turn,.50);
          power=Math.max(power,.68);
        }
        const limit=arcade?.72:aggressive?.60:.40;
        // Request a larger physical drift angle only with sufficient road margin.
        // Taper toward the exit and when lateral momentum is carrying us inward.
        const rallySlipTargetDeg=20+15*clamp(remaining.turn/1.4,0,1)*
          clamp((margin-1.9)/2.6,0,1)*clamp(1-.12*Math.max(0,side*lateralVelocity-.5),.2,1);
        return {steering:clamp(turn,-limit,limit),throttle:power,brake:0,handbrake:0,
          ...(aggressive?{rallySlipTargetDeg}:{})};
      }
      phase='recover';elapsed=0;
    }
    if(phase==='recover'){
      if(Math.abs(beta)<.07&&elapsed>.22||elapsed>1.5){phase='grip';elapsed=0;}
      else {
        const limit=arcade?1:aggressive?.75:.55;
        const edgeBrake=aggressive&&margin<2.5?clamp((2.5-margin)*.5,0,.65):0;
        return {steering:clamp(steering,-limit,limit),throttle:0,brake:Math.max(Math.min(brake,arcade?.65:.3),edgeBrake),handbrake:0};
      }
    }
    return {steering,throttle,brake,handbrake:0};
  }
  drive.reset=reset;
  return drive;
}
