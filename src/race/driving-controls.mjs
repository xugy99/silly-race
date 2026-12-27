import { createGamepadSelector } from './gamepad-profile.mjs';
import { controllerEdges } from './controller-actions.mjs';
import { normalizeDriverInput } from './vehicle-driver.mjs';

function button(pad, index) {
  const value = pad?.buttons?.[index]?.value;
  return Number.isFinite(value) ? value : 0;
}

/** Standard gamepad: left stick steers, right/left triggers accelerate/brake,
 * south face button is the handbrake (and later the car-specific Space action).
 * A pressed keyboard steering pair takes priority; other axes combine by max.
 */
export function sampleDrivingInput(keys, pad) {
  const left = Boolean(keys.KeyA || keys.ArrowLeft);
  const right = Boolean(keys.KeyD || keys.ArrowRight);
  const axis = pad?.axes?.[0] ?? 0;
  return normalizeDriverInput({
    throttle: Math.max(keys.KeyW || keys.ArrowUp ? 1 : 0, button(pad, 7)),
    brake: Math.max(keys.KeyS || keys.ArrowDown ? 1 : 0, button(pad, 6)),
    steering: left || right ? Number(right) - Number(left) : Math.abs(axis)>.09?axis:0,
    handbrake: Math.max(keys.Space ? 1 : 0, button(pad, 0))
  });
}

export function createDrivingControls(keys, getGamepads) {
  let active = true;
  let current = normalizeDriverInput();
  let previousHandbrake = false;
  const edges=controllerEdges();
  const gamepads=createGamepadSelector();
  let padConnected=false;
  let revision=0;
  let sources={steering:'keyboard',throttle:'keyboard'};

  function sample() {
    let pad;
    if (active) {
      try {
        pad = gamepads.select(getGamepads());
      } catch {
        // Gamepad permission may be unavailable inside a preview iframe.
        gamepads.reset();
      }
    }
    const held = Boolean(button(pad, 0) > 0.5);
    if(padConnected&&!pad)revision++;
    padConnected=Boolean(pad);
    const gamepadHandbrakePressed = held && !previousHandbrake;
    previousHandbrake = held;
    current = active ? sampleDrivingInput(keys, pad) : normalizeDriverInput();
    sources={
      steering:pad&&!keys.KeyA&&!keys.KeyD&&!keys.ArrowLeft&&!keys.ArrowRight?'gamepad':'keyboard',
      throttle:pad&&!keys.KeyW&&!keys.ArrowUp?'gamepad':'keyboard',
      brake:pad&&!keys.KeyS&&!keys.ArrowDown?'gamepad':'keyboard',
      handbrake:pad&&!keys.Space?'gamepad':'keyboard'
    };
    return { input: current, gamepadHandbrakePressed, gamepadButtons:edges(pad) };
  }

  function clear() {
    gamepads.reset();
    revision++;
    for (const key of Object.keys(keys)) keys[key] = false;
    current = normalizeDriverInput();
    previousHandbrake = false;
  }
  function setActive(value) {
    active = value;
    clear();
  }

  return { sample, setActive, clear, get current() { return current; },get sources(){return sources;},get revision(){return revision;} };
}

/** Short digital input smoothing for SDK cars. Steering authority decreases
 * with speed, while an opposite-lock rescue can still use the full lock. */
