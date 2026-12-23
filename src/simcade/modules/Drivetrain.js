/**
 * @fileoverview Engine, Hybrid MGU-K (2026 FIA Active Taper & Override), Sequential Gearbox,
 * RWD/FWD/AWD Center Transfer, 1.5-Way Limited-Slip Differentials (LSD), and WRC Hydraulic Handbrake Disconnect.
 */

import { clamp, lerp } from '../math/math3d.js';

export class DrivetrainSystem {
  constructor(vehicleCfg) {
    this.updateConfig(vehicleCfg);
    this.gear = 1; // -1 = Reverse, 0 = Neutral, 1..N = Forward gears
    this.rpm = this.dtCfg.idleRpm;
    this.shiftTimer = 0;
    this.pendingGear = 1;
    this.reverseHoldTimer = 0;
    this.lastIceTorqueNm = 0;
    this.lastHybridTorqueNm = 0;
    this.lastEngineTorqueNm = 0;
  }

  updateConfig(vehicleCfg) {
    this.dtCfg = vehicleCfg.drivetrain;
    this.brakeCfg = vehicleCfg.brakes;
    this.frontDriveRadius = this.dtCfg.layout === 'FWD' ? vehicleCfg.tires.front.radiusM : 0;
  }

  reset() {
    this.gear = 1;
    this.rpm = this.dtCfg.idleRpm;
    this.shiftTimer = 0;
    this.pendingGear = 1;
    this.reverseHoldTimer = 0;
    this.lastIceTorqueNm = 0;
    this.lastHybridTorqueNm = 0;
    this.lastEngineTorqueNm = 0;
  }

  shiftUp() {
    const maxGear = this.dtCfg.gearbox.gearRatios.length;
    if (this.shiftTimer > 0) return;
    if (this.gear < maxGear) {
      const next = this.gear === -1 ? 1 : this.gear + 1;
      this._beginShift(next);
    }
  }

  shiftDown() {
    if (this.shiftTimer > 0) return;
    if (this.gear > -1) {
      const next = this.gear === 1 ? -1 : this.gear - 1;
      this._beginShift(next);
    }
  }

  setGear(targetGear) {
    if (!Number.isFinite(targetGear)) return;
    const maxGear = this.dtCfg.gearbox.gearRatios.length;
    const clamped = Math.round(clamp(targetGear, -1, maxGear));
    if (clamped !== this.gear) {
      this._beginShift(clamped);
    }
  }

  _beginShift(targetGear) {
    this.pendingGear = targetGear;
    this.shiftTimer = Math.max(0.005, this.dtCfg.gearbox.shiftTimeSec || 0.03);
  }

  getCurrentGearRatio() {
    const gb = this.dtCfg.gearbox;
    if (this.gear === 0) return 0;
    if (this.gear === -1) return gb.reverseRatio || -3.2;
    const idx = clamp(this.gear - 1, 0, gb.gearRatios.length - 1);
    return gb.gearRatios[idx];
  }

  /**
   * Evaluate piecewise-linear ICE torque curve at given RPM.
   */
  sampleIceTorque(rpm) {
    const curve = this.dtCfg.torqueCurveIceNm;
    if (!curve || curve.length === 0) return 300;
    if (rpm <= curve[0][0]) return curve[0][1];
    const last = curve[curve.length - 1];
    if (rpm >= last[0]) return last[1];

    for (let i = 0; i < curve.length - 1; i++) {
      const [r0, t0] = curve[i];
      const [r1, t1] = curve[i + 1];
      if (rpm >= r0 && rpm <= r1) {
        const t = (rpm - r0) / Math.max(1, r1 - r0);
        return lerp(t0, t1, t);
      }
    }
    return last[1];
  }

  /**
   * Evaluate hybrid electric boost torque (supports 2026 FIA F1 350 kW MGU-K taper & manual override).
   */
  sampleHybridTorque(rpm, speedKmh, throttle, hybridOverride) {
    const hyb = this.dtCfg.hybridSystem;
    if (!hyb || !hyb.enabled || throttle <= 0.02 || this.gear <= 0) return 0;

    const taperStart = hyb.taperStartKmh || 290;
    const taperEnd = hybridOverride
      ? (hyb.overrideZeroKmh || 355)
      : (hyb.taperZeroKmh || 345);

    let speedScale = 1.0;
    if (speedKmh > taperStart) {
      speedScale = clamp(1.0 - (speedKmh - taperStart) / Math.max(1, taperEnd - taperStart), 0, 1);
    }

    const availablePowerW = (hyb.maxPowerKw || 100) * 1000 * speedScale;
    const omegaEngine = Math.max(160, (rpm * 2 * Math.PI) / 60);
    const powerLimitedTorque = availablePowerW / omegaEngine;
    return Math.min(hyb.maxTorqueNm || 300, powerLimitedTorque) * throttle;
  }

