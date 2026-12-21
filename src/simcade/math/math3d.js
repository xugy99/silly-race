/**
 * @fileoverview Pure 3D math utilities compatible with Three.js Right-Handed Y-Up coordinate system.
 * Convention:
 *   Local +X = Right
 *   Local +Y = Up
 *   Local -Z = Forward (+Z = Backward)
 * Zero external dependencies so physics can run in main thread, WebWorker, or Node.js headless tests.
 */

export const EPSILON = 1e-6;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(EPSILON, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Lightweight 3D Vector class with Three.js-compatible { x, y, z } layout.
 */
export class Vec3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  static from(v) {
    return new Vec3(v.x || 0, v.y || 0, v.z || 0);
  }

  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }

  clone() {
    return new Vec3(this.x, this.y, this.z);
  }

  add(v) {
    return new Vec3(this.x + v.x, this.y + v.y, this.z + v.z);
  }

  addScaled(v, s) {
    return new Vec3(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }

  addMut(v, scale = 1) {
    this.x += v.x * scale;
    this.y += v.y * scale;
    this.z += v.z * scale;
    return this;
  }

  sub(v) {
    return new Vec3(this.x - v.x, this.y - v.y, this.z - v.z);
  }

  scale(s) {
    return new Vec3(this.x * s, this.y * s, this.z * s);
  }

  scaleMut(s) {
    this.x *= s;
    this.y *= s;
    this.z *= s;
    return this;
  }

  dot(v) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  cross(v) {
    return new Vec3(
      this.y * v.z - this.z * v.y,
      this.z * v.x - this.x * v.z,
      this.x * v.y - this.y * v.x
    );
  }

  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  length() {
    return Math.sqrt(this.lengthSq());
  }

  normalize(fallback = new Vec3(0, 1, 0)) {
    const len = this.length();
    if (len < EPSILON) {
      return fallback.clone();
    }
    return this.scale(1 / len);
  }

  toObject() {
    return { x: this.x, y: this.y, z: this.z };
  }
}

/**
 * Lightweight Quaternion class matching Three.js { x, y, z, w } layout.
 */
export class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  static from(q) {
    return new Quat(q.x || 0, q.y || 0, q.z || 0, q.w !== undefined ? q.w : 1);
  }

  static fromAxisAngle(axis, angleRad) {
    const half = angleRad * 0.5;
    const s = Math.sin(half);
    const n = axis.normalize();
    return new Quat(n.x * s, n.y * s, n.z * s, Math.cos(half));
  }

  set(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }

  copy(q) {
    this.x = q.x;
    this.y = q.y;
    this.z = q.z;
    this.w = q.w;
    return this;
  }

  clone() {
    return new Quat(this.x, this.y, this.z, this.w);
  }

  conjugate() {
    return new Quat(-this.x, -this.y, -this.z, this.w);
  }

  normalizeMut() {
    const len = Math.sqrt(
      this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w
    );
    if (len < EPSILON) {
      this.x = 0;
      this.y = 0;
      this.z = 0;
      this.w = 1;
      return this;
    }
    const inv = 1 / len;
    this.x *= inv;
    this.y *= inv;
    this.z *= inv;
    this.w *= inv;
    return this;
  }

  multiply(q) {
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    const bx = q.x, by = q.y, bz = q.z, bw = q.w;
    return new Quat(
      ax * bw + aw * bx + ay * bz - az * by,
      ay * bw + aw * by + az * bx - ax * bz,
      az * bw + aw * bz + ax * by - ay * bx,
      aw * bw - ax * bx - ay * by - az * bz
    );
  }

  /**
   * Rotate a Vec3 from local space to world space: v' = q * v * q^-1
   */
  rotateVec3(v) {
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    const vx = v.x, vy = v.y, vz = v.z;

    // t = 2 * cross(q.xyz, v)
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);

    return new Vec3(
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx)
    );
  }

  /**
   * Rotate a Vec3 from world space into local space: v_local = q^-1 * v_world * q
   */
  inverseRotateVec3(v) {
    return this.conjugate().rotateVec3(v);
  }

  /**
   * Integrate angular velocity (world space rad/s) over dt:
   * dq/dt = 0.5 * omega_quat * q
   */
  integrateAngularVelocityMut(omegaWorld, dt) {
    const halfDt = 0.5 * dt;
    const ox = omegaWorld.x * halfDt;
    const oy = omegaWorld.y * halfDt;
    const oz = omegaWorld.z * halfDt;

    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;

    this.x += ox * qw + oy * qz - oz * qy;
    this.y += oy * qw + oz * qx - ox * qz;
    this.z += oz * qw + ox * qy - oy * qx;
    this.w += -ox * qx - oy * qy - oz * qz;

    return this.normalizeMut();
  }

  toObject() {
    return { x: this.x, y: this.y, z: this.z, w: this.w };
  }
}

/**
 * Deterministic spatial pseudo-noise for procedural gravel/kerb micro-bumps.
 * Gives smooth continuous surface perturbation even on low-poly Three.js track meshes.
 */
export function proceduralSurfaceBump(worldX, worldZ, frequency, amplitude) {
  if (amplitude <= 0 || frequency <= 0) return 0;
  const fx = worldX * frequency;
  const fz = worldZ * frequency;
  const w1 = Math.sin(fx * 1.37 + fz * 0.91);
  const w2 = Math.cos(fx * 0.73 - fz * 1.53) * 0.6;
  const w3 = Math.sin((fx + fz) * 2.41) * 0.35;
  return amplitude * (w1 + w2 + w3) * (1 / 1.95);
}