export function createSimcadeInputFilter(kind){
  const mclaren=kind==='mclaren', road=kind==='mazda6'||kind==='polo2009';
  const rally=!mclaren&&!road;
  let steering=0,throttle=0,brake=0,traction=1,handbrakeTime=0,lastHandbrake=false,lastMode='',lastRevision=-1;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const approach=(value,target,dt,tau)=>value+(target-value)*(1-Math.exp(-dt/tau));
  function reset(){steering=throttle=brake=handbrakeTime=0;traction=1;lastHandbrake=false;lastMode='';lastRevision=-1;}
  function update(input,dt,{speedMps=0,sideslipDeg=0,sources,revision=0,lowGrip=false,mode='',telemetry,surfaces}){
    if(revision!==lastRevision||mode!==lastMode){reset();lastRevision=revision;lastMode=mode;}
    if(mode==='sport'){
      const speed=Math.abs(speedMps), wheels=(telemetry?.wheels??[]).filter(w=>w.isGrounded);
      const driven=road?wheels.filter(w=>w.axle==='front'):mclaren?wheels.filter(w=>w.axle==='rear'):wheels;
      const contact=driven.length?driven:wheels;
      const surfaceFor=w=>surfaces?.[w.surfaceId]??{};
      const avg=(list,fn,fallback)=>list.length?list.reduce((sum,w)=>sum+fn(w),0)/list.length:fallback;
      const mu=clamp(avg(contact,w=>surfaceFor(w).frictionMu??(lowGrip?.45:1),lowGrip?.45:1),.15,1.2);
      const driftActive=rally&&Boolean(telemetry?.assists?.driftActive);
      const slipWheels=driftActive?contact.filter(w=>w.axle==='front'):contact;
      const slip=slipWheels.length?Math.max(...slipWheels.map(w=>Math.max(0,w.slipRatio??0))):0;
      // A short Space tap should physically pull the rear handbrake long enough to initiate a turn.
      const tapped=input.handbrake>.1&&!lastHandbrake;
      lastHandbrake=input.handbrake>.1;
      if(rally&&sources.handbrake!=='gamepad'&&tapped&&speed>5&&Math.abs(input.steering)>.1)handbrakeTime=.34;
      const handbrake=Math.max(input.handbrake,handbrakeTime>0?1:0);
      handbrakeTime=Math.max(0,handbrakeTime-dt);
      const counter=Math.abs(sideslipDeg)>5&&input.steering*sideslipDeg>0;
      const turnLimit=mclaren?Math.max(.055,1/(1+(speed/14)**2)):Math.max(.20,1/(1+(speed/16)**2));
      const gripLimit=clamp(.64+.36*mu,.68,1);
      const sustaining=driftActive&&handbrake<=.1&&input.throttle>.1;
      const limit=sustaining
        ? (counter?clamp(.10+.08*mu,.10,.20):Math.min(turnLimit*gripLimit,.23+.08*mu))
        :counter?clamp(Math.abs(sideslipDeg)/30,.14,.85)
        :rally&&handbrake>.1?Math.max(turnLimit,.90):turnLimit*gripLimit;
      if(sources.steering==='gamepad')steering=input.steering;
      else steering=approach(steering,input.steering*limit,dt,input.steering===0?.10:handbrake>.1?.065:counter?.09:.14);
      if(sources.throttle==='gamepad'){throttle=input.throttle;traction=1;}
      else{
        // Grip-aware digital pedal plus a recovering slip governor. No direct writes to motion.
        const drift=rally&&(handbrake>.1||driftActive||Math.abs(sideslipDeg)>9);
        const slipTarget=clamp(avg(contact,w=>surfaceFor(w).tcSlipTarget??.16,.16)*.72,.12,.28)+(drift?.07:0);
        const tcStrength=telemetry?.assistSettings?.profile.softTcStrength??.82;
        if(tcStrength<=0)traction=1;
        else if(input.throttle>.1&&speed>1.1){
          const excess=Math.max(0,slip-slipTarget);
          traction=clamp(traction+(excess>0?-excess*3.4:(slipTarget-slip)*1.8)*dt*tcStrength/.82,.10,1);
        }else traction=approach(traction,1,dt,.6);
        const baseCap=clamp(mu*(.72+speed/45)+.12+(driftActive?.12:drift&&mu>.8?.2:0),.16,1);
        const cornerCap=1-Math.min(.30,Math.abs(steering)*.36)*(drift?.35:1);
        const demand=input.brake>.1?0:input.throttle*Math.min(baseCap*cornerCap,traction);
        throttle=approach(throttle,demand,dt,demand>throttle?.22:.045);
      }
      if(sources.brake==='gamepad')brake=input.brake;
      else {
        const brakeCap=speed<1.0?1:clamp(mu*.7+.32,.4,1);
        brake=approach(brake,input.brake*brakeCap,dt,input.brake>brake?.10:.045);
      }
      return {...input,steering,throttle,brake,handbrake};
    }
    const countersteer=Math.abs(sideslipDeg)>3&&input.steering*sideslipDeg>0;
    // Full opposite lock during a small slide can start another slide on
    // loose surfaces. Scale digital rescue steering to the measured slip.
    const rescueLimit=lowGrip||mclaren?Math.min(1,Math.abs(sideslipDeg)/40):1;
    const speedLimit=mclaren?Math.max(.055,1/(1+(Math.abs(speedMps)/17)**2))
      :Math.max(.18,1/(1+(Math.abs(speedMps)/18)**2));
    const limit=countersteer?rescueLimit:speedLimit;
    if(sources.steering==='gamepad')steering=input.steering;
    else {
      const target=input.steering*limit;
      const tau=(target===0||countersteer) ? .04 : .075;
      steering+=(target-steering)*(1-Math.exp(-dt/tau));
    }
    if(sources.throttle==='gamepad')throttle=input.throttle;
    else throttle+=(input.throttle-throttle)*(1-Math.exp(-dt/(input.throttle>throttle?.045:.025)));
    return {...input,steering,throttle};
  }
  return {update,reset};
}
