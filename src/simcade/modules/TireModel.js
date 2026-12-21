/**
 * @fileoverview Simcade Pacejka Magic Formula Tire Model with:
 *   1. Vertical Load Sensitivity (rewarding low CoG, downforce, and soft weight transfer)
 *   2. Tunable Post-Peak Plateau Floor (prevents uncatchable sim "grip cliffs" while preserving tire character)
 *   3. Combined-Slip Friction Ellipse (couples braking/throttle saturation with cornering understeer/oversteer)
 *   4. Implicitly-Stabilized Wheel Spin Integration & Low-Speed Anti-Creep Resting Hold
 */

import { Vec3, clamp, lerp, smoothstep, DEG2RAD } from '../math/math3d.js';

export class SimcadeTireModel {
  /**
   * Evaluate Magic Formula curve normalized to ~1.0 peak, then blend post-peak decay
   * against `plateauFloor` so slides remain progressive and controllable.
   */
  static evaluateSimcadeMagicFormula(slip, B, C, D, E, peakSlipRef, plateauFloor) {
    const absS = Math.abs(slip);
    if (absS < 1e-6) return 0;

    const Bs = B * absS;
    const arg = Bs - E * (Bs - Math.atan(Bs));
    const rawVal = D * Math.sin(C * Math.atan(arg));

    let shapedVal = rawVal;
    if (absS > peakSlipRef && plateauFloor > 0) {
      const floorForce = D * plateauFloor;
      if (shapedVal < floorForce) {
        // Smooth asymptotic floor blend
        shapedVal = lerp(shapedVal, floorForce, 0.85);
      } else {
        // Soften steepness past peak
        const excess = smoothstep(peakSlipRef, peakSlipRef * 3.2, absS);
        const minAllowed = lerp(D, floorForce, excess);
        shapedVal = Math.max(shapedVal, minAllowed);
      }
    }

    return Math.sign(slip) * shapedVal;
  }

