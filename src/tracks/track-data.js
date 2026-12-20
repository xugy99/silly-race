import * as THREE from '../../three.module.js';
import { WORLD_UP, clamp, angleLerp } from '../shared/math.js';
import { crest } from '../race/race-dynamics.mjs';
import { paceNotes } from './courses.mjs';

export function buildTrackData(course, CFG) {
  const {points,scale}=course;
  const pts3=points.map(([x,y,z])=>new THREE.Vector3(x*scale,y,z*scale));
  const curve = new THREE.CatmullRomCurve3(pts3, true, 'centripetal', 0.5);
  const N = CFG.samples;
  if(course.samples)curve.arcLengthDivisions=N*2;
  const div = curve.getSpacedPoints(N);
  div.pop(); // closed curve: last point duplicates the first
  const length = curve.getLength();
  const ds = length / N;
  const pos = div;
  const jumps=course.jumps||[];
  const baseHeight=pos.map(p=>p.y);
  for(const [index,rise,half] of jumps){
    for(let i=0;i<N;i++)pos[i].y+=crest((i-index)*ds,rise,half).height;
  }

  const tan = [], yaw = [], kRaw = [], kSmooth = [], bank = [], up = [], right = [];

  for (let i = 0; i < N; i++) {
    const a = pos[(i - 1 + N) % N], b = pos[(i + 1) % N];
    const t = new THREE.Vector3().subVectors(b, a).normalize();
    tan.push(t);
    yaw.push(Math.atan2(-t.x, -t.z));
  }
  for (let i = 0; i < N; i++) {
    const t0 = tan[(i - 1 + N) % N], t1 = tan[(i + 1) % N];
    kRaw.push((t0.z * t1.x - t0.x * t1.z) / (2 * ds)); // + = left turn
  }
  const R = 8;
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let j = -R; j <= R; j++) s += kRaw[(i + j + N) % N];
    kSmooth.push(s / (2 * R + 1));
  }
  for (let i = 0; i < N; i++) {
    bank.push(clamp(-CFG.bankK * kSmooth[i], -CFG.bankMax, CFG.bankMax));
    const r0 = new THREE.Vector3().crossVectors(tan[i], WORLD_UP).normalize(); // car-right = forward x up
    // Keep the track frame flat: a banked ribbon would sink below the flat
    // terrain on corner insides and grass would poke through the road.
    // Banking lives on as a subtle visual lean on the car meshes instead.
    up.push(WORLD_UP.clone());
    right.push(r0);
  }

  const cum = new Float64Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(pos[i].x-pos[i-1].x,pos[i].z-pos[i-1].z,baseHeight[i]-baseHeight[i-1]);

  // AI target speed profile: corner speed -> braking distance -> accel limit
  const vc = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const k = Math.max(Math.abs(kSmooth[i]), 1e-4);
    vc[i] = Math.min(CFG.vMax, Math.sqrt(CFG.alatMax / k));
  }
  const vSafe = new Float32Array(N);
  for (let i = 0; i < N; i++) vSafe[i] = vc[i];
  for (let i = N - 2; i >= 0; i--)
    vSafe[i] = Math.min(vSafe[i], Math.sqrt(vSafe[i + 1] * vSafe[i + 1] + 2 * CFG.aiBrake * ds));
  for (let i = 1; i < N; i++)
    vSafe[i] = Math.min(vSafe[i], Math.sqrt(vSafe[i - 1] * vSafe[i - 1] + 2 * CFG.aiAccel * ds));
  for (let i = N - 2; i >= 0; i--)
    vSafe[i] = Math.min(vSafe[i], Math.sqrt(vSafe[i + 1] * vSafe[i + 1] + 2 * CFG.aiAccel * ds));

  const kAbs = kSmooth.map(Math.abs);
  const track = { pos, tan, yaw, kSmooth, kAbs, bank, up, right, cum, length, ds, N, vSafe,jumps,baseHeight };
  track.notes = paceNotes(track);
  return Object.assign(track, trackQueries(track));
}

function trackQueries(track) {
  function locateIdx(p, hint) {
    const N = track.N;
    let best = hint, bd = Infinity;
    for (let j = -40; j <= 40; j++) {
      const i = ((hint + j) % N + N) % N;
      const dx = p.x - track.pos[i].x, dz = p.z - track.pos[i].z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    if (bd > 3600) { // far away (warp/respawn): full search
      for (let i = 0; i < N; i++) {
        const dx = p.x - track.pos[i].x, dz = p.z - track.pos[i].z;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }

  function sToIdx(s) {
    return ((Math.floor(s / track.ds) % track.N) + track.N) % track.N;
  }

  const _poseRight = new THREE.Vector3();
  const _poseAng = { yaw: 0, pitch: 0, roll: 0 };
  // Continuous pose along the track: interpolates between samples so moving
  // cars glide instead of jumping from sample to sample.
  function trackPose(s, lat, posOut) {
    const n = track.N;
    const f = s / track.ds;
    const fi = Math.floor(f);
    const fr = f - fi;
    const i = ((fi % n) + n) % n;
    const j = (i + 1) % n;
    posOut.lerpVectors(track.pos[i], track.pos[j], fr);
    _poseRight.lerpVectors(track.right[i], track.right[j], fr).normalize();
    posOut.addScaledVector(_poseRight, lat || 0);
    _poseAng.yaw = angleLerp(track.yaw[i], track.yaw[j], fr);
    const ty = track.tan[i].y + (track.tan[j].y - track.tan[i].y) * fr;
    _poseAng.pitch = Math.asin(clamp(ty, -0.3, 0.3));
    _poseAng.roll = (track.bank[i] + (track.bank[j] - track.bank[i]) * fr) * 0.35;
    return _poseAng;
  }

  function farFromTrack(x, z, minDist) {
    const md2 = minDist * minDist;
    for (let i = 0; i < track.N; i++) {
      const dx = x - track.pos[i].x, dz = z - track.pos[i].z;
      if (dx * dx + dz * dz < md2) return false;
    }
    return true;
  }
  return { locateIdx, sToIdx, trackPose, farFromTrack };
}

// Bounds sampled along the route for large scenery such as mountains and clouds.
export function trackBounds(track) {
  const bounds = new THREE.Box2();
  for (let i = 0; i < track.N; i += 4) {
    bounds.expandByPoint(new THREE.Vector2(track.pos[i].x, track.pos[i].z));
  }
  return bounds;
}
