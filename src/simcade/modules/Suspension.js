/**
 * @fileoverview 4-Wheel Raycast Suspension with Progressive Springs, Dual-Rate Asymmetric Dampers,
 * Anti-Roll Bars (ARB), Procedural Surface Roughness, and Simcade Soft Bottoming-Out.
 */

import { Vec3, clamp, proceduralSurfaceBump } from '../math/math3d.js';

export class RaycastSuspensionSystem {
  /**
   * @param {object} vehicleCfg - Full vehicle preset config
   */
  constructor(vehicleCfg) {
    this.wheels = [];
    this.initWheels(vehicleCfg);
  }

  initWheels(vehicleCfg) {
    const dims = vehicleCfg.chassis.dimensions;
    const halfWb = dims.wheelbaseM * 0.5;
    const halfTrackF = dims.trackFrontM * 0.5;
    const halfTrackR = dims.trackRearM * 0.5;

    const frontSusp = vehicleCfg.suspension.front;
    const rearSusp = vehicleCfg.suspension.rear;
    const frontTire = vehicleCfg.tires.front;
    const rearTire = vehicleCfg.tires.rear;

    // Wheel order: 0 = FL, 1 = FR, 2 = RL, 3 = RR
    // Remember Three.js chassis local axes: +X = Right, +Y = Up, -Z = Forward
    const defs = [
      { id: 'FL', index: 0, axle: 'front', side: -1, x: -halfTrackF, y: frontSusp.mountY, z: -halfWb, susp: frontSusp, tire: frontTire },
      { id: 'FR', index: 1, axle: 'front', side: +1, x: +halfTrackF, y: frontSusp.mountY, z: -halfWb, susp: frontSusp, tire: frontTire },
      { id: 'RL', index: 2, axle: 'rear',  side: -1, x: -halfTrackR, y: rearSusp.mountY,  z: +halfWb, susp: rearSusp,  tire: rearTire  },
      { id: 'RR', index: 3, axle: 'rear',  side: +1, x: +halfTrackR, y: rearSusp.mountY,  z: +halfWb, susp: rearSusp,  tire: rearTire  }
    ];

    this.wheels = defs.map((d) => ({
      id: d.id,
      index: d.index,
      axle: d.axle,
      side: d.side,
      mountLocal: new Vec3(d.x, d.y, d.z),
      suspCfg: { ...d.susp },
      tireCfg: { ...d.tire },

      // Dynamic runtime states
      initialized: false,
      isGrounded: false,
      surfaceId: 'asphalt_dry',
      compression: 0,
      prevCompression: 0,
      compressionRatio: 0,
      compressionVelocity: 0,
      strutLength: d.susp.restLengthM,

      springForceN: 0,
      damperForceN: 0,
      arbForceN: 0,
      normalLoadN: 0,

      bottomingIntensity: 0,
      contactQuality: 1.0,

      contactPointWorld: new Vec3(),
      contactNormalWorld: new Vec3(0, 1, 0),
      hubPositionWorld: new Vec3(),

      steerAngleRad: 0,
      angularVelocityRad: 0, // Wheel spin omega (rad/s, >0 = forward roll)
      spinAngleRad: 0,       // Cumulative rotation angle for visual mesh

      slipRatio: 0,
      slipAngleRad: 0,
      longitudinalForceN: 0,
      lateralForceN: 0,
      skidIntensity: 0
    }));
  }

  updateConfig(vehicleCfg) {
    const dims = vehicleCfg.chassis.dimensions;
    const halfWb = dims.wheelbaseM * 0.5;
    const halfTrackF = dims.trackFrontM * 0.5;
    const halfTrackR = dims.trackRearM * 0.5;

    for (const w of this.wheels) {
      const isFront = w.axle === 'front';
      w.suspCfg = { ...(isFront ? vehicleCfg.suspension.front : vehicleCfg.suspension.rear) };
      w.tireCfg = { ...(isFront ? vehicleCfg.tires.front : vehicleCfg.tires.rear) };
      w.mountLocal.set(
        w.side * (isFront ? halfTrackF : halfTrackR),
        w.suspCfg.mountY,
        isFront ? -halfWb : +halfWb
      );
    }
  }

