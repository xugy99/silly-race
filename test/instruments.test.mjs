import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA } from '../src/race/vehicle-physics.mjs';
import { engineRev, gearFor, rpmFor, shiftLights, updateShift } from '../src/vehicles/instruments.js';

test('the McLaren dash and shift lights drop together after an upshift', () => {
  const v=DATA.mclaren;
  const speed=v.top*Math.pow(3/v.gears,1/.76);
  const before=engineRev(v,speed-.01),after=engineRev(v,speed+.01);
  assert.equal(gearFor(v,speed-.01),3);
  assert.equal(gearFor(v,speed+.01),4);
  assert.equal(rpmFor('mclaren',0),1800);
  assert.equal(rpmFor('mclaren',before),14000);
  assert.ok(rpmFor('mclaren',after)<14000);
  assert.equal(shiftLights(0),0);
  assert.equal(shiftLights(before),15);
  assert.ok(shiftLights(after)<15);
  assert.equal(shiftLights(1),15);
});

test('only the shifting hand moves and each squeeze ends on its own', () => {
  const driver={};
  updateShift(driver,1,.01);
  assert.equal(driver.shift,0);
  updateShift(driver,2,.075);
  assert.ok(driver.shift>.99);
  updateShift(driver,2,.09);
  assert.ok(driver.shift>0 && driver.shift<.5);
  updateShift(driver,2,.09);
  assert.equal(driver.shift,0);
  updateShift(driver,1,.075);
  assert.ok(driver.shift<-.99);
  updateShift(driver,1,.17);
  assert.equal(driver.shift,0);
});

test('neutral and reverse cancel a shift and never trigger another one', () => {
  const driver={gear:4};
  updateShift(driver,3,.06);
  assert.ok(driver.shift<0);
  for(const gear of [0,-1,-1,0,1]){
    updateShift(driver,gear,.01);
    assert.equal(driver.shift,0);
  }
});
