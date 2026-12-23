/**
 * @fileoverview 6-DOF Chassis Rigid Body with decoupled Chassis Reference Origin and Center of Mass (CoM).
 *
 * Design Insight:
 *   Visual meshes and wheel hardpoints are authored in Chassis Reference Frame (where y = 0 is the
 *   bottom plank / skid-plate plane, x = 0 is lateral center, z = 0 is wheelbase midpoint).
 *   Physics integration tracks World CoM (`comPosition`), while `comLocal` specifies CoM inside
 *   the Chassis Reference Frame. Lowering CoG or shifting weight balance immediately changes
 *   load transfer lever arms without misaligning 3D meshes in Three.js!
 */

import { Vec3, Quat, clamp } from '../math/math3d.js';

export class ChassisRigidBody {
  /**
   * @param {object} chassisCfg - `vehicleConfig.chassis`
   */
  constructor(chassisCfg) {
    this.updateConfig(chassisCfg);

    this.comPosition = new Vec3(0, 0.5, 0);
    this.quaternion = new Quat(0, 0, 0, 1);
    this.linearVelocity = new Vec3(0, 0, 0);
    this.angularVelocity = new Vec3(0, 0, 0); // World space rad/s

    this.forceAccum = new Vec3(0, 0, 0);
    this.torqueAccum = new Vec3(0, 0, 0);

    this.prevLinearVelocity = new Vec3(0, 0, 0);
    this.localAcceleration = new Vec3(0, 0, 0);
  }

  updateConfig(chassisCfg) {
    this.mass = Math.max(50, chassisCfg.massKg || 1000);
    this.invMass = 1 / this.mass;
    this.comLocal = Vec3.from(chassisCfg.comLocal || { x: 0, y: 0.3, z: 0 });

    const dims = chassisCfg.dimensions || {};
    const width = dims.widthM || 1.88;
    const length = dims.lengthM || 4.30;
    const height = dims.heightM ?? 1.15;

    const scale = chassisCfg.inertiaScale || { pitch: 1, yaw: 1, roll: 1 };
    // Box inertia approximation scaled by empirical chassis mass concentration (~0.78 factor for race cars with centralized mass)
    const centralFactor = 0.78;
    const iPitch = (1 / 12) * this.mass * (height * height + length * length) * centralFactor * (scale.pitch || 1);
    const iYaw   = (1 / 12) * this.mass * (width * width + length * length) * centralFactor * (scale.yaw || 1);
    const iRoll  = (1 / 12) * this.mass * (width * width + height * height) * centralFactor * (scale.roll || 1);

    this.inertiaLocal = new Vec3(iPitch, iYaw, iRoll);
    this.invInertiaLocal = new Vec3(1 / iPitch, 1 / iYaw, 1 / iRoll);

    this.linearDamping = 0.015;
    this.angularDamping = 0.12;
  }

  /**
   * Set pose using the Chassis Reference Origin (matching Three.js car root group position & quaternion).
   */
  setChassisPose(position, quaternion = { x: 0, y: 0, z: 0, w: 1 }) {
    this.quaternion = Quat.from(quaternion).normalizeMut();
    const comOffsetWorld = this.quaternion.rotateVec3(this.comLocal);
    this.comPosition = Vec3.from(position).add(comOffsetWorld);
    this.linearVelocity.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.prevLinearVelocity.set(0, 0, 0);
    this.localAcceleration.set(0, 0, 0);
    this.clearForces();
  }

  /**
   * Get Chassis Reference Origin in World Space (for syncing directly to Three.js car Object3D.position).
   */
  getChassisPosition() {
    const comOffsetWorld = this.quaternion.rotateVec3(this.comLocal);
    return this.comPosition.sub(comOffsetWorld);
  }

  /**
   * Transform a point in Chassis Reference Frame into World Space.
   */
  localToWorldPoint(localPoint) {
    const relToCom = localPoint.sub(this.comLocal);
    return this.comPosition.add(this.quaternion.rotateVec3(relToCom));
  }

  /**
   * Transform a direction vector from Chassis Local Space into World Space.
   */
  localToWorldDir(localDir) {
    return this.quaternion.rotateVec3(localDir);
  }

  /**
   * Transform a direction/velocity vector from World Space into Chassis Local Space.
   */
  worldToLocalDir(worldDir) {
    return this.quaternion.inverseRotateVec3(worldDir);
  }