  /**
   * Perform raycasts, compute spring/damper/ARB/bottoming forces, and apply vertical forces to chassis.
   *
   * @param {import('../core/RigidBody.js').ChassisRigidBody} body
   * @param {function} raycastFn - (origin, dir, maxDist) => { hit, distance, point, normal, surfaceId } | null
   * @param {object} surfaceRegistry - Map of surfaceId -> surface parameters
   * @param {object} chassisCfg - vehicleConfig.chassis
   * @param {number} dt
   * @returns {{ groundedCount: number, maxBottomingIntensity: number, avgRideHeightM: number }}
   */
  step(body, raycastFn, surfaceRegistry, chassisCfg, dt) {
    const chassisUp = body.localToWorldDir(new Vec3(0, 1, 0));
    const chassisDown = chassisUp.scale(-1);
    const rayBackoff = 0.25; // Extra upward origin offset to prevent ground-penetration tunneling
    const maxCornerForceCap = body.mass * 9.81 * 4.2;

    let groundedCount = 0;

    // Pass 1: Geometry, raycast, spring + dual-rate damper forces
    for (const w of this.wheels) {
      const cfg = w.suspCfg;
      const radius = w.tireCfg.radiusM;
      const mountWorld = body.localToWorldPoint(w.mountLocal);
      const rayOrigin = mountWorld.addScaled(chassisUp, rayBackoff);
      const maxRayDist = rayBackoff + cfg.restLengthM + radius;

      const hitResult = raycastFn ? raycastFn(rayOrigin, chassisDown, maxRayDist) : null;

      w.prevCompression = w.compression;

      if (hitResult && hitResult.hit && hitResult.distance <= maxRayDist) {
        const surfaceId = hitResult.surfaceId && surfaceRegistry[hitResult.surfaceId]
          ? hitResult.surfaceId
          : 'asphalt_dry';
        const surface = surfaceRegistry[surfaceId];
        w.surfaceId = surfaceId;

        const rawHitPoint = hitResult.point
          ? Vec3.from(hitResult.point)
          : rayOrigin.addScaled(chassisDown, hitResult.distance);
        const hitNormal = hitResult.normal
          ? Vec3.from(hitResult.normal).normalize()
          : new Vec3(0, 1, 0);

        // Inject deterministic spatial surface micro-roughness (vital for F1 vs WRC distinction on low-poly meshes)
        const bumpOffset = proceduralSurfaceBump(
          rawHitPoint.x,
          rawHitPoint.z,
          surface.roughnessFrequency || 0,
          surface.roughnessAmplitude || 0
        );

        const effectiveDist = hitResult.distance - rayBackoff - bumpOffset;
        const rawStrutLen = effectiveDist - radius;

        if (rawStrutLen <= cfg.restLengthM) {
          w.isGrounded = true;
          groundedCount++;

          const minStrutLen = cfg.restLengthM - cfg.maxTravelM;
          const overCompression = Math.max(0, minStrutLen - rawStrutLen);
          w.strutLength = Math.max(minStrutLen, rawStrutLen);
          w.compression = clamp(cfg.restLengthM - w.strutLength, 0, cfg.maxTravelM);
          w.compressionRatio = cfg.maxTravelM > 0 ? w.compression / cfg.maxTravelM : 0;

          // Filtered compression velocity
          const rawVel = w.initialized ? (w.compression - w.prevCompression) / Math.max(dt, 1e-4) : 0;
          w.compressionVelocity = clamp(rawVel, -12, 12);

          // Progressive coil/heave spring: F_s = k * x * (1 + k_prog * (x / x_max)^2)
          const prog = 1 + (cfg.progressiveFactor || 0) * w.compressionRatio * w.compressionRatio;
          w.springForceN = cfg.springRateNPerM * w.compression * prog;

          // Soft Simcade bump-stop & bottoming-out detection (starts ramping at 92% travel)
          if (w.compressionRatio > 0.92 || overCompression > 0) {
            const ratioTerm = Math.max(0, (w.compressionRatio - 0.92) / 0.08);
            const overTerm = clamp(overCompression / 0.025, 0, 1.5);
            w.bottomingIntensity = clamp(ratioTerm * 0.5 + overTerm, 0, 1);
            // Progressive rubber bump-stop force (capped to prevent physics glitches)
            w.springForceN += cfg.springRateNPerM * cfg.maxTravelM * 1.35 * w.bottomingIntensity;
            w.contactQuality = 1.0 - 0.38 * w.bottomingIntensity;
          } else {
            w.bottomingIntensity = 0;
            w.contactQuality = 1.0;
          }

          // Dual-rate asymmetric damper (low-speed body control + high-speed jump blow-off valve)
          const v = w.compressionVelocity;
          const baseDamper = v >= 0 ? cfg.bumpDamperNsPerM : cfg.reboundDamperNsPerM;
          const hsThreshold = cfg.highSpeedThresholdMps || 0.5;
          const hsRatio = cfg.highSpeedDamperRatio !== undefined ? cfg.highSpeedDamperRatio : 0.5;

          let damperForce = 0;
          const absV = Math.abs(v);
          if (absV <= hsThreshold) {
            damperForce = baseDamper * v;
          } else {
            const kneeForce = baseDamper * hsThreshold;
            const highSpeedForce = baseDamper * hsRatio * (absV - hsThreshold);
            damperForce = Math.sign(v) * (kneeForce + highSpeedForce);
          }
          w.damperForceN = damperForce;

          w.contactPointWorld.copy(rawHitPoint).addMut(hitNormal, bumpOffset);
          w.contactNormalWorld.copy(hitNormal);
          w.hubPositionWorld.copy(mountWorld).addMut(chassisDown, w.strutLength);
        } else {
          this._setWheelAirborne(w, mountWorld, chassisDown);
        }
      } else {
        this._setWheelAirborne(w, mountWorld, chassisDown);
      }
      w.initialized = true;
    }

    // Pass 2: Anti-Roll Bars (FL <-> FR and RL <-> RR)
    this._applyAxleAntiRollBar(this.wheels[0], this.wheels[1]);
    this._applyAxleAntiRollBar(this.wheels[2], this.wheels[3]);

    // Pass 3: Apply normal suspension forces + soft bottoming scrape drag to chassis rigid body
    let maxBottoming = 0;
    let rideHeightSum = 0;

    for (const w of this.wheels) {
      if (!w.isGrounded) {
        w.normalLoadN = 0;
        continue;
      }

      const normalAlignment = clamp(chassisUp.dot(w.contactNormalWorld), 0.25, 1.0);
      const rawTotalForce = (w.springForceN + w.damperForceN + w.arbForceN) * normalAlignment;
      w.normalLoadN = clamp(rawTotalForce, 0, maxCornerForceCap);

      if (w.normalLoadN > 0) {
        const normalForceVec = w.contactNormalWorld.scale(w.normalLoadN);
        body.addForceAtWorldPoint(normalForceVec, w.contactPointWorld);
      }

      // Soft bottoming-out plank scrape drag (penalizes F1 on rough gravel without flipping the car)
      if (w.bottomingIntensity > 0.01) {
        maxBottoming = Math.max(maxBottoming, w.bottomingIntensity);
        const pointVel = body.getPointVelocityWorld(w.contactPointWorld);
        const planarVel = pointVel.sub(w.contactNormalWorld.scale(pointVel.dot(w.contactNormalWorld)));
        const speed = planarVel.length();
        if (speed > 0.2) {
          const dragMag = (chassisCfg.bottomingDragCoeff || 4000) * w.bottomingIntensity * 0.25 * clamp(speed / 8, 0.2, 1.5);
          const scrapeForce = planarVel.scale(-dragMag / speed);
          body.addForceAtWorldPoint(scrapeForce, w.contactPointWorld);
        }
      }

      // Instantaneous clearance beneath chassis reference floor plane at this corner
      const clearanceAtCorner = w.tireCfg.radiusM + w.strutLength - w.suspCfg.mountY;
      rideHeightSum += Math.max(0, clearanceAtCorner);
    }

    const avgRideHeightM = groundedCount > 0
      ? rideHeightSum / groundedCount
      : chassisCfg.dimensions.nominalClearanceM || 0.1;

    return {
      groundedCount,
      maxBottomingIntensity: maxBottoming,
      avgRideHeightM
    };
  }

