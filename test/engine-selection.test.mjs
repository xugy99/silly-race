import assert from 'node:assert/strict';
import test from 'node:test';
import { selectPhysicsEngine,supportsDrivingModes } from '../src/race/engine-selection.mjs';

test('developer switch selects five SDK cars and keeps normal races on Arcade', () => {
  for (const kind of ['mazda6', 'mclaren', 'puma', 'skoda', 'polo']) {
    assert.equal(selectPhysicsEngine(null, kind, 'lake'), 'arcade');
    assert.equal(selectPhysicsEngine('arcade', kind, 'lake'), 'arcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'lake'), 'simcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'alpine'), 'simcade');
    assert.equal(selectPhysicsEngine('simcade', kind, 'cape'), 'arcade');
  }
  assert.equal(selectPhysicsEngine('simcade', 'comet', 'lake'), 'arcade');
});

test('Fun selects the original Arcade driver; other modes use Simcade only within the developer gate',()=>{
  for(const car of ['mazda6','puma','mclaren','skoda','polo'])for(const course of ['lake','alpine']){
    assert.equal(supportsDrivingModes('simcade',car,course),true);
    assert.equal(selectPhysicsEngine('simcade',car,course,'fun'),'arcade');
    for(const mode of ['sport','pro','simulation']){
      assert.equal(selectPhysicsEngine('simcade',car,course,mode),'simcade');
      assert.equal(selectPhysicsEngine(null,car,course,mode),'arcade');
    }
  }
});
