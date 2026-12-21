import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelContactStatus } from '../src/ui/player-telemetry.js';

test('wheel display state follows the SDK skid intensity bands', () => {
  const grounded = { isGrounded:true, normalLoadN:2000 };
  for (const [skidIntensity, expected] of [
    [0,'grip'], [.149,'grip'], [.15,'slide'], [.599,'slide'], [.6,'heavy'], [1,'heavy']
  ]) {
    assert.equal(wheelContactStatus({...grounded,skidIntensity}),expected);
  }
});

test('airborne and unloaded contact take priority over skid intensity', () => {
  assert.equal(wheelContactStatus({isGrounded:false,normalLoadN:0,skidIntensity:1}),'air');
  assert.equal(wheelContactStatus({isGrounded:true,normalLoadN:0,skidIntensity:1}),'unloaded');
});
