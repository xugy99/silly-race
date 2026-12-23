/**
 * @fileoverview Main SimcadeVehicle Physics Orchestrator.
 * Coordinates Fixed-Substep Integration across:
 *   1. RaycastSuspensionSystem (springs, dual-rate dampers, ARBs, procedural roughness, soft bottoming)
 *   2. AerodynamicsSystem (drag, front/rear downforce, F1 ground effect, 2026 X/Z active aero)
 *   3. SimcadeAssistController (optimal-slip steering, unrestricted counter-steer, surface-scaled yaw catcher, soft TC/ABS)
 *   4. DrivetrainSystem (ICE curve, 2026 MGU-K taper, sequential gearbox, RWD/AWD 1.5-way LSD, WRC handbrake disconnect)
 *   5. SimcadeTireModel (load-sensitive Magic Formula with post-peak plateau floor & friction ellipse)
 *   6. ChassisRigidBody (6-DOF symplectic integration with decoupled visual origin vs physical CoM)
 */

import { Vec3, Quat, clamp, RAD2DEG } from '../math/math3d.js';
import { ChassisRigidBody } from './RigidBody.js';
import { RaycastSuspensionSystem } from '../modules/Suspension.js';
import { SimcadeTireModel } from '../modules/TireModel.js';
import { DrivetrainSystem } from '../modules/Drivetrain.js';
import { AerodynamicsSystem } from '../modules/Aerodynamics.js';
import { SimcadeAssistController } from '../modules/SimcadeAssist.js';

export class SimcadeVehicle {
  /**
   * @param {object} options
   * @param {object} options.vehicleConfig - Vehicle specification object (e.g., F1_2026 or WRC_FORD_PUMA_RALLY1)
   * @param {object} options.surfaces - Surface registry dictionary (defaults provided via presets)
   * @param {object} [options.assistConfig] - Feel/assist profile (defaults to `simcade_pro`)
   * @param {object} [options.gravity] - World gravity vector `{ x: 0, y: -9.81, z: 0 }`
   * @param {number} [options.subStepHz] - Internal physics frequency (default 180 Hz for rock-solid F1 springs)
   */
  constructor({
    vehicleConfig,
    surfaces,
    assistConfig,
    gravity = { x: 0, y: -9.81, z: 0 },
    subStepHz = 180
  }) {
    if (!vehicleConfig) {
      throw new Error('SimcadeVehicle requires a valid `vehicleConfig` object.');
    }
    if (!surfaces || !surfaces.asphalt_dry) {
      throw new Error('SimcadeVehicle requires a `surfaces` dictionary containing at least `asphalt_dry`.');
    }

    this.config = structuredClone(vehicleConfig);
    this.surfaces = structuredClone(surfaces);
    this.gravity = Vec3.from(gravity);
    this.subStepDt = 1 / clamp(subStepHz, 60, 480);
    this.accumulator = 0;

    this.body = new ChassisRigidBody(this.config.chassis);
    this.suspension = new RaycastSuspensionSystem(this.config);
    this.tires = new SimcadeTireModel();
    this.drivetrain = new DrivetrainSystem(this.config);
    this.aero = new AerodynamicsSystem(this.config);
    this.assists = new SimcadeAssistController(this.config, assistConfig);

    this.inputs = {
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: 0,
      hybridOverride: false,
      activeAeroXMode: undefined,
      allowAutoReverse: true
    };

    this.runtimeState = {
      groundedCount: 0,
      maxBottomingIntensity: 0,
      avgRideHeightM: this.config.chassis.dimensions.nominalClearanceM || 0.1,
      airborneTimeSec: 0
    };
  }

  /**
   * Spawn or reset the vehicle at a given world position & orientation (in Three.js Chassis Reference Origin).
   */
  resetPose(position = { x: 0, y: 0.25, z: 0 }, quaternion = { x: 0, y: 0, z: 0, w: 1 }, raycastFn) {
    this.body.setChassisPose(position, quaternion);
    this.drivetrain.reset();
    this.accumulator = 0;
    this.assists.reset();
    this.aero.reset();
    this.suspension.initWheels(this.config);
    const report = this.suspension.step(this.body, raycastFn, this.surfaces, this.config.chassis, this.subStepDt);
    this.body.clearForces();
    this.runtimeState = {
      groundedCount: report.groundedCount,
      maxBottomingIntensity: report.maxBottomingIntensity,
      avgRideHeightM: report.avgRideHeightM,
      airborneTimeSec: 0
    };
    // With no surface query, the first actual contact must still initialize
    // compression without treating the spawn height as a landing velocity.
    if (!raycastFn) for (const wheel of this.suspension.wheels) wheel.initialized = false;
  }