  /**
   * Step all 4 tires: integrate wheel spin omega, solve combined slip forces, and apply to rigid body.
   *
   * @param {import('../core/RigidBody.js').ChassisRigidBody} body
   * @param {Array} wheels - Suspension wheel state objects
   * @param {Array<number>} driveTorquesNm - Per-wheel drive torque [FL, FR, RL, RR]
   * @param {Array<number>} brakeTorquesNm - Per-wheel brake torque [FL, FR, RL, RR]
   * @param {object} surfaceRegistry - Map of surfaceId -> surface config
   * @param {number} dt
   */
  step(body, wheels, driveTorquesNm, brakeTorquesNm, surfaceRegistry, dt, gravity = new Vec3(0, -9.81, 0), rallyHandbrakeDrift = false, rallyPowerDrift = false) {
    const totalLoad = wheels.reduce((sum, wheel) => sum + wheel.normalLoadN, 0);
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      const tire = w.tireCfg;
      const radius = tire.radiusM;
      const wheelInertia = 0.5 * (tire.massKg || 18) * radius * radius + 0.35;

      const driveTorque = driveTorquesNm[i] || 0;
      const brakeTorque = Math.max(0, brakeTorquesNm[i] || 0);

      // Airborne wheel spin evolution
      if (!w.isGrounded || w.normalLoadN <= 1) {
        this._stepAirborneWheel(w, driveTorque, brakeTorque, wheelInertia, dt);
        continue;
      }

      const surface = surfaceRegistry[w.surfaceId] || surfaceRegistry.asphalt_dry;

      // 1. Construct wheel tangent basis projected onto the local ground normal plane
      // Remember: steerAngleRad > 0 means Turn Right (+X), rotating local Forward (-Z) toward (+X)
      const sinS = Math.sin(w.steerAngleRad);
      const cosS = Math.cos(w.steerAngleRad);
      const wheelForwardLocal = new Vec3(sinS, 0, -cosS);
      const wheelForwardWorld = body.localToWorldDir(wheelForwardLocal);

      const n = w.contactNormalWorld;
      const tLong = wheelForwardWorld.sub(n.scale(wheelForwardWorld.dot(n))).normalize(wheelForwardWorld);
      // tLat points toward Wheel Right (+X_wheel) in ground plane: tLong (-Z) x n (+Y) = +X
      const tLat = tLong.cross(n).normalize(body.localToWorldDir(new Vec3(cosS, 0, sinS)));

      // 2. Contact patch ground velocity components
      const contactVel = body.getPointVelocityWorld(w.contactPointWorld);
      const vLong = contactVel.dot(tLong);
      const vLat = contactVel.dot(tLat);
      const planarSpeed = Math.hypot(vLong, vLat);

      // 3. Load-sensitive effective friction coefficient mu
      const refLoad = tire.referenceLoadN || 3200;
      const loadSens = tire.loadSensitivity || 0.09;
      const loadDeltaRatio = Math.max(0, (w.normalLoadN - refLoad) / refLoad);
      const loadFactor = clamp(1.0 - loadSens * loadDeltaRatio, 0.72, 1.12);

      const muEff = tire.baseMu * surface.frictionMu * loadFactor * w.contactQuality;
      const maxFrictionForce = muEff * w.normalLoadN;

      // 4. Resolve lateral slip and the grip budget before integrating wheel spin.
      const vDenomLat = Math.max(Math.abs(vLong), 1.4);
      const rawSlipAngleRad = Math.atan2(-vLat, vDenomLat);
      const lowSpeedLatFade = smoothstep(0.15, 1.35, planarSpeed);
      w.slipAngleRad = rawSlipAngleRad * lowSpeedLatFade;

      const pLat = tire.pacejkaLat;
      const surfaceSlipScale = surface.peakSlipAngleScale || 1.0;
      const latStiffScale = (surface.lateralStiffnessScale || 1.0) / surfaceSlipScale;
      const peakSlipRadRef = (tire.peakSlipAngleDeg || 8.0) * DEG2RAD * surfaceSlipScale;
      const latPlateau = clamp((tire.simcadePlateauFloor || 0.85) + (surface.postPeakPlateauBoost || 0), 0.65, 0.98);
      const normFy = SimcadeTireModel.evaluateSimcadeMagicFormula(
        w.slipAngleRad, pLat.B * latStiffScale, pLat.C, pLat.D, pLat.E, peakSlipRadRef, latPlateau
      );

      // 5. Integrate wheel spin with a timestep based on the tire's near-zero
      // slip stiffness. A fixed four steps can overshoot when speed is low.
      const vDenomLong = Math.max(Math.abs(vLong), 1.8);
      const pLong = tire.pacejkaLong;
      const longB = pLong.B / Math.sqrt(surfaceSlipScale);
      const peakSlipRatioRef = 0.14 * (surface.peakSlipAngleScale || 1.0);
      const longPlateau = clamp((tire.simcadePlateauFloor || 0.85) + (surface.postPeakPlateauBoost || 0), 0.65, 0.98);
      // Derivative of reaction torque with respect to spin, divided by inertia.
      const stiffness = longB * pLong.C * pLong.D * maxFrictionForce * radius ** 2 / (vDenomLong * wheelInertia);
      const subSteps = Math.max(4, Math.ceil(dt * stiffness / 0.65));
      const subDt = dt / subSteps;

      let sumFx = 0;
      let sumFy = 0;

      for (let s = 0; s < subSteps; s++) {
        const wheelRimSpeed = w.angularVelocityRad * radius;
        const slipRatio = clamp((wheelRimSpeed - vLong) / vDenomLong, -2.5, 2.5);

        const normFx = SimcadeTireModel.evaluateSimcadeMagicFormula(
          slipRatio,
          longB,
          pLong.C,
          pLong.D,
          pLong.E,
          peakSlipRatioRef,
          longPlateau
        );

        // Sport handbrake: a locked rear contact patch slides rather than
        // generating rolling cornering force. Blend by measured wheel slip.
        const corneringForce = i >= 2 && vLong > 2
          ? normFy * (rallyHandbrakeDrift ? 1 - .62 * smoothstep(.2,.9,-slipRatio)
            : rallyPowerDrift ? 1 - .35 * smoothstep(.12,.70,slipRatio) : 1)
          : normFy;
        const magnitude = Math.hypot(normFx, corneringForce);
        const scaleFx = magnitude > 1.0 ? 1.0 / magnitude : 1.0;
        // Keep the existing 6% lateral grip allowance during combined slip.
        const scaleFy = Math.min(1.0, scaleFx * 1.06);
        const tireFx = normFx * scaleFx * maxFrictionForce;
        const tireFy = corneringForce * scaleFy * maxFrictionForce;
        sumFx += tireFx;
        sumFy += tireFy;
        const rollingResistTorque = (surface.rollingResistance || 0.015) * w.normalLoadN * radius * Math.tanh(w.angularVelocityRad * 0.5);

        // Apply drive torque and tire reaction torque first
        const netActiveTorque = driveTorque - tireFx * radius - rollingResistTorque;
        w.angularVelocityRad += (netActiveTorque / wheelInertia) * subDt;

        // Apply brake torque clamped so it cannot reverse wheel spin sign within a step
        if (brakeTorque > 0) {
          const maxStopDelta = Math.abs(w.angularVelocityRad);
          const brakeDelta = Math.min(maxStopDelta, (brakeTorque / wheelInertia) * subDt);
          w.angularVelocityRad -= Math.sign(w.angularVelocityRad) * brakeDelta;
        }
      }

      w.spinAngleRad = (w.spinAngleRad + w.angularVelocityRad * dt) % (Math.PI * 2000);
      w.slipRatio = clamp((w.angularVelocityRad * radius - vLong) / vDenomLong, -2.5, 2.5);

      // 6. The chassis receives the average of the actual contact forces.
      // This matches the impulse already used to update each wheel's spin.
      let fx = sumFx / subSteps;
      let fy = sumFy / subSteps;

      // Rolling resistance + loose-surface cornering plow drag (gravel/mud/snow)
      const rollDrag = -(surface.rollingResistance || 0.015) * w.normalLoadN * Math.tanh(vLong * 0.8);
      const plowDrag = -(surface.corneringDragPenalty || 0) * w.normalLoadN * Math.abs(Math.sin(w.slipAngleRad)) * Math.tanh(vLong * 0.5);
      fx += rollDrag + plowDrag;

      // 7. Stationary / near-zero speed anti-creep hold when braked or idle
      if (planarSpeed < 1.1 && Math.abs(driveTorque) < 15) {
        const braked = brakeTorque > 50;
        const holdFactor = (1.0 - planarSpeed / 1.1) * (braked ? 1.0 : 0.45);
        const maxHold = maxFrictionForce * 0.85;
        // Static brake friction can oppose the portion of gravity carried by
        // this wheel, even when the contact patch has zero sliding speed.
        const supportedMass = braked ? body.mass * w.normalLoadN / totalLoad : 0;
        const brakeLimit = braked ? Math.min(maxHold, brakeTorque / radius) : maxHold;
        let holdFx = clamp(-vLong * body.mass * 3.5 * holdFactor - supportedMass * gravity.dot(tLong), -brakeLimit, brakeLimit);
        let holdFy = clamp(-vLat * body.mass * 4.5 * holdFactor - supportedMass * gravity.dot(tLat), -maxHold, maxHold);
        const holdMagnitude = Math.hypot(holdFx, holdFy);
        if (holdMagnitude > maxHold) {
          holdFx *= maxHold / holdMagnitude;
          holdFy *= maxHold / holdMagnitude;
        }
        fx = lerp(fx, holdFx, holdFactor * (braked ? 1 : 0.7));
        fy = lerp(fy, holdFy, holdFactor);
      }

      w.longitudinalForceN = fx;
      w.lateralForceN = fy;

      // Compute normalized skid intensity (0..1) for audio squeal, tire marks, and gravel rooster-tails
      const slipRatioExcess = Math.max(0, (Math.abs(w.slipRatio) - peakSlipRatioRef * 0.85) / 0.45);
      const slipAngleExcess = Math.max(0, (Math.abs(w.slipAngleRad) - peakSlipRadRef * 0.75) / (18 * DEG2RAD));
      w.skidIntensity = planarSpeed > 1.5 ? clamp(Math.hypot(slipRatioExcess, slipAngleExcess), 0, 1) : 0;

      // 8. Apply combined tire force at contact patch (with configurable Simcade roll-center height blending)
      // Applying lateral force slightly toward hub height prevents exaggerated narrow-track rollover glitches on kerbs
      const forceApplicationPoint = w.contactPointWorld.addScaled(n, radius * 0.18);
      const totalTireForceWorld = tLong.scale(fx).addScaled(tLat, fy);
      body.addForceAtWorldPoint(totalTireForceWorld, forceApplicationPoint);
    }
  }

  _stepAirborneWheel(w, driveTorque, brakeTorque, wheelInertia, dt) {
    w.slipRatio = 0;
    w.slipAngleRad = 0;
    w.longitudinalForceN = 0;
    w.lateralForceN = 0;
    w.skidIntensity = 0;

    w.angularVelocityRad += ((driveTorque - w.angularVelocityRad * 0.4) / wheelInertia) * dt;
    if (brakeTorque > 0) {
      const brakeDelta = Math.min(Math.abs(w.angularVelocityRad), (brakeTorque / wheelInertia) * dt);
      w.angularVelocityRad -= Math.sign(w.angularVelocityRad) * brakeDelta;
    }
    w.angularVelocityRad = clamp(w.angularVelocityRad, -450, 450);
    w.spinAngleRad = (w.spinAngleRad + w.angularVelocityRad * dt) % (Math.PI * 2000);
  }
}
