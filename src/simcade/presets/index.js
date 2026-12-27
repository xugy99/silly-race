/**
 * @fileoverview Vehicle, surface, and assist presets for Simcade physics,
 * plus a `createVehicleFromPreset()` factory supporting setup variants (e.g. WRC Gravel vs Tarmac).
 */

import {polo2009} from './polo2009.js';
import {mazda6} from './mazda6.js';
import {rallyPreset} from './rally.js';
import { SimcadeVehicle } from '../core/SimcadeVehicle.js';

export const SURFACES = {
  "asphalt_dry": {
    "id": "asphalt_dry",
    "label": "Dry Racing Asphalt",
    "frictionMu": 1.0,
    "rollingResistance": 0.012,
    "roughnessAmplitude": 0.002,
    "roughnessFrequency": 1.8,
    "lateralStiffnessScale": 1.0,
    "peakSlipAngleScale": 1.0,
    "postPeakPlateauBoost": 0.0,
    "tcSlipTarget": 0.16,
    "corneringDragPenalty": 0.0
  },
  "asphalt_wet": {
    "id": "asphalt_wet",
    "label": "Wet Tarmac",
    "frictionMu": 0.72,
    "rollingResistance": 0.016,
    "roughnessAmplitude": 0.003,
    "roughnessFrequency": 2.0,
    "lateralStiffnessScale": 0.88,
    "peakSlipAngleScale": 1.15,
    "postPeakPlateauBoost": 0.04,
    "tcSlipTarget": 0.14,
    "corneringDragPenalty": 0.0
  },
  "curb_rumble": {
    "id": "curb_rumble",
    "label": "Serrated Track Kerb",
    "frictionMu": 0.86,
    "rollingResistance": 0.02,
    "roughnessAmplitude": 0.018,
    "roughnessFrequency": 11.5,
    "lateralStiffnessScale": 0.92,
    "peakSlipAngleScale": 1.1,
    "postPeakPlateauBoost": 0.05,
    "tcSlipTarget": 0.18,
    "corneringDragPenalty": 0.0
  },
  "gravel_loose": {
    "id": "gravel_loose",
    "label": "WRC Loose Gravel Stage",
    "frictionMu": 0.64,
    "rollingResistance": 0.038,
    "roughnessAmplitude": 0.038,
    "roughnessFrequency": 4.2,
    "lateralStiffnessScale": 0.58,
    "peakSlipAngleScale": 1.85,
    "postPeakPlateauBoost": 0.18,
    "tcSlipTarget": 0.45,
    "corneringDragPenalty": 0.015
  },
  "dirt_mud": {
    "id": "dirt_mud",
    "label": "Heavy Mud / Rutted Dirt",
    "frictionMu": 0.48,
    "rollingResistance": 0.065,
    "roughnessAmplitude": 0.052,
    "roughnessFrequency": 3.1,
    "lateralStiffnessScale": 0.48,
    "peakSlipAngleScale": 2.1,
    "postPeakPlateauBoost": 0.2,
    "tcSlipTarget": 0.55,
    "corneringDragPenalty": 0.03
  },
  "snow_ice": {
    "id": "snow_ice",
    "label": "Compacted Snow / Monte Carlo Ice",
    "frictionMu": 0.34,
    "rollingResistance": 0.028,
    "roughnessAmplitude": 0.014,
    "roughnessFrequency": 2.6,
    "lateralStiffnessScale": 0.42,
    "peakSlipAngleScale": 2.25,
    "postPeakPlateauBoost": 0.22,
    "tcSlipTarget": 0.38,
    "corneringDragPenalty": 0.01
  }
};