  _applyAxleAntiRollBar(leftWheel, rightWheel) {
    const arbStiffness = leftWheel.suspCfg.antiRollBarNPerM || 0;
    if (arbStiffness <= 0) {
      leftWheel.arbForceN = 0;
      rightWheel.arbForceN = 0;
      return;
    }
    const diff = leftWheel.compression - rightWheel.compression;
    const force = arbStiffness * diff;
    leftWheel.arbForceN = leftWheel.isGrounded ? force : 0;
    rightWheel.arbForceN = rightWheel.isGrounded ? -force : 0;
  }

  _setWheelAirborne(w, mountWorld, chassisDown) {
    w.isGrounded = false;
    w.compression = 0;
    w.compressionRatio = 0;
    w.compressionVelocity = 0;
    w.strutLength = w.suspCfg.restLengthM;
    w.springForceN = 0;
    w.damperForceN = 0;
    w.arbForceN = 0;
    w.normalLoadN = 0;
    w.bottomingIntensity = 0;
    w.contactQuality = 1.0;
    w.skidIntensity = 0;
    w.hubPositionWorld.copy(mountWorld).addMut(chassisDown, w.strutLength);
    w.contactPointWorld.copy(w.hubPositionWorld).addMut(chassisDown, w.tireCfg.radiusM);
  }
}