  /**
   * Step drivetrain and compute 4-wheel drive & brake torques [FL, FR, RL, RR].
   */
  step(inputs, assistMod, wheels, forwardSpeedMps, dt) {
    const gb = this.dtCfg.gearbox;
    const layout = this.dtCfg.layout || 'RWD';
    const speedKmh = Math.abs(forwardSpeedMps) * 3.6;

    // 1. Update active shift timer
    if (this.shiftTimer > 0) {
      this.shiftTimer -= dt;
      if (this.shiftTimer <= 0) {
        this.gear = this.pendingGear;
        this.shiftTimer = 0;
      }
    }

    // 2. Driven wheel average angular speed
    const frontOmega = 0.5 * (wheels[0].angularVelocityRad + wheels[1].angularVelocityRad);
    const rearOmega = 0.5 * (wheels[2].angularVelocityRad + wheels[3].angularVelocityRad);
    const handbrake = clamp(inputs.handbrake || 0, 0, 1);
    const rearDisconnected = handbrake > 0.12 && Boolean(this.brakeCfg.handbrakeDisconnectsRear);
    let drivenOmega = rearOmega;
    if (layout === 'FWD') drivenOmega = frontOmega;
    else if (layout === 'AWD') {
      // A locked, disconnected axle must not trigger a false downshift.
      // Keep the original blended RPM for presets tuned with that model.
      const splitF = rearDisconnected && this.dtCfg.frontRpmOnRearDisconnect
        ? 1 : this.dtCfg.centerTorqueSplitFront ?? 0.5;
      drivenOmega = frontOmega * splitF + rearOmega * (1 - splitF);
    }

    // 3. Automatic transmission helper (including intuitive stationary Reverse <-> 1st switching)
    let effectiveThrottle = clamp(inputs.throttle || 0, 0, 1);
    let effectiveBrake = clamp(inputs.brake || 0, 0, 1);

    if (assistMod.autoShift) {
      this._handleAutoGearbox(inputs, wheels, forwardSpeedMps, dt);
      // In auto-reverse mode, pressing brake when in Reverse acts as reverse throttle if allowAutoReverse triggered it
      if (this.gear === -1 && inputs.autoReverseActive) {
        effectiveBrake = clamp(inputs.throttle || 0, 0, 1);
        effectiveThrottle = effectiveBrake > 0.05 ? 0 : clamp(inputs.brake || 0, 0, 1);
      }
    }

    const gearRatio = this.getCurrentGearRatio();
    const overallRatio = gearRatio * gb.finalDrive;

    // 4. Engine RPM coupling with slip-clutch launch window
    const coupledRpm = Math.abs(drivenOmega * overallRatio) * (60 / (2 * Math.PI));
    const idleRpm = this.dtCfg.idleRpm || 1500;
    const maxRpm = this.dtCfg.maxRpm || 8000;
    const launchCeilingRpm = idleRpm + (maxRpm - idleRpm) * 0.36 * effectiveThrottle;

    const targetRpm = overallRatio === 0
      ? lerp(idleRpm, maxRpm * 0.92, effectiveThrottle)
      : Math.max(idleRpm, coupledRpm, launchCeilingRpm);

    const rpmLerp = clamp(dt * 28, 0, 1);
    this.rpm = clamp(lerp(this.rpm, targetRpm, rpmLerp), idleRpm, maxRpm * 1.02);

    // 5. Compute crankshaft torque (ICE + Hybrid MGU-K - Soft Rev Limiter - Shift Cut)
    const icePeakTorque = this.sampleIceTorque(this.rpm);
    const hybridTorque = this.sampleHybridTorque(this.rpm, speedKmh, effectiveThrottle, Boolean(inputs.hybridOverride));

    // Smooth rev limiter above 98.5% maxRpm
    let limiterScale = 1.0;
    if (this.rpm > maxRpm * 0.985) {
      limiterScale = clamp(1.0 - (this.rpm - maxRpm * 0.985) / (maxRpm * 0.02), 0, 1);
    }

    const shiftScale = this.shiftTimer > 0 ? 0.05 : 1.0;
    const tcScale = assistMod.tcTorqueScale !== undefined ? assistMod.tcTorqueScale : 1.0;

    const grossPositiveTorque = (icePeakTorque * effectiveThrottle + hybridTorque) * limiterScale * shiftScale * tcScale;
    const engineBrakeRatio = clamp((this.rpm - idleRpm) / Math.max(1, maxRpm - idleRpm), 0, 1);
    const coastBrakingTorque = (1 - effectiveThrottle) * (this.dtCfg.engineBrakingNm || 90) * engineBrakeRatio;

    const netCrankTorque = grossPositiveTorque - coastBrakingTorque;

    this.lastIceTorqueNm = icePeakTorque * effectiveThrottle * limiterScale;
    this.lastHybridTorqueNm = hybridTorque * limiterScale;
    this.lastEngineTorqueNm = netCrankTorque;

    // 6. Total wheel axle torque (account for drivetrain mechanical efficiency ~91%)
    const totalWheelTorque = overallRatio !== 0 ? netCrankTorque * overallRatio * 0.91 : 0;

    // 7. Distribute drive torque across axles & 1.5-Way Limited-Slip Differentials
    const driveTorques = [0, 0, 0, 0];
    const diffs = this.dtCfg.differentials || {};

    if (layout === 'RWD') {
      const rearTorque = rearDisconnected ? 0 : totalWheelTorque;
      const [rl, rr] = this._splitAxleTorqueLSD(rearTorque, wheels[2].angularVelocityRad, wheels[3].angularVelocityRad, diffs.rear);
      driveTorques[2] = rl;
      driveTorques[3] = rr;
    } else if (layout === 'FWD') {
      const [fl, fr] = this._splitAxleTorqueLSD(totalWheelTorque, wheels[0].angularVelocityRad, wheels[1].angularVelocityRad, diffs.front);
      driveTorques[0] = fl;
      driveTorques[1] = fr;
    } else {
      // AWD (e.g., WRC Ford Puma Rally1 50:50 center lock + hydraulic handbrake rear disconnect)
      if (rearDisconnected) {
        // WRC Handbrake disconnects rear prop shaft so front wheels stay pulling while rear wheels lock & pivot!
        const frontOnlyTorque = totalWheelTorque * 0.65;
        const [fl, fr] = this._splitAxleTorqueLSD(frontOnlyTorque, wheels[0].angularVelocityRad, wheels[1].angularVelocityRad, diffs.front);
        driveTorques[0] = fl;
        driveTorques[1] = fr;
      } else {
        const baseFrontSplit = this.dtCfg.centerTorqueSplitFront ?? 0.5;
        const centerStiff = this.dtCfg.centerLockStiffness ?? 0.8;
        // Center lock transfers torque away from whichever axle is spinning faster
        const axleOmegaDiff = frontOmega - rearOmega;
        const lockShift = clamp(axleOmegaDiff * 0.08 * centerStiff, -0.32, 0.32) * Math.sign(totalWheelTorque || 1);
        const dynamicFrontSplit = assistMod.rallyPowerDrift && totalWheelTorque > 0
          ? clamp(baseFrontSplit - .15 - lockShift*.3, .22, .55)
          : clamp(baseFrontSplit - lockShift, 0.15, 0.85);

        const frontAxleTorque = totalWheelTorque * dynamicFrontSplit;
        const rearAxleTorque = totalWheelTorque * (1 - dynamicFrontSplit);

        const [fl, fr] = this._splitAxleTorqueLSD(frontAxleTorque, wheels[0].angularVelocityRad, wheels[1].angularVelocityRad, diffs.front);
        const [rl, rr] = this._splitAxleTorqueLSD(rearAxleTorque, wheels[2].angularVelocityRad, wheels[3].angularVelocityRad, diffs.rear);
        driveTorques[0] = fl;
        driveTorques[1] = fr;
        driveTorques[2] = rl;
        driveTorques[3] = rr;
      }
    }

    // 8. Compute 4-wheel brake torques (with Soft ABS modulation; handbrake bypasses ABS on rear wheels!)
    const absScales = assistMod.absWheelScales || [1, 1, 1, 1];
    const fBrakeMax = this.brakeCfg.maxBrakeTorqueFrontNm || 3500;
    const rBrakeMax = this.brakeCfg.maxBrakeTorqueRearNm || 2600;
    const hbTorque = handbrake * (this.brakeCfg.handbrakeTorqueRearNm || 3500);

    const brakeTorques = [
      effectiveBrake * fBrakeMax * absScales[0],
      effectiveBrake * fBrakeMax * absScales[1],
      effectiveBrake * rBrakeMax * absScales[2] + hbTorque,
      effectiveBrake * rBrakeMax * absScales[3] + hbTorque
    ];

    return { driveTorques, brakeTorques };
  }