  /**
   * Compute world velocity of any world point attached to the rigid body:
   * v_point = v_com + omega x (p_world - x_com)
   */
  getPointVelocityWorld(worldPoint) {
    const r = worldPoint.sub(this.comPosition);
    return this.linearVelocity.add(this.angularVelocity.cross(r));
  }

  clearForces() {
    this.forceAccum.set(0, 0, 0);
    this.torqueAccum.set(0, 0, 0);
  }

  addForceAtCom(forceWorld) {
    this.forceAccum.addMut(forceWorld);
  }

  addForceAtWorldPoint(forceWorld, worldPoint) {
    this.forceAccum.addMut(forceWorld);
    const r = worldPoint.sub(this.comPosition);
    this.torqueAccum.addMut(r.cross(forceWorld));
  }

  addTorqueWorld(torqueWorld) {
    this.torqueAccum.addMut(torqueWorld);
  }

  /**
   * Apply I^-1 * v in world space via local diagonal inertia tensor:
   * R * (I_local^-1 * (R^T * v))
   */
  applyInvInertiaWorld(vecWorld) {
    const local = this.quaternion.inverseRotateVec3(vecWorld);
    const scaledLocal = new Vec3(
      local.x * this.invInertiaLocal.x,
      local.y * this.invInertiaLocal.y,
      local.z * this.invInertiaLocal.z
    );
    return this.quaternion.rotateVec3(scaledLocal);
  }

  applyInertiaWorld(vecWorld) {
    const local = this.quaternion.inverseRotateVec3(vecWorld);
    const scaledLocal = new Vec3(
      local.x * this.inertiaLocal.x,
      local.y * this.inertiaLocal.y,
      local.z * this.inertiaLocal.z
    );
    return this.quaternion.rotateVec3(scaledLocal);
  }

  /**
   * Symplectic (semi-implicit) Euler step with gyroscopic term omega x (I * omega).
   */
  integrate(dt, gravityWorld) {
    if (dt <= 0) return;

    this.prevLinearVelocity.copy(this.linearVelocity);

    // 1. Linear velocity update
    const totalAccel = this.forceAccum.scale(this.invMass).add(gravityWorld);
    this.linearVelocity.addMut(totalAccel, dt);
    this.linearVelocity.scaleMut(Math.max(0, 1 - this.linearDamping * dt));

    // Safety velocity cap (~550 km/h) against catastrophic collision impulses
    const speedSq = this.linearVelocity.lengthSq();
    if (speedSq > 155 * 155) {
      this.linearVelocity.scaleMut(155 / Math.sqrt(speedSq));
    }

    // 2. Angular velocity update: I * d(omega)/dt = tau - omega x (I * omega)
    const Iw = this.applyInertiaWorld(this.angularVelocity);
    const gyroTorque = this.angularVelocity.cross(Iw);
    const netTorque = this.torqueAccum.sub(gyroTorque);
    const alphaWorld = this.applyInvInertiaWorld(netTorque);

    this.angularVelocity.addMut(alphaWorld, dt);
    this.angularVelocity.scaleMut(Math.max(0, 1 - this.angularDamping * dt));

    // Clamp extreme angular spin rates for numerical safety
    this.angularVelocity.x = clamp(this.angularVelocity.x, -18, 18);
    this.angularVelocity.y = clamp(this.angularVelocity.y, -18, 18);
    this.angularVelocity.z = clamp(this.angularVelocity.z, -18, 18);

    // 3. Pose update
    this.comPosition.addMut(this.linearVelocity, dt);
    this.quaternion.integrateAngularVelocityMut(this.angularVelocity, dt);

    // 4. Compute felt G-force acceleration in chassis local frame (excluding gravity)
    const dvWorld = this.linearVelocity.sub(this.prevLinearVelocity).scale(1 / dt).sub(gravityWorld);
    const rawLocalAcc = this.worldToLocalDir(dvWorld);
    // Exponential smoothing for clean telemetry/camera G-force readout
    const alphaSmooth = clamp(dt * 22, 0, 1);
    this.localAcceleration.x += (rawLocalAcc.x - this.localAcceleration.x) * alphaSmooth;
    this.localAcceleration.y += (rawLocalAcc.y - this.localAcceleration.y) * alphaSmooth;
    this.localAcceleration.z += (rawLocalAcc.z - this.localAcceleration.z) * alphaSmooth;

    this.clearForces();
  }
}
