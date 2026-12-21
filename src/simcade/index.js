/**
 * @fileoverview Public SDK Entry Point for Simcade Vehicle Physics (F1 2026 & WRC Ford Puma Rally1).
 */

export { Vec3, Quat, clamp, lerp, smoothstep, DEG2RAD, RAD2DEG } from './math/math3d.js';
export { ChassisRigidBody } from './core/RigidBody.js';
export { SimcadeVehicle } from './core/SimcadeVehicle.js';

export { RaycastSuspensionSystem } from './modules/Suspension.js';
export { SimcadeTireModel } from './modules/TireModel.js';
export { DrivetrainSystem } from './modules/Drivetrain.js';
export { AerodynamicsSystem } from './modules/Aerodynamics.js';
export { SimcadeAssistController } from './modules/SimcadeAssist.js';

export {
  SURFACES,
  ASSIST_PRESETS,
  F1_2026_PRESET,
  WRC_FORD_PUMA_RALLY1_PRESET,
  VEHICLE_PRESETS,
  createVehicleFromPreset
} from './presets/index.js';

export {
  createAnalyticPlaneRaycaster
} from './adapters/threejsBridge.js';