export const ASSIST_PRESETS = {
  "pure_sim": {
    "id": "pure_sim",
    "label": "Pure Simulation (Wheel / Pedals)",
    "speedSteeringSensitivity": 0.0,
    "optimalSlipHeadroom": 3.0,
    "counterSteerAssist": 0.0,
    "yawStabilityAssist": 0.0,
    "softAbsStrength": 0.0,
    "softTcStrength": 0.0,
    "airborneLeveling": 0.0,
    "autoShift": false
  },
  "simcade_pro": {
    "id": "simcade_pro",
    "label": "Simcade Pro (Recommended Gamepad Default)",
    "speedSteeringSensitivity": 0.65,
    "optimalSlipHeadroom": 1.65,
    "counterSteerAssist": 0.36,
    "yawStabilityAssist": 0.38,
    "softAbsStrength": 0.65,
    "softTcStrength": 0.45,
    "airborneLeveling": 0.35,
    "autoShift": true
  },
  "simcade_accessible": {
    "id": "simcade_accessible",
    "label": "Simcade Accessible (Keyboard / Casual Gamepad)",
    "speedSteeringSensitivity": 0.85,
    "optimalSlipHeadroom": 1.4,
    "counterSteerAssist": 0.55,
    "yawStabilityAssist": 0.62,
    "softAbsStrength": 0.88,
    "softTcStrength": 0.72,
    "airborneLeveling": 0.55,
    "autoShift": true
  },
  "arcade_hero": {
    "id": "arcade_hero",
    "label": "Hero Drift & Grip (High Forgiveness, Real Physics Core)",
    "speedSteeringSensitivity": 0.92,
    "optimalSlipHeadroom": 1.3,
    "counterSteerAssist": 0.68,
    "yawStabilityAssist": 0.78,
    "softAbsStrength": 0.95,
    "softTcStrength": 0.82,
    "airborneLeveling": 0.75,
    "autoShift": true
  }
};

export const F1_2026_PRESET = {
  "id": "f1_2026",
  "name": "Formula 1 (2026 Active-Aero Regulation Spec)",
  "category": "OPEN_WHEEL_F1",
  "chassis": {
    "massKg": 798,
    "dryMassMinKg": 768,
    "dimensions": {
      "wheelbaseM": 3.4,
      "trackFrontM": 1.62,
      "trackRearM": 1.58,
      "widthM": 1.9,
      "lengthM": 5.15,
      "nominalClearanceM": 0.043
    },
    "comLocal": {
      "x": 0.0,
      "y": 0.25,
      "z": 0.153
    },
    "frontWeightDistribution": 0.455,
    "inertiaScale": {
      "pitch": 1.0,
      "yaw": 1.08,
      "roll": 1.05
    },
    "bottomingDragCoeff": 9500.0
  },
  "steering": {
    "maxSteerAngleDeg": 22.0,
    "ackermannFactor": 0.35,
    "steerRateDegPerSec": 185.0
  },
  "suspension": {
    "front": {
      "mountY": 0.347,
      "restLengthM": 0.06,
      "maxTravelM": 0.055,
      "springRateNPerM": 122000,
      "progressiveFactor": 1.85,
      "bumpDamperNsPerM": 6200,
      "reboundDamperNsPerM": 7800,
      "highSpeedDamperRatio": 0.55,
      "highSpeedThresholdMps": 0.35,
      "antiRollBarNPerM": 48000,
      "camberDeg": -3.2
    },
    "rear": {
      "mountY": 0.35,
      "restLengthM": 0.065,
      "maxTravelM": 0.06,
      "springRateNPerM": 138000,
      "progressiveFactor": 1.95,
      "bumpDamperNsPerM": 6800,
      "reboundDamperNsPerM": 8600,
      "highSpeedDamperRatio": 0.55,
      "highSpeedThresholdMps": 0.35,
      "antiRollBarNPerM": 36000,
      "camberDeg": -1.8
    }
  },
  "tires": {
    "compoundName": "Pirelli 18-inch C3 Slick (2026 Narrowed Spec)",
    "front": {
      "radiusM": 0.345,
      "widthM": 0.28,
      "massKg": 17.5,
      "baseMu": 1.68,
      "referenceLoadN": 3200,
      "loadSensitivity": 0.11,
      "pacejkaLat": {
        "B": 13.5,
        "C": 1.45,
        "D": 1.0,
        "E": -0.25
      },
      "pacejkaLong": {
        "B": 15.0,
        "C": 1.55,
        "D": 1.04,
        "E": 0.1
      },
      "peakSlipAngleDeg": 6.2,
      "simcadePlateauFloor": 0.82
    },
    "rear": {
      "radiusM": 0.345,
      "widthM": 0.375,
      "massKg": 19.5,
      "baseMu": 1.74,
      "referenceLoadN": 3600,
      "loadSensitivity": 0.1,
      "pacejkaLat": {
        "B": 13.0,
        "C": 1.45,
        "D": 1.0,
        "E": -0.2
      },
      "pacejkaLong": {
        "B": 15.5,
        "C": 1.55,
        "D": 1.06,
        "E": 0.1
      },
      "peakSlipAngleDeg": 6.5,
      "simcadePlateauFloor": 0.83
    }
  },
  "aerodynamics": {
    "airDensity": 1.225,
    "frontalAreaM2": 1.5,
    "zMode": {
      "cd": 1.04,
      "clFront": 1.42,
      "clRear": 1.78
    },
    "xMode": {
      "cd": 0.6,
      "clFront": 0.78,
      "clRear": 0.96
    },
    "activeAeroSupported": true,
    "autoCloseOnBrake": true,
    "groundEffect": {
      "enabled": true,
      "optimalRideHeightM": 0.032,
      "stallRideHeightM": 0.085,
      "maxBonusFactor": 1.15,
      "minStallFactor": 0.58
    }
  },
  "drivetrain": {
    "layout": "RWD",
    "idleRpm": 3800,
    "maxRpm": 12200,
    "shiftUpRpm": 11750,
    "shiftDownRpm": 8600,
    "engineInertia": 0.14,
    "engineBrakingNm": 95,
    "torqueCurveIceNm": [
      [
        3500,
        210
      ],
      [
        5500,
        310
      ],
      [
        7500,
        375
      ],
      [
        9500,
        405
      ],
      [
        10500,
        400
      ],
      [
        11500,
        365
      ],
      [
        12200,
        330
      ]
    ],
    "hybridSystem": {
      "enabled": true,
      "type": "FIA_2026_MGUK",
      "maxPowerKw": 350,
      "maxTorqueNm": 360,
      "taperStartKmh": 290,
      "taperZeroKmh": 345,
      "overrideZeroKmh": 355
    },
    "gearbox": {
      "shiftTimeSec": 0.015,
      "finalDrive": 3.85,
      "reverseRatio": -3.4,
      "gearRatios": [
        3.18,
        2.48,
        2.02,
        1.7,
        1.47,
        1.31,
        1.2,
        1.12
      ]
    },
    "differentials": {
      "rear": {
        "type": "E_DIFF_LSD",
        "preloadNm": 120,
        "powerLockRatio": 0.42,
        "coastLockRatio": 0.55
      }
    }
  },
  "brakes": {
    "maxBrakeTorqueFrontNm": 5600,
    "maxBrakeTorqueRearNm": 4100,
    "brakeBiasFront": 0.57,
    "handbrakeTorqueRearNm": 1800,
    "handbrakeDisconnectsRear": false
  },
  "naturalDriftWindowDeg": 9.5
};

