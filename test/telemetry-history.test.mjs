import test from 'node:test';
import assert from 'node:assert/strict';
import { createTelemetryHistory } from '../src/race/telemetry-history.mjs';

test('history samples every fourth racing tick, wraps at 900, and clears', () => {
  const history = createTelemetryHistory();
  for (let tick = 1; tick <= 4800; tick++) history.record(tick, Object.freeze({ rpm: tick }));
  assert.equal(history.status.capacity, 900);
  assert.equal(history.status.size, 900);
  assert.equal(history.status.first.tick, 1204);
  assert.equal(history.status.last.tick, 4800);
  assert.equal(history.status.last.time, 40);
  let count = 0;
  history.forEach((sample, index) => {
    assert.equal(sample.tick, 1204 + index * 4);
    assert.equal(sample.telemetry.rpm, sample.tick);
    count++;
  });
  assert.equal(count, 900);
  assert.equal(history.record(4800, {}), false);
  assert.equal(history.record(4801, {}), false);
  history.reset();
  assert.deepEqual(history.status,{size:0,capacity:900,first:null,last:null});
  assert.equal(history.record(4, Object.freeze({ rpm:1 })),true);
  assert.equal(history.status.first.tick,4);
});
