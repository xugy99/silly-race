/**
 * @fileoverview Speed-Squared Aerodynamics including:
 *   - Quadratic Drag Force
 *   - Front & Rear Axle Downforce (directly shifting high-speed aero balance)
 *   - F1 Ground-Effect Floor Ride-Height Envelope (optimal suction window vs stall height)
 *   - 2026 FIA F1 Active Aero ('Z_MODE' High-Downforce Cornering vs 'X_MODE' Low-Drag Straight-Line)
 */

import { Vec3, clamp, lerp } from '../math/math3d.js';

export class AerodynamicsSystem {
  constructor(vehicleCfg) {
    this.updateConfig(vehicleCfg);
    this.reset();
  }

  reset() {
    this.activeMode = 'Z_MODE'; // 'Z_MODE' (cornering default) | 'X_MODE' (low-drag straight)
    this.xModeBlend = 0;        // 0.0 = Z_MODE, 1.0 = X_MODE (smooth flap actuator)

    this.lastDragForceN = 0;
    this.lastDownforceFrontN = 0;
    this.lastDownforceRearN = 0;
    this.lastGroundEffectFactor = 1.0;
  }

  updateConfig(vehicleCfg) {
    this.aeroCfg = vehicleCfg.aerodynamics;
    this.dims = vehicleCfg.chassis.dimensions;
  }

  setActiveAeroMode(mode) {
    if (!this.aeroCfg.activeAeroSupported) {
      this.activeMode = 'Z_MODE';
      return;
    }
    this.activeMode = mode === 'X_MODE' ? 'X_MODE' : 'Z_MODE';
  }

  toggleActiveAeroMode() {
    this.setActiveAeroMode(this.activeMode === 'Z_MODE' ? 'X_MODE' : 'Z_MODE');
    return this.activeMode;
  }

  /**
   * Compute and apply aerodynamic drag and front/rear downforce to the chassis rigid body.
   */
  step(body, inputs, avgRideHeightM, groundedCount, dt) {
    const cfg = this.aeroCfg;

    // Auto-close active aero flaps immediately when driver hits the brakes (real 2026 F1 safety rule)
    if (cfg.activeAeroSupported) {
      if (inputs.activeAeroXMode !== undefined) {
        this.activeMode = inputs.activeAeroXMode ? 'X_MODE' : 'Z_MODE';
      }
      if (cfg.autoCloseOnBrake && (inputs.brake || 0) > 0.08) {
        this.activeMode = 'Z_MODE';
      }
    } else {
      this.activeMode = 'Z_MODE';
    }

    const targetBlend = this.activeMode === 'X_MODE' ? 1.0 : 0.0;
    this.xModeBlend = lerp(this.xModeBlend, targetBlend, clamp(dt * 7.5, 0, 1));

    const zCfg = cfg.zMode;
    const xCfg = cfg.xMode || zCfg;

    const cd = lerp(zCfg.cd, xCfg.cd, this.xModeBlend);
    const clFront = lerp(zCfg.clFront, xCfg.clFront, this.xModeBlend);
    const clRear = lerp(zCfg.clRear, xCfg.clRear, this.xModeBlend);

    // Evaluate F1 Venturi floor ground-effect efficiency vs ride height
    let geFactor = 1.0;
    const ge = cfg.groundEffect;
    if (ge && ge.enabled) {
      if (groundedCount === 0) {
        geFactor = ge.minStallFactor || 0.58;
      } else {
        const optH = ge.optimalRideHeightM || 0.032;
        const stallH = ge.stallRideHeightM || 0.085;
        if (avgRideHeightM <= optH) {
          // Slight loss if choked right onto the asphalt, peak right at optH
          const chokeT = clamp(avgRideHeightM / Math.max(0.008, optH), 0, 1);
          geFactor = lerp(0.96, ge.maxBonusFactor || 1.15, chokeT);
        } else {
          const stallT = clamp((avgRideHeightM - optH) / Math.max(0.01, stallH - optH), 0, 1);
          geFactor = lerp(ge.maxBonusFactor || 1.15, ge.minStallFactor || 0.58, stallT);
        }
      }
    }
    this.lastGroundEffectFactor = geFactor;

    const velWorld = body.linearVelocity;
    const speedSq = velWorld.lengthSq();
    if (speedSq < 0.25) {
      this.lastDragForceN = 0;
      this.lastDownforceFrontN = 0;
      this.lastDownforceRearN = 0;
      return;
    }

    const speed = Math.sqrt(speedSq);
    const rho = cfg.airDensity || 1.225;
    const area = cfg.frontalAreaM2 || 1.6;
    const dynPressureArea = 0.5 * rho * area;

    // 1. Quadratic aerodynamic drag opposing 3D velocity vector
    const dragForceMag = dynPressureArea * cd * speedSq;
    const dragVec = velWorld.scale(-dragForceMag / speed);
    body.addForceAtCom(dragVec);

    // 2. Downforce scales exclusively with forward airspeed component (-Z local)
    const localVel = body.worldToLocalDir(velWorld);
    const forwardSpeed = Math.max(0, -localVel.z);
    const fwdSq = forwardSpeed * forwardSpeed;

    const dfFront = dynPressureArea * clFront * geFactor * fwdSq;
    const dfRear = dynPressureArea * clRear * geFactor * fwdSq;

    const chassisDownWorld = body.localToWorldDir(new Vec3(0, -1, 0));
    const halfWb = (this.dims.wheelbaseM || 3.0) * 0.5;
    const comY = body.comLocal.y;

    const frontAeroPointWorld = body.localToWorldPoint(new Vec3(0, comY, -halfWb));
    const rearAeroPointWorld = body.localToWorldPoint(new Vec3(0, comY, +halfWb));

    body.addForceAtWorldPoint(chassisDownWorld.scale(dfFront), frontAeroPointWorld);
    body.addForceAtWorldPoint(chassisDownWorld.scale(dfRear), rearAeroPointWorld);

    this.lastDragForceN = dragForceMag;
    this.lastDownforceFrontN = dfFront;
    this.lastDownforceRearN = dfRear;
  }
}