export const WRC_FORD_PUMA_RALLY1_PRESET = {
  "id": "wrc_ford_puma_rally1",
  "name": "M-Sport Ford Puma Rally1 (WRC 2025-2026 Spec)",
  "category": "WRC_RALLY1",
  "chassis": {
    "massKg": 1230,
    "dryMassMinKg": 1180,
    "dimensions": {
      "wheelbaseM": 2.6,
      "trackFrontM": 1.63,
      "trackRearM": 1.63,
      "widthM": 1.875,
      "lengthM": 4.22,
      "nominalClearanceM": 0.2
    },
    "comLocal": {
      "x": 0.0,
      "y": 0.295,
      "z": -0.104
    },
    "frontWeightDistribution": 0.54,
    "inertiaScale": {
      "pitch": 1.05,
      "yaw": 1.02,
      "roll": 1.06
    },
    "bottomingDragCoeff": 3400.0
  },
  "steering": {
    "maxSteerAngleDeg": 34.0,
    "ackermannFactor": 0.55,
    "steerRateDegPerSec": 230.0
  },
  "suspension": {
    "front": {
      "mountY": 0.324,
      "restLengthM": 0.285,
      "maxTravelM": 0.27,
      "springRateNPerM": 38500,
      "progressiveFactor": 0.95,
      "bumpDamperNsPerM": 4300,
      "reboundDamperNsPerM": 5400,
      "highSpeedDamperRatio": 0.48,
      "highSpeedThresholdMps": 0.75,
      "antiRollBarNPerM": 14000,
      "camberDeg": -1.8
    },
    "rear": {
      "mountY": 0.324,
      "restLengthM": 0.285,
      "maxTravelM": 0.27,
      "springRateNPerM": 33000,
      "progressiveFactor": 1.05,
      "bumpDamperNsPerM": 3800,
      "reboundDamperNsPerM": 4900,
      "highSpeedDamperRatio": 0.48,
      "highSpeedThresholdMps": 0.75,
      "antiRollBarNPerM": 11500,
      "camberDeg": -1.5
    }
  },
  "tires": {
    "compoundName": "Hankook Dynapro R213 WRC Gravel Spec (15-inch)",
    "front": {
      "radiusM": 0.324,
      "widthM": 0.205,
      "massKg": 21.0,
      "baseMu": 1.24,
      "referenceLoadN": 3400,
      "loadSensitivity": 0.08,
      "pacejkaLat": {
        "B": 7.8,
        "C": 1.32,
        "D": 1.0,
        "E": -0.55
      },
      "pacejkaLong": {
        "B": 9.2,
        "C": 1.42,
        "D": 1.05,
        "E": -0.25
      },
      "peakSlipAngleDeg": 12.5,
      "simcadePlateauFloor": 0.91
    },
    "rear": {
      "radiusM": 0.324,
      "widthM": 0.205,
      "massKg": 21.0,
      "baseMu": 1.24,
      "referenceLoadN": 3100,
      "loadSensitivity": 0.08,
      "pacejkaLat": {
        "B": 7.6,
        "C": 1.32,
        "D": 1.0,
        "E": -0.55
      },
      "pacejkaLong": {
        "B": 9.2,
        "C": 1.42,
        "D": 1.05,
        "E": -0.25
      },
      "peakSlipAngleDeg": 13.0,
      "simcadePlateauFloor": 0.92
    }
  },
  "aerodynamics": {
    "airDensity": 1.225,
    "frontalAreaM2": 2.18,
    "zMode": {
      "cd": 0.54,
      "clFront": 0.28,
      "clRear": 0.48
    },
    "xMode": {
      "cd": 0.54,
      "clFront": 0.28,
      "clRear": 0.48
    },
    "activeAeroSupported": false,
    "autoCloseOnBrake": false,
    "groundEffect": {
      "enabled": false,
      "optimalRideHeightM": 0.12,
      "stallRideHeightM": 0.35,
      "maxBonusFactor": 1.0,
      "minStallFactor": 1.0
    }
  },
  "drivetrain": {
    "layout": "AWD",
    "centerTorqueSplitFront": 0.5,
    "centerLockStiffness": 0.85,
    "idleRpm": 1400,
    "maxRpm": 7500,
    "shiftUpRpm": 7050,
    "shiftDownRpm": 4300,
    "engineInertia": 0.24,
    "engineBrakingNm": 115,
    "torqueCurveIceNm": [
      [
        1200,
        220
      ],
      [
        2200,
        345
      ],
      [
        3200,
        435
      ],
      [
        4200,
        445
      ],
      [
        5200,
        425
      ],
      [
        6200,
        395
      ],
      [
        7000,
        360
      ],
      [
        7500,
        315
      ]
    ],
    "hybridSystem": {
      "enabled": false,
      "type": "COMPACT_DYNAMICS_100KW_LEGACY",
      "maxPowerKw": 100,
      "maxTorqueNm": 180,
      "taperStartKmh": 180,
      "taperZeroKmh": 215,
      "overrideZeroKmh": 215
    },
    "gearbox": {
      "shiftTimeSec": 0.05,
      "finalDrive": 4.1,
      "reverseRatio": -3.55,
      "gearRatios": [
        3.08,
        2.24,
        1.72,
        1.37,
        1.11
      ]
    },
    "differentials": {
      "front": {
        "type": "MECH_1_5_WAY_LSD",
        "preloadNm": 90,
        "powerLockRatio": 0.55,
        "coastLockRatio": 0.28
      },
      "rear": {
        "type": "MECH_1_5_WAY_LSD",
        "preloadNm": 110,
        "powerLockRatio": 0.65,
        "coastLockRatio": 0.35
      }
    }
  },
  "brakes": {
    "maxBrakeTorqueFrontNm": 3300,
    "maxBrakeTorqueRearNm": 2600,
    "brakeBiasFront": 0.56,
    "handbrakeTorqueRearNm": 4200,
    "handbrakeDisconnectsRear": true
  },
  "naturalDriftWindowDeg": 27.0,
  "setupVariants": {
    "gravel": {
      "description": "Default WRC Safari/Finland high-clearance 270mm travel setup"
    },
    "tarmac": {
      "description": "WRC Central Europe / Monte Carlo dry tarmac lowered stiffened 18-inch setup",
      "chassis": {
        "dimensions": { "nominalClearanceM": 0.11 }
      },
      "suspension": {
        "front": {
          "mountY": 0.33,
          "restLengthM": 0.155,
          "maxTravelM": 0.145,
          "springRateNPerM": 76000,
          "bumpDamperNsPerM": 5900,
          "reboundDamperNsPerM": 7400,
          "antiRollBarNPerM": 32000,
          "camberDeg": -2.8
        },
        "rear": {
          "mountY": 0.33,
          "restLengthM": 0.155,
          "maxTravelM": 0.145,
          "springRateNPerM": 68000,
          "bumpDamperNsPerM": 5400,
          "reboundDamperNsPerM": 6800,
          "antiRollBarNPerM": 28000,
          "camberDeg": -2.4
        }
      },
      "tires": {
        "compoundName": "Hankook Ventus Z215 WRC 18-inch Tarmac Spec",
        "front": {
          "radiusM": 0.33,
          "widthM": 0.235,
          "baseMu": 1.44,
          "pacejkaLat": {
            "B": 11.2,
            "C": 1.4,
            "D": 1.0,
            "E": -0.3
          },
          "peakSlipAngleDeg": 8.0,
          "simcadePlateauFloor": 0.87
        },
        "rear": {
          "radiusM": 0.33,
          "widthM": 0.235,
          "baseMu": 1.44,
          "pacejkaLat": {
            "B": 11.0,
            "C": 1.4,
            "D": 1.0,
            "E": -0.3
          },
          "peakSlipAngleDeg": 8.2,
          "simcadePlateauFloor": 0.88
        }
      },
      "brakes": {
        "maxBrakeTorqueFrontNm": 4200,
        "maxBrakeTorqueRearNm": 2900,
        "brakeBiasFront": 0.61
      }
    },
    "hybrid_2024": {
      "description": "Legacy 2022-2024 WRC Rally1 500+ hp Hybrid Boost Spec (1260+ kg)",
      "chassis": {
        "massKg": 1290
      },
      "drivetrain": {
        "hybridSystem": {
          "enabled": true
        }
      }
    }
  }
};