  /** Spawn at static ride height above a surface point. The given orientation
   * aligns the local up axis with the surface normal and forward with the road.
   */
  resetOnSurface(surfacePoint, orientation, raycastFn) {
    const q = Quat.from(orientation).normalizeMut();
    const up = q.rotateVec3(new Vec3(0, 1, 0));
    const normalWeight = Math.max(0, -this.gravity.dot(up)) * this.body.mass;
    const dims = this.config.chassis.dimensions;
    const frontShare = clamp(0.5 - this.body.comLocal.z / dims.wheelbaseM, 0, 1);
    const clearance = (axle, load) => {
      const suspension = this.config.suspension[axle];
      let lo = 0;
      let hi = suspension.maxTravelM;
      // Invert the progressive spring curve to find the static compression.
      for (let i = 0; i < 24; i++) {
        const compression = (lo + hi) / 2;
        const ratio = compression / suspension.maxTravelM;
        const force = suspension.springRateNPerM * compression * (1 + (suspension.progressiveFactor || 0) * ratio * ratio);
        if (force < load) lo = compression;
        else hi = compression;
      }
      return this.config.tires[axle].radiusM + suspension.restLengthM - (lo + hi) / 2 - suspension.mountY;
    };
    const front = clearance('front', normalWeight * frontShare / 2);
    const rear = clearance('rear', normalWeight * (1 - frontShare) / 2);
    const pitch = Math.atan2(front - rear, dims.wheelbaseM);
    const position = Vec3.from(surfacePoint).addScaled(up, (front + rear) / 2);
    this.resetPose(position, q.multiply(Quat.fromAxisAngle(new Vec3(1, 0, 0), pitch)), raycastFn);
  }

  /**
   * Apply live setup tuning overrides (e.g., garage sliders for springs, ARBs, ride height, wings, diff)
   * without respawning the car!
   */
  applyTuningOverrides(partialConfig) {
    this._deepMerge(this.config, partialConfig);
    this.body.updateConfig(this.config.chassis);
    this.suspension.updateConfig(this.config);
    this.drivetrain.updateConfig(this.config);
    this.aero.updateConfig(this.config);
    this.assists.updateVehicleConfig(this.config);
  }

  setAssistProfile(assistConfig) {
    this.assists.setAssistProfile(assistConfig);
  }

  /**
   * Update control inputs for the current frame.
   * @param {object} controlInputs
   * @param {number} [controlInputs.throttle] - 0..1
   * @param {number} [controlInputs.brake] - 0..1
   * @param {number} [controlInputs.steer] - -1 (Left) .. +1 (Right), matching standard Gamepad axes[0]
   * @param {number} [controlInputs.handbrake] - 0..1
   * @param {boolean} [controlInputs.hybridOverride] - Activate 2026 F1 MGU-K Override Boost
   * @param {boolean} [controlInputs.activeAeroXMode] - Optional explicit X-Mode hold
   * @param {number} [controlInputs.rallySlipTargetDeg] - Optional per-frame Sport rally slide target
   */
  setInputs(controlInputs) {
    Object.assign(this.inputs, controlInputs);
    this.inputs.rallySlipTargetDeg=Number.isFinite(controlInputs.rallySlipTargetDeg) ? clamp(controlInputs.rallySlipTargetDeg,16,34) : undefined;
    for (const key of ['throttle', 'brake', 'steer', 'handbrake']) {
      const value = this.inputs[key];
      this.inputs[key] = Number.isFinite(value) ? clamp(value, key === 'steer' ? -1 : 0, 1) : 0;
    }
  }

  shiftUp() {
    this.drivetrain.shiftUp();
  }

  shiftDown() {
    this.drivetrain.shiftDown();
  }

  setGear(gear) {
    this.drivetrain.setGear(gear);
  }

  toggleActiveAeroMode() {
    return this.aero.toggleActiveAeroMode();
  }

