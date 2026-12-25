// The native rally driver must give the same pedals and steering as the web game for the same view of the road.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const web = process.env.OCTANE_WEB ?? [join(homedir(), 'src/silly-race'), join(root, '..')].find(p => existsSync(join(p, 'src/race/rally-autopilot.mjs')));
const { createRallyAutopilot } = await import(pathToFileURL(join(web, 'src/race/rally-autopilot.mjs')));
const TOLERANCE = 1e-9, SECONDS = 150;
const limits = { puma: [2.85, 3.2, .014], skoda: [2.91, 3.2, .013], polo: [2.8, 3.05, .013] }; // src/race/simcade-autopilot.mjs
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let folder;

before(() => {
  folder = mkdtempSync(join(tmpdir(), 'octane-rally-'));
  execFileSync('c++', ['-std=c++20', '-O2', join(root, 'Tests/rally_test.cpp'), '-o', join(folder, 'rally-test')]);
  execFileSync('python3', [join(root, 'Tests/circuits.py'), '--write', folder, 'alpine']);
});
after(() => rmSync(folder, { recursive: true, force: true }));

for (const [car, [lateralAccel, brakingAccel, driftEntryPeak]] of Object.entries(limits)) test(`${car} drives Alpine Pass like the web game`, () => {
  const [head, ...rows] = execFileSync(join(folder, 'rally-test'), [join(folder, 'alpine/Circuit.bin'), car, String(SECONDS)], { maxBuffer: 1e9 }).toString().trim().split('\n').map(line => line.trim().split(' ').map(Number));
  const [length, halfWidth, N, wheelbase, maxSteer] = head, vector = ([x, y, z]) => ({ x, y, z }), samples = rows.splice(0, N);
  const track = { N, length, ds: length / N, pos: samples.map(vector), right: samples.map(s => vector(s.slice(3))), kSmooth: samples.map(s => s[6]), sToIdx: s => ((Math.floor(s / (length / N)) % N) + N) % N };
  const drive = createRallyAutopilot({
    track, halfWidth, snow: true, wrc: true, maxSpeed: 38, lateralAccel, brakingAccel, driftEntryPeak,
    steerFor: (player, error, distance) => Math.abs(error) > Math.PI / 2 ? -Math.sign(error) : clamp(-Math.atan(2 * wheelbase * Math.sin(error) / Math.max(3, distance)) / (maxSteer * Math.PI / 180) * 2.1, -1, 1)
  });
  let worst = 0, slides = 0;
  rows.forEach((row, tick) => {
    const [x, y, z, idx, grounded, s, lat, yaw, speed, drift, vx, vy, vz, ...native] = row;
    const own = drive({ pos: { x, y, z }, idx, s, lat, yaw, speed, drift }, [], false, { dt: 1 / 120, telemetry: { setupVariant: 'snow', chassis: { groundedWheelCount: grounded, linearVelocity: { x: vx, y: vy, z: vz } } } });
    [own.steering, own.throttle, own.brake, own.handbrake, own.rallySlipTargetDeg ?? 0].forEach((v, i) => { const off = Math.abs(v - native[i]); worst = Math.max(worst, off); assert.ok(off < TOLERANCE, `tick ${tick}, output ${i}: web ${v}, native ${native[i]}`); });
    slides += native[4] > 0;
  });
  assert.ok(slides > 600, `only ${slides} ticks of sliding`);
  console.log(`${car}: ${rows.length} decisions, ${(slides / 120).toFixed(1)} s of held slides, largest difference ${worst.toExponential(1)}`);
});