export const VEHICLE_PRESETS = {
  [mazda6.id]: mazda6,[polo2009.id]:polo2009,
  vw_polo_r_wrc: rallyPreset('polo'),
  skoda_fabia_r5: rallyPreset('skoda'),
  f1_2026: F1_2026_PRESET,
  wrc_ford_puma_rally1: WRC_FORD_PUMA_RALLY1_PRESET
};

function deepMerge(target, source) {
  if (!source || typeof source !== 'object') return target;
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!target[key] || typeof target[key] !== 'object') {
        target[key] = {};
      }
      deepMerge(target[key], val);
    } else {
      target[key] = Array.isArray(val) ? structuredClone(val) : val;
    }
  }
  return target;
}

/**
 * Factory helper to instantiate a ready-to-step `SimcadeVehicle` from a preset ID.
 *
 * @param {'f1_2026' | 'wrc_ford_puma_rally1' | 'vw_polo_r_wrc' | 'skoda_fabia_r5' | 'mazda6_gg_23'} presetId
 * @param {object} [options]
 * @param {string} [options.setupVariant] - Optional variant key inside `preset.setupVariants` (e.g. `'gravel'`, `'tarmac'`, `'hybrid_2024'`)
 * @param {'pure_sim' | 'simcade_pro' | 'simcade_accessible' | 'arcade_hero' | object} [options.assistPreset='simcade_pro']
 * @param {object} [options.tuningOverrides] - Custom parameter overrides merged on top of the preset
 * @param {object} [options.customSurfaces] - Additional surface types merged into `SURFACES`
 * @param {number} [options.subStepHz=180]
 * @returns {SimcadeVehicle}
 */