  _splitAxleTorqueLSD(axleTorque, omegaLeft, omegaRight, lsdCfg) {
    if (!lsdCfg) {
      return [axleTorque * 0.5, axleTorque * 0.5];
    }
    const preload = lsdCfg.preloadNm || 80;
    const lockRatio = axleTorque >= 0 ? (lsdCfg.powerLockRatio ?? 0.45) : (lsdCfg.coastLockRatio ?? 0.35);
    const maxLockTorque = preload + lockRatio * Math.abs(axleTorque);

    const speedDiff = omegaLeft - omegaRight;
    const viscousFactor = clamp(speedDiff * 0.14, -1, 1);
    const transfer = viscousFactor * maxLockTorque * 0.5;

    return [axleTorque * 0.5 - transfer, axleTorque * 0.5 + transfer];
  }

  _handleAutoGearbox(inputs, wheels, forwardSpeedMps, dt) {
    inputs.autoReverseActive = false;
    const rawThrottle = clamp(inputs.throttle || 0, 0, 1);
    const rawBrake = clamp(inputs.brake || 0, 0, 1);

    // Intuitive arcade/simcade stationary Reverse <-> Forward auto toggle
    if (inputs.allowAutoReverse !== false) {
      if (this.gear > 0 && Math.abs(forwardSpeedMps) < 0.25 && rawBrake > 0.55 && rawThrottle < 0.05) {
        this.reverseHoldTimer += dt;
        if (this.reverseHoldTimer > 0.32) {
          this.gear = -1;
          this.shiftTimer = 0;
          this.reverseHoldTimer = 0;
          inputs.autoReverseActive = true;
          return;
        }
      } else {
        this.reverseHoldTimer = 0;
      }

      if (this.gear === -1) {
        if (rawThrottle > 0.15 && Math.abs(forwardSpeedMps) < 0.25) {
          this.gear = 1;
          this.shiftTimer = 0;
          return;
        }
        inputs.autoReverseActive = true;
        return;
      }
    }

    if (this.shiftTimer > 0 || this.gear <= 0) return;

    // Prevent spurious upshifts during excessive wheelspin or mid-air jumps
    const allGrounded = wheels.filter((w) => w.isGrounded).length >= 2;
    const maxSlip = Math.max(
      Math.abs(wheels[0].slipRatio),
      Math.abs(wheels[1].slipRatio),
      Math.abs(wheels[2].slipRatio),
      Math.abs(wheels[3].slipRatio)
    );

    const maxGear = this.dtCfg.gearbox.gearRatios.length;
    if (
      this.gear < maxGear &&
      this.rpm >= (this.dtCfg.shiftUpRpm || this.dtCfg.maxRpm * 0.94) &&
      allGrounded &&
      maxSlip < 0.38
    ) {
      this.shiftUp();
    } else if (
      this.gear > 1 &&
      this.rpm <= (this.dtCfg.shiftDownRpm || this.dtCfg.maxRpm * 0.62)
    ) {
      // A locked front axle can read idle while the car is still at highway speed.
      // Check rolling RPM before re-engaging a lower gear on the road car.
      if (this.frontDriveRadius) {
        const gb = this.dtCfg.gearbox;
        const rollingRpm = Math.abs(forwardSpeedMps) * gb.finalDrive * gb.gearRatios[this.gear - 1]
          * 30 / (Math.PI * this.frontDriveRadius);
        if (rollingRpm > this.dtCfg.shiftDownRpm) return;
      }
      this.shiftDown();
    }
  }
}
