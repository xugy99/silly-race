import test from 'node:test';
import assert from 'node:assert/strict';
import { tireEffect } from '../src/render/simcade-tire-effects.mjs';

test('surface effects use actual loaded wheels, skid and speed', () => {
  const wheel = { isGrounded: true, normalLoadN: 2000, skidIntensity: .5 };
  for (const [surfaceId, kind] of [['asphalt_dry','smoke'],['asphalt_wet','spray'],['snow_packed','snow'],['grass','gravel']]) {
    const effect = tireEffect({ ...wheel, surfaceId }, 12);
    assert.equal(effect.kind, kind);
    assert.ok(effect.intensity >= .5 && effect.mark);
  }
  assert.equal(tireEffect({ ...wheel, isGrounded:false }, 40), null);
  assert.equal(tireEffect({ ...wheel, normalLoadN:0 }, 40), null);
  assert.deepEqual(tireEffect({ ...wheel, skidIntensity:0, surfaceId:'asphalt_dry' }, 20),
    { kind:'smoke', intensity:0, mark:false, slip:0 });
});
