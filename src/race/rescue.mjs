// All durations are simulation seconds. The last legal pose is supplied by
// the race coordinator, which knows the route and the real ground contacts.
export function createRescueController({rolloverDelay=1.25,stuckDelay=3,wait=1.5,cooldown=1.5}={}){
  let safe=null,rolloverTime=0,stuckTime=0,remaining=0,recoveryCooldown=0,count=0,reason='';

  function clearTimers(){
    rolloverTime=stuckTime=remaining=recoveryCooldown=0;
    reason='';
  }

  function reset(initialSafe){
    safe=initialSafe;
    count=0;
    clearTimers();
  }

  function request(cause){
    if(!safe||remaining>0||recoveryCooldown>0)return false;
    remaining=wait;
    rolloverTime=stuckTime=0;
    reason=cause;
    return true;
  }

  function observe(dt,{legalPose,overturned,stuck}){
    if(remaining>0)return false;
    recoveryCooldown=Math.max(0,recoveryCooldown-dt);
    if(legalPose&&!overturned&&!stuck)safe=legalPose;
    if(recoveryCooldown>0)return false;
    rolloverTime=overturned?rolloverTime+dt:0;
    stuckTime=stuck?stuckTime+dt:0;
    if(rolloverTime>=rolloverDelay)return request('rollover');
    if(stuckTime>=stuckDelay)return request('stuck');
    return false;
  }

  function advance(dt){
    if(remaining<=0)return null;
    remaining=Math.max(0,remaining-dt);
    if(remaining>1e-8)return null;
    remaining=0;
    recoveryCooldown=cooldown;
    count++;
    return safe;
  }

  return {reset,clearTimers,request,observe,advance,get waiting(){return remaining>0;},
    get status(){return {waiting:remaining>0,remaining,cooldown:recoveryCooldown,count,reason,safeS:safe?.s??null};}};
}
