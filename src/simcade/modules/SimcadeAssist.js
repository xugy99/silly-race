/**
 * @fileoverview The Simcade Feel & Assist Architecture ("爽玩" vs "真实物理" Balance Layer).
 *
 * Crucial Engineering Principle:
 *   Never fake movement with kinematic rails! All vehicle motion remains 100% driven by tire/aero/suspension
 *   forces, so every garage parameter (mass, CoG, spring rate, ARB, wing angle, diff lock, surface mu)
 *   genuinely transforms car behavior.
 *
 *   Instead, this module bridges the gap between a keyboard/gamepad thumbstick and real-world G-force proprioception via:
 *     1. Optimal-Slip Speed-Sensitive Steering (prevents instant front-tire saturation at 280 km/h while
 *        preserving 100% unrestricted lock whenever counter-steering!)
 *     2. Proportional Auto Counter-Steer Bias (helps catch rapid rear slides intuitively)
 *     3. Surface-Mu & Grounded-Scaled Yaw Spin Catcher (activates ONLY outside the car's natural drift window,
 *        and scales strictly by surface friction mu + grounded wheel ratio so ice and jumps never feel fake!)
 *     4. Surface-Aware Soft ABS & Soft TC (allows loose gravel wheelspin to dig in, prevents binary keyboard spinouts)
 *     5. Subtle Mid-Air Jump Attitude Damping (for heroic WRC Finland jumps without nose-dive crashes)
 */

import { Vec3, clamp, lerp, smoothstep, DEG2RAD, RAD2DEG } from '../math/math3d.js';

export class SimcadeAssistController {
  constructor(vehicleCfg, assistCfg) {
    this.updateVehicleConfig(vehicleCfg);
    this.setAssistProfile(assistCfg);
    this.reset();
  }

  reset() {
    this.currentSteerNormalized = 0;
    this.prevSideslipRad = 0;
    this.driftIntentTime = 0;
    this.driftDirection = 0;
    this.driftRecoveryTime = 0;

    this.telemetry = {
      effectiveSteerDeg: 0,
      counterSteerContributionDeg: 0,
      yawAssistTorqueNm: 0,
      tcIntervention: 0,
      absIntervention: 0,
      driftActive: false
    };
  }

  updateVehicleConfig(vehicleCfg) {
    this.steerCfg = vehicleCfg.steering;
    this.frontDrive = vehicleCfg.drivetrain?.layout === 'FWD';
    this.rallyCar = ['WRC_RALLY1','WRC','R5'].includes(vehicleCfg.category);
    this.frontTireCfg = vehicleCfg.tires.front;
    this.wheelbaseM = vehicleCfg.chassis.dimensions.wheelbaseM;
    this.naturalDriftWindowRad = (vehicleCfg.naturalDriftWindowDeg || 15.0) * DEG2RAD;
  }

  setAssistProfile(assistCfg) {
    this.cfg = {
      id: 'simcade_pro',
      speedSteeringSensitivity: 0.65,
      optimalSlipHeadroom: 1.65,
      counterSteerAssist: 0.36,
      yawStabilityAssist: 0.38,
      softAbsStrength: 0.65,
      softTcStrength: 0.45,
      airborneLeveling: 0.35,
      autoShift: true,
      ...(assistCfg || {})
    };
  }