export function createVehicleFromPreset(presetId, options = {}) {
  const basePreset = VEHICLE_PRESETS[presetId];
  if (!basePreset) {
    throw new Error(`Unknown vehicle presetId "${presetId}". Available: ${Object.keys(VEHICLE_PRESETS).join(', ')}`);
  }

  const vehicleConfig = structuredClone(basePreset);

  if (options.setupVariant && vehicleConfig.setupVariants && vehicleConfig.setupVariants[options.setupVariant]) {
    const variantPatch = structuredClone(vehicleConfig.setupVariants[options.setupVariant]);
    delete variantPatch.description;
    deepMerge(vehicleConfig, variantPatch);
  }

  if (options.tuningOverrides) {
    deepMerge(vehicleConfig, options.tuningOverrides);
  }

  const assistConfig = typeof options.assistPreset === 'string'
    ? (ASSIST_PRESETS[options.assistPreset] || ASSIST_PRESETS.simcade_pro)
    : (options.assistPreset || ASSIST_PRESETS.simcade_pro);

  const surfaces = structuredClone(SURFACES);
  if (options.customSurfaces) {
    deepMerge(surfaces, options.customSurfaces);
  }

  return new SimcadeVehicle({
    vehicleConfig,
    surfaces,
    assistConfig,
    subStepHz: options.subStepHz || 180
  });
}
