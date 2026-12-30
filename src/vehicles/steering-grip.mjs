// A round road wheel can rotate more than a full turn from centre. A driver's
// hands cannot. Shuffle steering keeps one hand planted on the rim while the
// other opens, moves back along its own half of the wheel and takes a new grip.
// Pose is continuous in absolute wheel angle (including reversals), so no
// wrapped-angle jumps, accumulated drift, or frame-rate-dependent hand state.
const DEG=Math.PI/180;
const STEP=50*DEG, FIRST=35*DEG, REST=-35*DEG;
const smooth=t=>t*t*(3-2*t);
export function roundWheelGrip(angle,side,otherHandBusy=false){
  const safe=Number.isFinite(angle)?angle:0,sign=Math.sign(safe),a=Math.abs(safe);
  const start=FIRST+(side*sign>0?STEP:0);
  if(a<=start)return {angle:sign*a,release:0};
  const distance=a-start,cycle=Math.floor(distance/(2*STEP)),p=distance-cycle*2*STEP;
  // Each reposition takes one stroke. The opposite hand is in its planted
  // stroke for the same interval. Endpoints coincide exactly on the rim.
  if(p<STEP){
    const from=cycle===0?start:REST+STEP,t=p/STEP;
    return {angle:sign*(from+(REST-from)*smooth(t)),release:otherHandBusy?0:Math.sin(Math.PI*t)**2};
  }
  return {angle:sign*(REST+p-STEP),release:0};
}

// At a steady lock the releasing hand finishes settling onto the new grip.
// Without this time component, a wheel held halfway through a shuffle would
// leave a hand suspended indefinitely. Wheel position always stays authoritative.
export function createRoadSteeringGrip(){
  let previous=0,still=1;
  return {
    advance(angle,dt){
      if(!dt){previous=angle;still=1;return;}
      still=Math.abs(angle-previous)>Math.max(.0002,dt*.035)?0:Math.min(.14,still+dt);
      previous=angle;
    },
    pose(angle,side,otherHandBusy=false){
      const pose=roundWheelGrip(angle,side,otherHandBusy);
      pose.release*=1-smooth(Math.min(1,still/.14));
      return pose;
    }
  };
}

// The existing Web F1 wheel travels 1.65 radians from centre at full input.
// The six racing yokes share that same presentation limit, independent of
// tire steering/handling. Full-size round road wheels retain their own ratios.
export const F1_YOKE_LOCK_RAD=1.65;
export const racingYokeAngle=angle=>Math.max(-F1_YOKE_LOCK_RAD,Math.min(F1_YOKE_LOCK_RAD,Number.isFinite(angle)?angle:0));
