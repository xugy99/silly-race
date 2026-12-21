import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3, Euler } from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalRoad } from '../src/tracks/physical-road.mjs';
import { createPhysicalRoadRaycast } from '../src/tracks/physical-raycast.mjs';
import { GAME_SURFACES } from '../src/tracks/physical-surfaces.mjs';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createBodyContactProxy } from '../src/race/body-contact.mjs';
import { createVehicleCatalog } from '../src/vehicles/catalog.js';
import { pumaPhysicsOverrides, pumaSurfacesForSetup } from '../src/race/simcade-presets.mjs';

const config = createRaceConfig();
configureCourse(config, COURSES.alpine);
const track = buildTrackData(COURSES.alpine, config);
const road = buildPhysicalRoad(track, { courseKey: 'alpine', halfWidth: config.trackHalfWidth });
const raycast = createPhysicalRoadRaycast(road);
const art = createVehicleCatalog().puma;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hz = 120;

function driveCrest(crest, half, speedTarget) {
  let index = crest - 4;
  const driver = createSimcadeDriver({
    presetId: 'wrc_ford_puma_rally1', setupVariant: 'snow', raycast,
    customSurfaces: pumaSurfacesForSetup('snow', GAME_SURFACES),
    tuningOverrides: pumaPhysicsOverrides(art, 'snow')
  });
  const body = createBodyContactProxy({ length: art.length, width: art.width, height: art.height - .11, raycast });
  const point = track.pos[index];
  const hit = raycast({ x: point.x, y: point.y + 3, z: point.z }, { x: 0, y: -1, z: 0 }, 6);
  const quaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3().copy(hit.normal))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), track.yaw[index]));
  driver.reset({ position: point, surfacePoint: hit.point, quaternion,
    linearVelocity: track.tan[index].clone().multiplyScalar(speedTarget) });
  let airSteps = 0, flight = 0, settled = 0, maxPenetration = 0, maxLat = 0;
  for (let i = 0; i < 8 * hz; i++) {
    const t = driver.getTelemetry().chassis, p = t.position;
    index = track.locateIdx(p, index);
    const relative = new Vector3().copy(p).sub(track.pos[index]);
    const s = track.cum[index] + relative.dot(track.tan[index]);
    maxLat = Math.max(maxLat, Math.abs(relative.dot(track.right[index])));
    const speed = t.forwardSpeedKmh / 3.6;
    const yaw = new Euler().setFromQuaternion(new Quaternion().copy(t.quaternion), 'YXZ').y;
    const aim = track.pos[track.sToIdx(s + 7 + speed * .38)];
    const dx = aim.x - p.x, dz = aim.z - p.z, error = Math.atan2(-dx, -dz) - yaw;
    const steering = clamp(-Math.atan(2 * 2.6 * Math.sin(error) / Math.max(3, Math.hypot(dx, dz))) / .5934 * 1.2, -1, 1);
    driver.setInput({ throttle: clamp((speedTarget - speed) * .22 + .1, 0, 1),
      brake: clamp((speed - speedTarget) * .22, 0, 1), steering });
    driver.step(1 / hz);
    const contact = body.resolve(driver);
    maxPenetration = Math.max(maxPenetration, contact?.depth ?? 0);
    const after = driver.getTelemetry();
    if (after.chassis.groundedWheelCount === 0) {
      airSteps++;
      flight = Math.max(flight, airSteps / hz);
      assert.ok(after.wheels.every(w => w.longitudinalForceN === 0 && w.lateralForceN === 0 && w.normalLoadN === 0));
    } else airSteps = 0;
    settled = flight > .1 && after.chassis.groundedWheelCount === 4 ? settled + 1 : 0;
    if (settled >= 60 && index > crest + Math.ceil((half + 10) / track.ds)) break;
  }
  assert.ok(flight > .1 && flight < 2, `crest ${crest} flight ${flight}`);
  assert.ok(maxLat < config.trackHalfWidth - .8, `crest ${crest} lateral deviation ${maxLat}`);
  assert.ok(maxPenetration < .1, `crest ${crest} body penetration ${maxPenetration}`);
  assert.ok(settled >= 60, `crest ${crest} never settled`);
  assert.ok(driver.getTelemetry().chassis.speedKmh > 20);
}

test('Puma crosses all six Alpine crests, loses tire forces in flight and settles on landing', () => {
  for (const [crest, , half] of COURSES.alpine.jumps) driveCrest(crest, half, 28);
  driveCrest(316, 29, 32);
});
