import assert from 'node:assert/strict';
import test from 'node:test';
import { selectPhysicsEngine } from '../src/race/engine-selection.mjs';

test('developer switch selects both SDK cars and keeps normal races on Arcade', () => {
  for (const kind of ['mclaren', 'puma']) {
    assert.equal(selectPhysicsEngine(null, kind, 'lake'), 'arcade');
    assert.equal(selectPhysicsEngine('arcade', kind, 'lake'), 'arcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'lake'), 'simcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'alpine'), 'simcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'cape'), 'arcade');
  }
  assert.equal(selectPhysicsEngine('simcade', 'comet', 'lake'), 'arcade');
});
