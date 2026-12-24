// Convert actual wheel and powertrain data into sound controls. Each wheel
// contributes only while grounded, so split surfaces and jumps sound different.
const roughSurfaces = new Set(['gravel_loose', 'grass', 'dirt_mud', 'curb_rumble']);
const snowSurfaces = new Set(['snow_packed', 'snow_loose', 'snow_ice', 'ice']);

export function simcadeAudioTargets(telemetry, topSpeed) {
  const { chassis, drivetrain, input, wheels, vehicleId } = telemetry;
  const speed = Math.min(1, chassis.speedMps / topSpeed);
  const rolling = Math.min(1, chassis.speedMps / 15);
  let scrub = 0, gravel = 0, snow = 0;
  for (const wheel of wheels) {
    if (!wheel.isGrounded) continue;
    const slip = wheel.skidIntensity;
    if (roughSurfaces.has(wheel.surfaceId)) gravel += rolling * .06 + slip * .16;
    else if (snowSurfaces.has(wheel.surfaceId)) snow += rolling * .035 + slip * .12;
    else scrub += slip * .29;
  }
  const frequency = drivetrain.rpm / (['mazda6_gg_23','vw_polo_9n3_14at'].includes(vehicleId) ? 30 : vehicleId === 'f1_2026' ? 45 : 60);
  const throttle = input.throttle;
  const shiftGain = drivetrain.isShifting ? .45 : 1;
  return {
    rpm: drivetrain.rpm,
    gear: drivetrain.gear,
    shifting: drivetrain.isShifting,
    frequency: Math.max(20, frequency),
    engineGain: (.05 + throttle * .035 + speed * .02) * shiftGain,
    filter: 550 + drivetrain.normalizedRpm * 2600 + throttle * 500,
    wind: speed * speed * .05,
    scrub: scrub / 4,
    scrubFrequency: 850 + speed * 1700,
    gravel: gravel / 4,
    snow: snow / 4
  };
}
