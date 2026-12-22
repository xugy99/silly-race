import test from 'node:test';
import assert from 'node:assert/strict';
import { engineState } from '../src/render/audio/engine-state.mjs';

const vehicle = {top: 60, gears: 5};

test('Simcade voice uses shaft RPM, actual ICE torque and shift instead of speed estimate', () => {
  const telemetry = {drivetrain:{rpm:5200,gear:3,isShifting:true,iceTorqueNm:222.5},
    input:{throttle:1},chassis:{speedMps:25}};
  const state = engineState('puma',vehicle,0,0,telemetry,null,5);
  assert.deepEqual(state,{rpm:5200,gear:3,shifting:true,load:.5,speed:25,shiftUntil:0});
  telemetry.drivetrain.iceTorqueNm=0;
  assert.equal(engineState('puma',vehicle,0,1,telemetry,state,6).load,0);
});

test('Arcade estimates RPM and holds a brief cut for forward gear changes only', () => {
  const idle = engineState('mclaren',vehicle,0,0,null,null,0);
  assert.equal(idle.rpm,3500);
  const first = engineState('mclaren',vehicle,4,.8,null,idle,1);
  const next = engineState('mclaren',vehicle,20,.8,null,first,2);
  assert.ok(next.gear>first.gear && next.shifting);
  assert.ok(engineState('mclaren',vehicle,20,.8,null,next,2.1).shifting);
  assert.equal(engineState('mclaren',vehicle,20,.8,null,next,2.2).shifting,false);
  assert.equal(engineState('truck',vehicle,20,.8,null,null,2),null);
});