  /**
   * Process raw player inputs, apply steering Ackermann geometry to front wheels,
   * compute TC/ABS modulation, and apply surface-bounded yaw/airborne stability moments.
   */
  step(rawInputs, body, wheels, surfaceRegistry, dt) {
    const maxSteerRad = (this.steerCfg.maxSteerAngleDeg || 28) * DEG2RAD;
    const steerRateNorm = ((this.steerCfg.steerRateDegPerSec || 200) * DEG2RAD) / Math.max(0.1, maxSteerRad);

    // 1. Smooth raw keyboard/gamepad steering input rate
    const targetRawSteer = clamp(rawInputs.steer || 0, -1, 1); // +1 = Right, -1 = Left
    const maxDelta = steerRateNorm * dt * (Math.abs(targetRawSteer) < Math.abs(this.currentSteerNormalized) ? 1.45 : 1.0);
    this.currentSteerNormalized += clamp(targetRawSteer - this.currentSteerNormalized, -maxDelta, maxDelta);

    // 2. Measure chassis local velocity & chassis sideslip angle beta
    const localVel = body.worldToLocalDir(body.linearVelocity);
    const forwardSpeed = -localVel.z; // >0 moving forward (-Z)
    const rightSpeed = localVel.x;    // >0 sliding right (+X)
    const planarSpeed = Math.hypot(forwardSpeed, rightSpeed);

    // betaRight > 0 means tail is sliding to the Right (+X), requiring Right (+1) counter-steer!
    const betaRightRad = planarSpeed > 2.0 && forwardSpeed > 0.5
      ? Math.atan2(rightSpeed, Math.max(1.5, forwardSpeed))
      : 0;
    const betaRate = (betaRightRad - this.prevSideslipRad) / Math.max(dt, 1e-4);
    this.prevSideslipRad = betaRightRad;
    // Sport rally only: give a deliberate handbrake flick room to rotate, then
    // catch the slide progressively. Never overwrite velocity or orientation.
    const sportRally = this.cfg.id === 'arcade_hero' && this.rallyCar;
    const wasDrifting = this.driftDirection !== 0;
    const driftRequested = sportRally && forwardSpeed > 5 && rawInputs.brake < .18;
    const brakePull = driftRequested && rawInputs.handbrake > .12 && Math.abs(targetRawSteer) > .07;
    if (brakePull) {
      if (!this.driftDirection) this.driftDirection = -Math.sign(targetRawSteer);
      this.driftIntentTime = .65;
    } else if (driftRequested && this.driftDirection && rawInputs.throttle > .16) {
      this.driftIntentTime = .28;
    } else if (!driftRequested || rawInputs.throttle < .08) {
      this.driftIntentTime = 0;
    } else this.driftIntentTime = Math.max(0, this.driftIntentTime - dt);
    if (this.driftIntentTime <= 0) this.driftDirection = 0;
    const intentionalDrift = driftRequested && this.driftIntentTime > 0;
    const driftEntry = intentionalDrift && rawInputs.handbrake > .12;
    const driftHold = intentionalDrift && !driftEntry && rawInputs.throttle > .16;
    if (wasDrifting && !intentionalDrift && sportRally) this.driftRecoveryTime = 2.0;
    else this.driftRecoveryTime = Math.max(0,this.driftRecoveryTime-dt);
    const driftRecovering=sportRally&&!intentionalDrift&&this.driftRecoveryTime>0;

    // Average grounded surface parameters
    let groundedCount = 0;
    let avgSurfaceMu = 0;
    let avgSlipScale = 0;
    let avgTcTarget = 0;

    for (const w of wheels) {
      if (w.isGrounded) {
        groundedCount++;
        const surf = surfaceRegistry[w.surfaceId] || surfaceRegistry.asphalt_dry;
        avgSurfaceMu += surf.frictionMu;
        avgSlipScale += surf.peakSlipAngleScale || 1.0;
        avgTcTarget += surf.tcSlipTarget || 0.18;
      }
    }

    const groundedRatio = groundedCount / 4;
    if (groundedCount > 0) {
      avgSurfaceMu /= groundedCount;
      avgSlipScale /= groundedCount;
      avgTcTarget /= groundedCount;
    } else {
      avgSurfaceMu = 1.0;
      avgSlipScale = 1.0;
      avgTcTarget = 0.2;
    }

    // 3. Optimal-Slip Speed-Sensitive Steering (NEVER limits counter-steer!)
    let playerSteerRad = this.currentSteerNormalized * maxSteerRad;
    if (this.cfg.speedSteeringSensitivity > 0 && forwardSpeed > 8.0 && !driftEntry) {
      const isCounterSteering = betaRightRad * playerSteerRad > 0 && Math.abs(betaRightRad) > 3 * DEG2RAD;
      if (!isCounterSteering) {
        const peakSlipRad = (this.frontTireCfg.peakSlipAngleDeg || 7.5) * DEG2RAD * avgSlipScale;
        const kinematicAckermann = Math.atan((this.wheelbaseM * avgSurfaceMu * 9.81 * 1.35) / Math.max(64, forwardSpeed * forwardSpeed));
        const maxOptimalTurnIn = clamp(
          kinematicAckermann + peakSlipRad * (this.cfg.optimalSlipHeadroom || 1.6),
          maxSteerRad * 0.18,
          maxSteerRad
        );
        const speedWeight = smoothstep(10, 58, forwardSpeed) * this.cfg.speedSteeringSensitivity;
        const dynamicLimit = lerp(maxSteerRad, maxOptimalTurnIn, speedWeight);
        playerSteerRad = clamp(playerSteerRad, -dynamicLimit, dynamicLimit);
      }
    }

    // 4. Proportional Auto Counter-Steer Bias
    let counterSteerRad = 0;
    if (this.cfg.counterSteerAssist > 0 && forwardSpeed > 4.5 && groundedRatio >= 0.5) {
      const slideActivation = intentionalDrift
        ? smoothstep(19 * DEG2RAD, 36 * DEG2RAD, Math.abs(betaRightRad))
        : smoothstep(2.2 * DEG2RAD, 9.0 * DEG2RAD, Math.abs(betaRightRad));
      const rawCs = (betaRightRad + betaRate * 0.055) * this.cfg.counterSteerAssist * 1.15 * slideActivation;
      counterSteerRad = clamp(rawCs, -maxSteerRad * 0.65, maxSteerRad * 0.65);
    }

    const centerSteerRad = clamp(playerSteerRad + counterSteerRad, -maxSteerRad, maxSteerRad);

    // Apply Ackermann steering geometry to FL (wheels[0]) and FR (wheels[1])
    this._applyAckermannSteering(wheels[0], wheels[1], centerSteerRad);

    // 5. Surface-Mu Scaled Yaw Spin Catcher (only activates beyond naturalDriftWindowRad when diverging!)
    let yawAssistTorqueNm = 0;
    if (this.cfg.yawStabilityAssist > 0 && groundedRatio > 0 && forwardSpeed > 5.0) {
      const absBeta = Math.abs(betaRightRad);
      const isDiverging = betaRightRad * betaRate > -0.05;
      // Pull handbrake temporarily widens drift freedom so hairpin flicks are never fought by stability control!
      const handbrakeFreedom = 1 + clamp(rawInputs.handbrake || 0, 0, 1) * 0.85;
      const driftWindow = this.naturalDriftWindowRad * (intentionalDrift ? 1.1 : handbrakeFreedom);

      if (driftHold && groundedCount >= 3) {
        // Maintain a requested physical side-slip angle under power, rather
        // than silently straightening the car. Opposite lock trims the angle.
        const opposite = targetRawSteer * this.driftDirection > 0;
        const manualTargetDeg = Math.abs(targetRawSteer)<.04 ? 15 + 3*avgSurfaceMu
          : opposite ? 14 + 3*avgSurfaceMu : 16 + 6*avgSurfaceMu;
        const targetDeg = Number.isFinite(rawInputs.rallySlipTargetDeg)
          ? clamp(rawInputs.rallySlipTargetDeg,16,34) : manualTargetDeg;
        const targetBeta = this.driftDirection * targetDeg * DEG2RAD;
        const maxMoment = body.mass * 9.81 * avgSurfaceMu * groundedRatio * this.wheelbaseM * .42;
        const control = (targetBeta - betaRightRad) * 4.2 - betaRate * .36;
        yawAssistTorqueNm = clamp(control * maxMoment * this.cfg.yawStabilityAssist, -maxMoment*.75, maxMoment*.75);
        body.addTorqueWorld(body.localToWorldDir(new Vec3(0, 1, 0)).scale(yawAssistTorqueNm));
      } else if (driftRecovering && groundedCount>=3) {
        const maxMoment=body.mass*9.81*avgSurfaceMu*groundedRatio*this.wheelbaseM*.42;
        const control=-betaRightRad*3.0-betaRate*.85;
        yawAssistTorqueNm=clamp(control*maxMoment*this.cfg.yawStabilityAssist,-maxMoment*.65,maxMoment*.65);
        body.addTorqueWorld(body.localToWorldDir(new Vec3(0,1,0)).scale(yawAssistTorqueNm));
      } else if (absBeta > driftWindow * 0.72 && isDiverging) {
        const excessRatio = smoothstep(driftWindow * 0.72, driftWindow * 1.65, absBeta);
        // Remember: right slide (betaRightRad > 0) means car rotated Left (+omega_y > 0), so restoring torque around +Y must be NEGATIVE!
        const localOmega = body.worldToLocalDir(body.angularVelocity);
        const restoringSign = -Math.sign(betaRightRad);
        const dampingTerm = -localOmega.y * 0.35;

        // Strictly cap torque by available surface friction mu * groundedRatio so ice & jumps remain 100% authentic!
        const maxPhysicalMoment = body.mass * 9.81 * avgSurfaceMu * groundedRatio * (this.wheelbaseM * 0.42);
        const rawMoment = (restoringSign * excessRatio * 0.85 + dampingTerm * excessRatio) * maxPhysicalMoment * this.cfg.yawStabilityAssist;
        yawAssistTorqueNm = clamp(rawMoment, -maxPhysicalMoment * 0.75, maxPhysicalMoment * 0.75);

        const chassisUpWorld = body.localToWorldDir(new Vec3(0, 1, 0));
        body.addTorqueWorld(chassisUpWorld.scale(yawAssistTorqueNm));
      }
    }

    // 6. Subtle Mid-Air Jump Attitude Damping (prevents frustrating end-over-end tumbles on WRC crests)
    if (groundedCount === 0 && this.cfg.airborneLeveling > 0) {
      const localOmega = body.worldToLocalDir(body.angularVelocity);
      const chassisUp = body.localToWorldDir(new Vec3(0, 1, 0));
      const worldUp = new Vec3(0, 1, 0);
      // Cross product chassisUp x worldUp gives shortest axis to level pitch/roll without altering yaw heading!
      const levelAxisWorld = chassisUp.cross(worldUp);
      const levelStrength = body.mass * 4.2 * this.cfg.airborneLeveling;
      const airDampLocal = new Vec3(
        -localOmega.x * body.inertiaLocal.x * 1.4 * this.cfg.airborneLeveling,
        -localOmega.y * body.inertiaLocal.y * 0.25 * this.cfg.airborneLeveling,
        -localOmega.z * body.inertiaLocal.z * 1.6 * this.cfg.airborneLeveling
      );
      body.addTorqueWorld(levelAxisWorld.scale(levelStrength).add(body.localToWorldDir(airDampLocal)));
    }

    // 7. Surface-Aware Soft TC & Soft ABS
    let tcTorqueScale = 1.0;
    let tcIntervention = 0;
    if (this.cfg.softTcStrength > 0 && (rawInputs.throttle || 0) > 0.1 && forwardSpeed > 1.5) {
      const maxPosSlip = Math.max(
        wheels[0].isGrounded ? wheels[0].slipRatio : 0,
        wheels[1].isGrounded ? wheels[1].slipRatio : 0,
        wheels[2].isGrounded ? wheels[2].slipRatio : 0,
        wheels[3].isGrounded ? wheels[3].slipRatio : 0
      );
      const frontSlip = Math.max(0,...wheels.slice(0,2).filter(w=>w.isGrounded).map(w=>w.slipRatio));
      const rearSlip = Math.max(0,...wheels.slice(2).filter(w=>w.isGrounded).map(w=>w.slipRatio));
      const slipError = driftHold
        ? Math.max(frontSlip-avgTcTarget,(rearSlip-avgTcTarget-.45)*.4)
        : (this.frontDrive ? frontSlip : maxPosSlip)-avgTcTarget;
      if (slipError > 0) {
        const excess = clamp(slipError / 0.65, 0, 1);
        tcIntervention = excess * this.cfg.softTcStrength;
        tcTorqueScale = clamp(1.0 - tcIntervention * 0.78, 0.22, 1.0);
      }
    }

    const absWheelScales = [1, 1, 1, 1];
    let absIntervention = 0;
    if (this.cfg.softAbsStrength > 0 && (rawInputs.brake || 0) > 0.08 && planarSpeed > 2.2) {
      const lockThreshold = -0.18 * avgSlipScale;
      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        if (w.isGrounded && w.slipRatio < lockThreshold) {
          const lockExcess = clamp((lockThreshold - w.slipRatio) / 0.55, 0, 1);
          const cut = lockExcess * this.cfg.softAbsStrength;
          absWheelScales[i] = clamp(1.0 - cut * 0.85, 0.15, 1.0);
          absIntervention = Math.max(absIntervention, cut);
        }
      }
    }

