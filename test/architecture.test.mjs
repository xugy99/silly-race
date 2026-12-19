import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES, paceNotes } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { createVehicleCatalog, applyCourseSurface, BASE_VEHICLE_ORDER } from '../src/vehicles/catalog.js';
import { DATA, onSurface, limits } from '../src/race/vehicle-physics.mjs';

test('track data and its queries belong to each selected course', () => {
  const config = createRaceConfig();
  const tracks = Object.entries(COURSES).map(([key, course]) => {
    configureCourse(config, course);
    assert.equal(config.wallLimit, course.width - .8);
    const track = buildTrackData(course, config);
    assert.equal(track.pos.length, config.samples);
    assert.deepEqual(track.notes, paceNotes(track));
    assert.ok(track.vSafe.every(speed => speed > 0 && Number.isFinite(speed)));
    return [key, track];
  });
  // Build every track first, then query each one. A later selection must
  // not change the route or query functions of an existing track.
  for (const [key, track] of tracks) {
    const idx = 150;
    const pose = new Vector3();
    assert.equal(track.sToIdx(track.ds * (idx + .25)), idx, key);
    assert.equal(track.sToIdx(-track.ds / 2), track.N - 1, key);
    assert.equal(track.locateIdx(track.pos[idx], idx), idx, key);
    const angles = track.trackPose(track.ds * (idx + .5), 0, pose);
    assert.ok(pose.distanceTo(track.pos[idx].clone().lerp(track.pos[idx + 1], .5)) < 1e-7, key);
    assert.ok(Number.isFinite(angles.yaw), key);
    assert.equal(track.farFromTrack(pose.x, pose.z, 10), false, key);
  }
});

test('vehicle catalog keeps all models and restores asphalt tuning after snow', () => {
  const vehicles = createVehicleCatalog();
  const kinds = [...BASE_VEHICLE_ORDER, 'mclaren'];
  assert.deepEqual(new Set(Object.keys(vehicles)), new Set(kinds));
  assert.equal(vehicles.f1.label, 'F1 Prototype');
  assert.equal(vehicles.mclaren.label, 'McLaren F1 Concept');
  assert.notEqual(vehicles.f1.tint, vehicles.mclaren.tint);

  for (const course of [COURSES.alpine, COURSES.mesa, COURSES.lake]) {
    applyCourseSurface(vehicles, kinds, course);
    for (const kind of kinds) {
      const expected = onSurface(kind, !!course.gravel, course.snow);
      const vehicle = vehicles[kind];
      for (const [key, value] of Object.entries(expected)) {
        assert.deepEqual(vehicle[key], value, kind + ' ' + key);
      }
      assert.equal(vehicle.grip, limits(expected, 40).lateral);
      assert.ok(vehicle.cock && vehicle.exhaust);
    }
  }
  assert.equal(vehicles.mclaren.mu, DATA.mclaren.mu);
  assert.equal(createVehicleCatalog().mclaren.mu, DATA.mclaren.mu);
});