  /**
   * Advance vehicle simulation by `frameDt` seconds using internal fixed-frequency substepping.
   *
   * @param {number} frameDt - Elapsed frame delta time in seconds (e.g. from Three.js Clock.getDelta())
   * @param {function} raycastFn - World ground query `(origin, dir, maxDist) => { hit, distance, point, normal, surfaceId } | null`
   */
  step(frameDt, raycastFn) {
    if (!Number.isFinite(frameDt) || frameDt <= 0) return;
    const clampedFrameDt = clamp(frameDt, 0, 0.1); // Cap spiral-of-death on tab switch
    this.accumulator += clampedFrameDt;

    const h = this.subStepDt;
    let steps = 0;
    const maxSubSteps = 16;

    while (this.accumulator >= h && steps < maxSubSteps) {
      this._stepSingleSubstep(h, raycastFn);
      this.accumulator -= h;
      steps++;
    }

    // If frameDt was smaller than one substep and no step ran, step fractionally or keep accumulator
    if (steps === maxSubSteps) {
      this.accumulator = 0;
    }
  }

  _stepSingleSubstep(dt, raycastFn) {
    // 1. Suspension raycasts & normal forces
    const suspReport = this.suspension.step(
      this.body,
      raycastFn,
      this.surfaces,
      this.config.chassis,
      dt
    );
    this.runtimeState.groundedCount = suspReport.groundedCount;
    this.runtimeState.maxBottomingIntensity = suspReport.maxBottomingIntensity;
    this.runtimeState.avgRideHeightM = suspReport.avgRideHeightM;
    this.runtimeState.airborneTimeSec = suspReport.groundedCount === 0
      ? this.runtimeState.airborneTimeSec + dt
      : 0;

    // 2. Aerodynamics (drag, downforce, ground effect, 2026 active aero)
    this.aero.step(
      this.body,
      this.inputs,
      suspReport.avgRideHeightM,
      suspReport.groundedCount,
      dt
    );

    // 3. Simcade Assist Layer (steering shaping, counter-steer, surface-scaled yaw catcher, soft TC/ABS)
    const assistMod = this.assists.step(
      this.inputs,
      this.body,
      this.suspension.wheels,
      this.surfaces,
      dt
    );

    // 4. Drivetrain (engine, hybrid MGU-K, sequential gearbox, LSDs, brakes & handbrake)
    const localVel = this.body.worldToLocalDir(this.body.linearVelocity);
    const forwardSpeedMps = -localVel.z;
    const { driveTorques, brakeTorques } = this.drivetrain.step(
      this.inputs,
      assistMod,
      this.suspension.wheels,
      forwardSpeedMps,
      dt
    );

    // 5. Tire Model (load-sensitive Simcade Magic Formula + combined-slip friction ellipse)
    this.tires.step(
      this.body,
      this.suspension.wheels,
      driveTorques,
      brakeTorques,
      this.surfaces,
      dt,
      this.gravity,
      assistMod.rallyHandbrakeDrift,
      assistMod.rallyPowerDrift
    );

    // 6. Rigid-body 6-DOF integration
    this.body.integrate(dt, this.gravity);
  }

