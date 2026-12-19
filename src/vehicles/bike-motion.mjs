// The bike points down -Z. Positive local X rotation moves the top of a
// wheel backwards, so both the crank and the wheels roll with negative X.
export function cyclePose(){
  return {angle:.52,lean:0,rate:0,yaw:null};
}

export function pedalStep(state,speed,dt,yaw,air=false){
  if(dt<=0)return;
  const turn=state.yaw===null?0:yaw-state.yaw;
  state.yaw=yaw;
  const yawRate=Math.atan2(Math.sin(turn),Math.cos(turn))/dt;
  // tan(lean) = lateral acceleration / gravity. Limit lean for pedal clearance.
  const target=air?state.lean*.88:Math.max(-.59,Math.min(.59,Math.atan(speed*yawRate/9.81)));
  // A damped response avoids snapping upright as steering crosses neutral.
  const response=air?3:11;
  const error=state.lean-target,decay=Math.exp(-response*dt);
  const c=state.rate+response*error;
  state.lean=target+(error+c*dt)*decay;
  state.rate=(state.rate-response*c*dt)*decay;
  state.angle-=Math.sign(speed)*Math.min(10.4,Math.abs(speed)*.83)*dt;
}
