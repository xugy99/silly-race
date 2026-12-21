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