  /**
   * Build a clean, engine-agnostic telemetry & visual transform snapshot for Three.js meshes,
   * audio synthesis, HUD gauges, camera shake, and particle VFX.
   */
  getTelemetry() {
    const chassisPos = this.body.getChassisPosition();
    const chassisQuat = this.body.quaternion;
    const localVel = this.body.worldToLocalDir(this.body.linearVelocity);
    const forwardSpeedMps = -localVel.z;
    const planarSpeed = Math.hypot(forwardSpeedMps, localVel.x);
    const sideslipDeg = planarSpeed > 1.5 ? Math.atan2(localVel.x, Math.abs(forwardSpeedMps)) * RAD2DEG : 0;

    const wheelSnapshots = this.suspension.wheels.map((w) => {
      // Wheel orientation = ChassisQuat * SteerYaw(-steerAngleRad around +Y) * SpinPitch(-spinAngleRad around +X)
      // Check Spin Sign: rolling Forward (-Z) around +X (Right): right thumb along +X -> fingers curl +Y toward +Z (top moves backward),
      // so forward rolling corresponds to NEGATIVE rotation around +X!
      const qSteer = Quat.fromAxisAngle(new Vec3(0, 1, 0), -w.steerAngleRad);
      const qSpin = Quat.fromAxisAngle(new Vec3(1, 0, 0), -w.spinAngleRad);
      const worldWheelQuat = chassisQuat.multiply(qSteer).multiply(qSpin);
      // Suspension forces used the pre-integration pose; rebuild the hub
      // from its local strut at the same pose as the published chassis.
      const worldHub = this.body.localToWorldPoint(w.mountLocal.add(new Vec3(0, -w.strutLength, 0)));

      return {
        id: w.id,
        axle: w.axle,
        isGrounded: w.isGrounded,
        surfaceId: w.surfaceId,
        worldPosition: worldHub.toObject(),
        worldQuaternion: worldWheelQuat.toObject(),
        contactPoint: w.contactPointWorld.toObject(),
        steerAngleRad: w.steerAngleRad,
        spinAngleRad: w.spinAngleRad,
        angularVelocityRad: w.angularVelocityRad,
        compressionM: w.compression,
        compressionRatio: w.compressionRatio,
        normalLoadN: w.normalLoadN,
        slipRatio: w.slipRatio,
        slipAngleDeg: w.slipAngleRad * RAD2DEG,
        longitudinalForceN: w.longitudinalForceN,
        lateralForceN: w.lateralForceN,
        skidIntensity: w.skidIntensity,
        bottomingIntensity: w.bottomingIntensity
      };
    });

    return {
      vehicleId: this.config.id,
      chassis: {
        position: chassisPos.toObject(),
        quaternion: chassisQuat.toObject(),
        comPosition: this.body.comPosition.toObject(),
        linearVelocity: this.body.linearVelocity.toObject(),
        angularVelocity: this.body.angularVelocity.toObject(),
        speedMps: this.body.linearVelocity.length(),
        speedKmh: this.body.linearVelocity.length() * 3.6,
        forwardSpeedKmh: forwardSpeedMps * 3.6,
        sideslipAngleDeg: sideslipDeg,
        rideHeightM: this.runtimeState.avgRideHeightM,
        gForceLateral: this.body.localAcceleration.x / 9.81,
        gForceLongitudinal: -this.body.localAcceleration.z / 9.81,
        gForceVertical: this.body.localAcceleration.y / 9.81,
        groundedWheelCount: this.runtimeState.groundedCount,
        airborneTimeSec: this.runtimeState.airborneTimeSec,
        isBottomingOut: this.runtimeState.maxBottomingIntensity > 0.05,
        bottomingIntensity: this.runtimeState.maxBottomingIntensity
      },
      drivetrain: {
        gear: this.drivetrain.gear,
        gearLabel: this.drivetrain.gear === -1 ? 'R' : this.drivetrain.gear === 0 ? 'N' : String(this.drivetrain.gear),
        isShifting: this.drivetrain.shiftTimer > 0,
        pendingGear: this.drivetrain.shiftTimer > 0 ? this.drivetrain.pendingGear : this.drivetrain.gear,
        shiftRemainingSec: this.drivetrain.shiftTimer,
        rpm: this.drivetrain.rpm,
        maxRpm: this.config.drivetrain.maxRpm,
        normalizedRpm: this.drivetrain.rpm / this.config.drivetrain.maxRpm,
        iceTorqueNm: this.drivetrain.lastIceTorqueNm,
        hybridTorqueNm: this.drivetrain.lastHybridTorqueNm,
        netEngineTorqueNm: this.drivetrain.lastEngineTorqueNm
      },
      aerodynamics: {
        activeMode: this.aero.activeMode,
        xModeFlapBlend: this.aero.xModeBlend,
        dragForceN: this.aero.lastDragForceN,
        downforceFrontN: this.aero.lastDownforceFrontN,
        downforceRearN: this.aero.lastDownforceRearN,
        totalDownforceN: this.aero.lastDownforceFrontN + this.aero.lastDownforceRearN,
        groundEffectEfficiency: this.aero.lastGroundEffectFactor
      },
      assists: { ...this.assists.telemetry },
      wheels: wheelSnapshots
    };
  }

  _deepMerge(target, source) {
    if (!source || typeof source !== 'object') return target;
    for (const key of Object.keys(source)) {
      const val = source[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if (!target[key] || typeof target[key] !== 'object') {
          target[key] = {};
        }
        this._deepMerge(target[key], val);
      } else {
        target[key] = Array.isArray(val) ? structuredClone(val) : val;
      }
    }
    return target;
  }
}
