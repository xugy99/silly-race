import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { buildPhysicalRoad } from '../src/tracks/physical-road.mjs';
import { alpineRoadHeight, LAKESIDE_ROAD_HALF_WIDTH } from '../src/tracks/road-profile.mjs';

for (const key of ['lake', 'alpine']) {
  test(`${key} physical road is a continuous strip matching sampled elevations`, () => {
    const course = COURSES[key];
    const config = createRaceConfig();
    configureCourse(config, course);
    const track = buildTrackData(course, config);
    const mesh = buildPhysicalRoad(track, { courseKey: key, halfWidth: course.width });
    assert.equal(mesh.segmentCount, track.N);
    assert.equal(mesh.positions.length, track.N * mesh.rowSize * 3);
    assert.equal(mesh.indices.length, track.N * mesh.trianglesPerSegment * 3);
    assert.equal(mesh.halfWidth, key === 'lake' ? LAKESIDE_ROAD_HALF_WIDTH : course.width);
    for (let i = 0; i < track.N; i++) {
      for (let j = 0; j < mesh.rowSize; j++) {
        const lateral = mesh.offsets[j];
        const expected = track.pos[i].clone().addScaledVector(track.right[i], lateral);
        if (key === 'alpine') expected.y += alpineRoadHeight(lateral, mesh.halfWidth);
        const vertex = new Vector3().fromArray(mesh.positions, (i * mesh.rowSize + j) * 3);
        assert.ok(vertex.distanceTo(expected) < 1e-8);
      }
    }
    const edges = new Map();
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const corners = Array.from(mesh.indices.subarray(i, i + 3));
      const [a, b, c] = corners.map(index => new Vector3().fromArray(mesh.positions, index * 3));
      const normal = b.sub(a).cross(c.sub(a));
      assert.ok(normal.length() > 1e-5 && normal.y > 0, `Invalid triangle ${i / 3}`);
      for (let j = 0; j < 3; j++) {
        const id = [corners[j], corners[(j + 1) % 3]].sort((x, y) => x - y).join(':');
        edges.set(id, (edges.get(id) ?? 0) + 1);
      }
    }
    assert.ok([...edges.values()].every(count => count === 1 || count === 2));
    assert.equal([...edges.values()].filter(count => count === 1).length, 2 * track.N);
    const last = mesh.indices.subarray(mesh.indices.length - mesh.trianglesPerSegment * 3);
    assert.ok(last.includes(0));
    assert.ok(last.includes(mesh.rowSize - 1));
    if (key === 'alpine') {
      for (const [index, rise] of track.jumps) {
        const center = mesh.positions[(index * mesh.rowSize + Math.floor(mesh.rowSize / 2)) * 3 + 1];
        assert.ok(Math.abs(center - track.baseHeight[index] - rise) < 1e-8);
      }
    }
  });
}
