import { ASSIST_PRESETS, SURFACES, F1_2026_PRESET, WRC_FORD_PUMA_RALLY1_PRESET } from '../simcade/index.js';

const assistModes = {
  fun: null,
  sport: 'arcade_hero',
  pro: 'simcade_pro',
  simulation: 'pure_sim'
};

const assistFields = {
  tc: 'softTcStrength',
  abs: 'softAbsStrength',
  stability: 'yawStabilityAssist',
  countersteer: 'counterSteerAssist'
};

export function resolveSimcadeAssists(mode, overrides = {}) {
  const selected = Object.hasOwn(assistModes, mode) ? mode : 'sport';
  if(selected==='fun')return {mode:selected,overrides:{},profile:null};
  // Simcade modes use automatic gears with the existing driving controls.
  const profile = { ...ASSIST_PRESETS[assistModes[selected]], autoShift: true };
  const accepted = {};
  for (const [key, field] of Object.entries(assistFields)) {
    const value = overrides?.[key];
    if (Number.isFinite(value) && value >= 0 && value <= 1) {
      accepted[key] = value;
      profile[field] = value;
    }
  }
  return { mode: selected, overrides: accepted, profile };
}

/** Geometry measured from the fitted Puma model. Keep setup-specific spring
 * rates, travel and ride height while matching the art's actual tire radius. */
export function pumaPhysicsOverrides(vehicle, setupVariant) {
  const base=WRC_FORD_PUMA_RALLY1_PRESET;
  const setup=base.setupVariants[setupVariant]??{};
  const suspension={},tires={};
  for(const [index,axle] of ['front','rear'].entries()){
    const radius=vehicle.tires[index];
    const presetRadius=setup.tires?.[axle]?.radiusM??base.tires[axle].radiusM;
    const presetMount=setup.suspension?.[axle]?.mountY??base.suspension[axle].mountY;
    tires[axle]={radiusM:radius};
    // A radius change by Δr requires the same mount-height change to maintain
    // the setup's static clearance and spring compression.
    suspension[axle]={mountY:presetMount+radius-presetRadius};
  }
  if (setupVariant === 'snow') {
    Object.assign(suspension.front, { springRateNPerM: 34000, bumpDamperNsPerM: 3900,
      reboundDamperNsPerM: 4900, antiRollBarNPerM: 10000, camberDeg: -1 });
    Object.assign(suspension.rear, { springRateNPerM: 29000, bumpDamperNsPerM: 3500,
      reboundDamperNsPerM: 4500, antiRollBarNPerM: 8000, camberDeg: -.8 });
    for (const axle of ['front', 'rear']) {
      Object.assign(tires[axle], { baseMu: 1.12, widthM: .19, peakSlipAngleDeg: 11,
        simcadePlateauFloor: .92 });
    }
    tires.compoundName = 'Snow rally compound';
  }
  return {
    chassis:{dimensions:{wheelbaseM:vehicle.wheelRZ-vehicle.wheelFZ,
      trackFrontM:2*vehicle.wheelX,trackRearM:2*vehicle.wheelX,lengthM:vehicle.length,widthM:vehicle.width}},
    suspension,tires
  };
}

export function rallySetupForCourse(course) {
  return course.snow ? 'snow' : course.gravel ? 'gravel' : 'tarmac';
}

// The SDK multiplies tire grip by surface grip. A snow compound trades some
// dry grip for extra traction on snow, without changing the world material ID.
export function rallySurfacesForSetup(setupVariant, surfaces) {
  if (setupVariant !== 'snow') return surfaces;
  const result = { ...surfaces };
  for (const id of ['snow_ice', 'snow_packed', 'snow_loose', 'ice']) {
    const surface = { ...SURFACES[id], ...surfaces[id] };
    if (Number.isFinite(surface.frictionMu)) {
      const multiplier = id === 'snow_packed' || id === 'snow_loose' ? 1.60 : 1.5;
      result[id] = { ...surface, frictionMu: surface.frictionMu * multiplier };
    }
  }
  return result;
}


// Sport remains a forgiving physical preset; snow/ice keep distinct grip
// levels, but the road is less punishing than in the other three modes.
export function surfacesForAssistMode(surfaces, mode) {
  if(mode!=='sport')return surfaces;
  const tuning={snow_packed:[1.25,1.16],snow_loose:[1.45,1.23],snow_ice:[1.35,1.20],ice:[1.70,1.30]};
  const adjusted={...surfaces};
  for(const [id,[grip,stiffness]] of Object.entries(tuning)){
    const surface=surfaces[id];
    if(surface)adjusted[id]={...surface,frictionMu:surface.frictionMu*grip,
      lateralStiffnessScale:Math.min(1,(surface.lateralStiffnessScale??1)*stiffness)};
  }
  return adjusted;
}

export const pumaSetupForCourse=rallySetupForCourse;
export const pumaSurfacesForSetup=rallySurfacesForSetup;
export const pumaArtAlignment=rallyArtAlignment;

export function rallyArtAlignment(vehicle){
  return {axleMidpointZ:(vehicle.wheelFZ+vehicle.wheelRZ)/2,referenceClearanceM:.11};
}

// Read the actual fitted GLB pivots and rolling radii instead of the
// procedural F1 catalog wheel spacing. The art's X scale is already fitted.
export function mclarenPhysicsGeometry(car) {
  const axles = {};
  for (const [axle, front] of [['front', true], ['rear', false]]) {
    const wheels = car.spinners.filter(wheel => wheel.userData.front === front);
    if (wheels.length !== 2) throw Error('Missing fitted McLaren axle');
    const [a, b] = wheels;
    axles[axle] = {
      trackM: Math.abs(a.parent.position.x - b.parent.position.x) * car.group.scale.x,
      z: (a.parent.position.z + b.parent.position.z) / 2,
      radiusM: (a.userData.radius + b.userData.radius) / 2
    };
  }
  return axles;
}

export function mclarenPhysicsOverrides(vehicle, axles) {
  const base = F1_2026_PRESET;
  const wheelbaseM = axles.rear.z - axles.front.z;
  const suspension = {}, tires = {};
  for (const axle of ['front', 'rear']) {
    const radius = axles[axle].radiusM;
    tires[axle] = { radiusM: radius };
    suspension[axle] = { mountY: base.suspension[axle].mountY + radius - base.tires[axle].radiusM };
  }
  return {
    chassis: {
      dimensions: { wheelbaseM, trackFrontM: axles.front.trackM, trackRearM: axles.rear.trackM,
        lengthM: vehicle.length, widthM: vehicle.width },
      comLocal: { z: base.chassis.comLocal.z * wheelbaseM / base.chassis.dimensions.wheelbaseM }
    },
    suspension, tires
  };
}

export function mclarenArtAlignment(axles) {
  return { axleMidpointZ: (axles.front.z + axles.rear.z) / 2,
    referenceClearanceM: F1_2026_PRESET.chassis.dimensions.nominalClearanceM };
}
