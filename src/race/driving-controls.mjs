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
    steering: left || right ? Number(right) - Number(left) : axis,
    handbrake: Math.max(keys.Space ? 1 : 0, button(pad, 0))
  });
}

export function createDrivingControls(keys, getGamepads) {
  let active = true;
  let current = normalizeDriverInput();
  let previousHandbrake = false;
  let padConnected=false;
  let revision=0;
  let sources={steering:'keyboard',throttle:'keyboard'};

  function sample() {
    let pad;
    if (active) {
      try {
        pad = Array.from(getGamepads() ?? []).find(p => p?.connected && p.mapping === 'standard');
      } catch {
        // Gamepad permission may be unavailable inside a preview iframe.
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
      throttle:pad&&!keys.KeyW&&!keys.ArrowUp?'gamepad':'keyboard'
    };
    return { input: current, gamepadHandbrakePressed };
  }

  function clear() {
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
  const mclaren=kind==='mclaren';
  let steering=0,throttle=0,lastRevision=-1;
  function reset(){steering=throttle=0;lastRevision=-1;}
  function update(input,dt,{speedMps=0,sideslipDeg=0,sources,revision=0,lowGrip=false}){
    if(revision!==lastRevision){steering=throttle=0;lastRevision=revision;}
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
