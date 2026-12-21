import test from 'node:test';
import assert from 'node:assert/strict';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalRoad } from '../src/tracks/physical-road.mjs';
import { createPhysicalRoadRaycast } from '../src/tracks/physical-raycast.mjs';

const down = { x: 0, y: -1, z: 0 };

for (const key of ['lake','alpine']) {
  test(`${key} physical raycast follows the loop seam, elevation and segment cache`, () => {
    const course = COURSES[key], config = createRaceConfig();
    configureCourse(config, course);
    const track = buildTrackData(course, config);
    const mesh = buildPhysicalRoad(track, { courseKey: key, halfWidth: course.width });
    const query = createPhysicalRoadRaycast(mesh);
    for (const index of [0, 1, 2, track.N - 1, 0, Math.floor(track.N / 2), Math.floor(track.N / 2) + 1]) {
      const p = track.pos[index];
      const hit = query({ x: p.x, y: p.y + 3, z: p.z }, down, 4);
      assert.ok(hit, `Missing segment ${index}`);
      assert.ok(Math.abs(hit.point.y - p.y) < 1e-6);
      assert.ok(Math.abs(hit.distance - 3) < 1e-6);
      assert.ok(hit.normal.y > 0.9);
      assert.equal(hit.surfaceId, key==='alpine'?'snow_packed':'asphalt_dry');
    }
    assert.ok(query.stats().cacheHits > 0);
    assert.ok(query.stats().testedTriangles < mesh.indices.length / 3);
    // Every shared centerline row must hit, including rows where floating
    // point rounding puts the intersection just outside a triangle edge.
    for (let index = 0; index < track.N; index++) {
      const p = track.pos[index];
      assert.ok(query({ x:p.x, y:p.y+1, z:p.z }, down, 2), `Missed shared road row ${index}`);
    }
    assert.equal(query({ x: 100000, y: 100, z: 100000 }, down, 3), null);
    assert.ok(query.stats().globalSearches > 0);
    assert.equal(query({ x: track.pos[0].x, y: track.pos[0].y + 3, z: track.pos[0].z }, down, 1), null);
  });
}

test('overlapping road levels return the closest valid top surface even with a lower cached segment', () => {
  const positions = new Float64Array([
    -2, 0, 2, 2, 0, 2, -2, 0, -2, 2, 0, -2,
    -2, 4, 2, 2, 4, 2, -2, 4, -2, 2, 4, -2
  ]);
  const indices = new Uint32Array([0,1,3,0,3,2,4,5,7,4,7,6]);
  const query = createPhysicalRoadRaycast({ positions, indices, segmentCount: 2, trianglesPerSegment: 2, surfaceId: 'asphalt_dry' });
  assert.equal(query({ x: 0, y: 2, z: 0 }, down, 10).point.y, 0);
  assert.equal(query({ x: 0, y: 8, z: 0 }, down, 10).point.y, 4);
  assert.equal(query({ x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 }, 10), null);
  const angled = query({ x: -1, y: 5, z: 0 }, { x: 0.5, y: -1, z: 0 }, 10);
  assert.ok(Math.abs(angled.point.x + 0.5) < 1e-8);
  assert.ok(Math.abs(angled.distance - Math.sqrt(1.25)) < 1e-8);
});
