const snow = new Set(['snow_packed', 'snow_loose', 'snow_ice', 'ice']);
const gravel = new Set(['gravel_loose', 'dirt_mud', 'grass']);

export function tireEffect(wheel, speed) {
  if (!wheel.isGrounded || wheel.normalLoadN <= 0) return null;
  const kind = snow.has(wheel.surfaceId) ? 'snow' : gravel.has(wheel.surfaceId) ? 'gravel' :
    wheel.surfaceId === 'asphalt_wet' ? 'spray' : 'smoke';
  const rolling = Math.min(1, speed / 18);
  const slip = wheel.skidIntensity;
  const loose = kind === 'snow' || kind === 'gravel';
  return {
    kind,
    intensity: Math.min(1, slip + (kind === 'smoke' ? 0 : rolling * .24)),
    mark: speed > 1 && (slip > .12 || loose && speed > 3),
    slip
  };
}
