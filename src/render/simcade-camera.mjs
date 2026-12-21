const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function sanitizeCameraSettings(settings) {
  const fraction = (value, fallback) => Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
  return { smoothing: fraction(settings?.smoothing, .55), shake: fraction(settings?.shake, .65) };
}

export function cameraFeedback(chassis, settings, dt, impact, time) {
  const { smoothing, shake } = settings;
  const lateral = clamp(chassis.gForceLateral, -4, 4);
  const longitudinal = clamp(chassis.gForceLongitudinal, -4, 4);
  const vertical = clamp(chassis.gForceVertical, -4, 4);
  const bump = Math.min(.05, impact * .065);
  return {
    blend: smoothing === 0 ? 1 : 1 - Math.exp(-dt * (24 - 18 * smoothing)),
    x: shake * (-lateral * .008 + Math.sin(time * 66) * bump),
    y: shake * (-vertical * .006 + Math.cos(time * 73) * bump),
    z: shake * longitudinal * .008,
    pitch: shake * longitudinal * .008,
    roll: shake * -lateral * .012
  };
}


// Use measured travel as a look-ahead,
// and preserve a level horizon while the cockpit body visibly moves.
export function stabilizedCameraAngles(body, velocity, feedback, cockpitPitch=0) {
  const speed=Math.hypot(velocity.x,velocity.z);
  const travelYaw=speed>2?Math.atan2(-velocity.x,-velocity.z):body.y;
  const delta=Math.atan2(Math.sin(travelYaw-body.y),Math.cos(travelYaw-body.y));
  const lookAhead=clamp(delta,-.45,.45)*.45*clamp((speed-2)/6,0,1);
  return {
    yaw:body.y+lookAhead,
    pitch:cockpitPitch+clamp(body.x*.24,-.105,.105)+feedback.pitch*.25,
    roll:clamp(body.z*.08,-.035,.035)+feedback.roll*.2
  };
}

export function stabilizedCameraBlend(settings,dt){
  return settings.smoothing===0?1:1-Math.exp(-dt*(8-4.5*settings.smoothing));
}