    this.telemetry.effectiveSteerDeg = centerSteerRad * RAD2DEG;
    this.telemetry.counterSteerContributionDeg = counterSteerRad * RAD2DEG;
    this.telemetry.yawAssistTorqueNm = yawAssistTorqueNm;
    this.telemetry.tcIntervention = tcIntervention;
    this.telemetry.absIntervention = absIntervention;
    this.telemetry.driftActive = intentionalDrift;

    return {
      tcTorqueScale,
      absWheelScales,
      rallyHandbrakeDrift: driftEntry,
      rallyPowerDrift: driftHold,
      autoShift: Boolean(this.cfg.autoShift)
    };
  }

  _applyAckermannSteering(flWheel, frWheel, centerSteerRad) {
    const ack = this.steerCfg.ackermannFactor ?? 0.4;
    if (Math.abs(centerSteerRad) < 1e-5) {
      flWheel.steerAngleRad = 0;
      frWheel.steerAngleRad = 0;
      return;
    }
    // Inside wheel steers slightly more than outside wheel
    const insideBoost = 1 + ack * 0.16;
    const outsideScale = 1 - ack * 0.12;
    if (centerSteerRad > 0) {
      // Turning Right: FR is inside wheel, FL is outside wheel
      frWheel.steerAngleRad = centerSteerRad * insideBoost;
      flWheel.steerAngleRad = centerSteerRad * outsideScale;
    } else {
      // Turning Left: FL is inside wheel, FR is outside wheel
      flWheel.steerAngleRad = centerSteerRad * insideBoost;
      frWheel.steerAngleRad = centerSteerRad * outsideScale;
    }
  }
}
