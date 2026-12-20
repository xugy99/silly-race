const DEFAULT_SAMPLES=720;

export function createRaceConfig() {
  return {
    laps: 3,
    samples: DEFAULT_SAMPLES,
    trackHalfWidth: 7.0,
    wallLimit: 6.2,
    vMax: 95,            // m/s (~342 km/h)
    alatMax: 26,         // AI lateral grip (m/s^2)
    aiAccel: 13,
    aiBrake: 30,
    bankK: 12,
    bankMax: 0.20,
    kerbK: 0.0045,
    sectors: 8,
  };
}

export function configureCourse(config, course) {
  config.samples = course.samples ?? DEFAULT_SAMPLES;
  config.trackHalfWidth = course.width;
  config.wallLimit = course.width - .8;
  config.alatMax = course.snow ? 7 : course.gravel ? 9 : 26;
  config.aiBrake = course.snow ? 6 : course.gravel ? 8 : 30;
  config.aiAccel = course.gravel ? 7 : 13;
}

export const DRIVERS=['M. Storm','L. Viper','K. Blaze','S. Nitro','D. Rocket','R. Quinn','J. Vega','F. Birch','T. Swiftwind','P. Skipper'];
export const LEVELS={
  Easy:   {pace:.74, throttle:.67, reaction:1.25},
  Normal: {pace:.90, throttle:.88, reaction:1.65},
  Hard:   {pace:.98, throttle:.97, reaction:2.05},
  Expert: {pace:1.045, throttle:1, reaction:2.45}
};
