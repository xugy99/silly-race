import test from 'node:test';
import assert from 'node:assert/strict';
import {openingLoadTimeout,waitForOpeningWarmup,excludeHiddenTime} from '../src/cinema/startup.mjs';
test('a ready opening never waits indefinitely for the next reel',()=>{
  assert.equal(waitForOpeningWarmup(false,1000,2499),true);
  assert.equal(waitForOpeningWarmup(false,1000,2500),false);
  assert.equal(waitForOpeningWarmup(true,1000,1010),false);
  assert.equal(openingLoadTimeout,60000);
});
test('background time does not count toward a reel loading timeout',()=>{
  assert.equal(excludeHiddenTime(1000,5000,65000),61000);
  assert.equal(excludeHiddenTime(10000,5000,65000),65000);
});
