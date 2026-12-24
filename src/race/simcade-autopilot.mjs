import {polo2009} from '../simcade/presets/polo2009.js';
import {mazda6} from '../simcade/presets/mazda6.js';
import {isRallyCar} from './engine-selection.mjs';
import {createRallyAutopilot} from './rally-autopilot.mjs';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// The same sampled centerline and curvature used by the Arcade planner.
// Limits are calibrated from the physical track driving tests for each car.
export function createSimcadeAutopilot({track,kind,wheelbase,halfWidth,snow,gravel=false,weather}){
  const f1=kind==='mclaren',wet=weather==='rain'&&!snow;
  const maxSpeed=snow?(f1?18:28):wet?(f1?52:28):f1?65:32;
  const lateralAccel=snow?(f1?1:1.8):wet?(f1?7:3.7):f1?10:5;
  const brakingAccel=snow?(f1?1.3:2):wet?(f1?4.8:3):f1?7:4;
  const steeringGain=snow?(f1?1.8:2):f1?1.3:1.35;
  const maxSteer=(kind==='polo2009'?polo2009.steering.maxSteerAngleDeg:kind==='mazda6'?mazda6.steering.maxSteerAngleDeg:f1?22:34)*Math.PI/180;

  const rally=isRallyCar(kind)&&(gravel||snow)?createRallyAutopilot({track,halfWidth,snow,wrc:snow,
    maxSpeed:snow?38:36,lateralAccel:snow?(kind==='polo'?2.8:kind==='skoda'?2.91:2.85):4.3,
    brakingAccel:snow?(kind==='polo'?3.05:3.2):3.8,driftEntryPeak:kind==='puma'?.014:.013,
    steerFor(player,error,distance){return Math.abs(error)>Math.PI/2?-Math.sign(error):
      clamp(-Math.atan(2*wheelbase*Math.sin(error)/Math.max(3,distance))/maxSteer*steeringGain*(snow?1.05:1),-1,1);}
  }):null;

  function drive(player,traffic,finished=false,context={}){
    if(rally&&!finished&&context.telemetry?.assistSettings?.mode==='sport')return rally(player,traffic,finished,context);
    rally?.reset();
    const speed=Math.max(0,player.speed),look=6+speed*(snow?.38:.43);
    const aim=track.pos[track.sToIdx(player.s+look)];
    const dx=aim.x-player.pos.x,dz=aim.z-player.pos.z;
    const rawError=Math.atan2(-dx,-dz)-player.yaw;
    const error=Math.atan2(Math.sin(rawError),Math.cos(rawError));
    const steering=Math.abs(error)>Math.PI/2?-Math.sign(error):
      clamp(-Math.atan(2*wheelbase*Math.sin(error)/Math.max(3,Math.hypot(dx,dz)))/maxSteer*steeringGain,-1,1);
    let target=maxSpeed;
    for(let n=0;n<15;n++){
      const curvature=Math.max(.0001,track.kAbs[(player.idx+n)%track.N]);
      target=Math.min(target,Math.sqrt(lateralAccel/curvature+2*brakingAccel*n*track.ds));
    }
    for(const other of traffic){
      const ahead=(other.s-player.s+1.5*track.length)%track.length-track.length*.5;
      if(ahead>0&&ahead<Math.max(14,speed*.8)&&Math.abs(other.lat-player.lat)<2.4){
        target=Math.min(target,Math.max(0,other.speed)+Math.max(0,ahead-6)*.6);
      }
    }
    if(Math.abs(error)>Math.PI/2)target=Math.min(target,6);
    if(Math.abs(player.lat)>halfWidth-.3)target=Math.min(target,9);
    if(finished)target*=.5;
    return {steering,throttle:player.speed<target?clamp((target-player.speed)*.22+.12,0,1):0,
      brake:clamp((player.speed-target)*.22,0,1)};
  }
  drive.reset=()=>rally?.reset();
  return drive;
}
