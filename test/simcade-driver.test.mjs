import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createAnalyticPlaneRaycaster, Quat, Vec3 } from '../src/simcade/index.js';

const raycast = createAnalyticPlaneRaycaster();
const origin = { x: 0, y: 0, z: 0 };
const orientation = { x: 0, y: 0, z: 0, w: 1 };
const spawn = { position: origin, surfacePoint: origin, quaternion: orientation };

for (const [presetId, setupVariant] of [['f1_2026', undefined], ['wrc_ford_puma_rally1', 'tarmac']]) {
  test(`${presetId} Simcade driver launches, publishes independent state, and resets`, () => {
    const errors = [];
    const driver = createSimcadeDriver({ presetId, setupVariant, raycast, onAnomaly: error => errors.push(error) });
    driver.reset(spawn);
    const initial = driver.getState();
    assert.deepEqual(initial.wheels.map(wheel => wheel.id), ['FL', 'FR', 'RL', 'RR']);
    assert.ok(initial.wheels.every(wheel => wheel.contact && wheel.compression > 0));
    driver.setInput({ throttle: 0.5, steering: 0.1 });
    for (let i = 0; i < 240; i++) driver.step(1 / 120);
    const moving = driver.getState();
    const telemetry = driver.getTelemetry();
    assert.ok(telemetry.chassis.forwardSpeedKmh > 10);
    assert.ok(moving.position.z < -1);
    assert.equal(initial.position.z, 0);
    assert.equal(telemetry.input.throttle, 0.5);
    assert.ok(Object.isFrozen(moving.wheels[0].position));
    assert.throws(() => { moving.position.x = 1; }, TypeError);
    assert.throws(() => { telemetry.wheels[0].normalLoadN = 0; }, TypeError);
    driver.reset(spawn);
    assert.deepEqual(driver.getState(), initial);
    assert.deepEqual(errors, []);
  });
}

test('Simcade driver applies real linear and angular impulse at a world point', () => {
  const driver = createSimcadeDriver({ presetId: 'f1_2026', raycast });
  driver.reset(spawn);
  const before = driver.getState();
  driver.applyImpulse({ impulse: { x: 798, y: 0, z: 0 }, point: { x: 0, y: 0.3, z: -1.5 } });
  const after = driver.getState();
  assert.ok(Math.abs(after.linearVelocity.x - 1) < 1e-8);
  assert.ok(Math.abs(after.angularVelocity.y) > 0.1);
  assert.equal(before.linearVelocity.x, 0);
  driver.reset({ ...spawn, linearVelocity: { x: 0, y: 0, z: -12 } });
  assert.equal(driver.getState().linearVelocity.z, -12);
});

test('live assist changes retain pose and setup and affect actual ABS intervention',()=>{
  const driver=createSimcadeDriver({presetId:'wrc_ford_puma_rally1',setupVariant:'tarmac',raycast});
  driver.reset({...spawn,linearVelocity:{x:0,y:0,z:-25}});
  assert.equal(driver.getTelemetry().assistSettings.mode,'sport');
  driver.setInput({brake:1});
  let abs=0;
  for(let i=0;i<40;i++){
    driver.step(1/120);
    abs=Math.max(abs,driver.getTelemetry().assists.absIntervention);
  }
  assert.ok(abs>0);
  const state=driver.getState(), body=driver.getTelemetry().rigidBody;
  assert.equal(driver.setAssistProfile('fun'),null);
  assert.equal(driver.getTelemetry().assistSettings.mode,'sport');
  const settings=driver.setAssistProfile('pro',{abs:0,tc:.1,stability:.2,countersteer:.3});
  assert.deepEqual(driver.getState(),state);
  assert.deepEqual(driver.getTelemetry().rigidBody,body);
  assert.equal(settings.profile.softAbsStrength,0);
  for(let i=0;i<20;i++){
    driver.step(1/120);
    assert.equal(driver.getTelemetry().assists.absIntervention,0);
  }
  driver.reset(spawn);
  assert.deepEqual(driver.getTelemetry().assistSettings,settings);
});

test('Simcade driver recovers a finite safe pose and reports a ground query failure', () => {
  let fail = false;
  const errors = [];
  const driver = createSimcadeDriver({
    presetId: 'f1_2026', onAnomaly: error => errors.push(error),
    raycast(...args) {
      if (fail) throw Error('test query failure');
      return raycast(...args);
    }
  });
  driver.reset(spawn);
  const safe = driver.getState();
  fail = true;
  driver.step(1 / 120);
  assert.match(errors[0], /test query failure/);
  assert.deepEqual(driver.getState().position, safe.position);
  assert.deepEqual(driver.getState().linearVelocity, { x: 0, y: 0, z: 0 });
  fail = false;
  driver.setInput({ throttle: 1 });
  for (let i = 0; i < 120; i++) driver.step(1 / 120);
  assert.ok(driver.getTelemetry().chassis.forwardSpeedKmh > 10);
  const beforeExtreme = driver.getState();
  driver.applyImpulse({ impulse: { x: 1e9, y: 0, z: 0 }, point: beforeExtreme.position });
  assert.match(errors[1], /abnormal SDK vehicle state/);
  assert.deepEqual(driver.getState().position, beforeExtreme.position);
  assert.deepEqual(driver.getState().linearVelocity, { x: 0, y: 0, z: 0 });
});

test('developer diagnostics expose actual rays and measured force vectors only when enabled',()=>{
  const disabled=createSimcadeDriver({presetId:'f1_2026',raycast});
  assert.equal(disabled.getDiagnostics(),null);
  const driver=createSimcadeDriver({presetId:'f1_2026',raycast,debug:true});
  driver.reset(spawn);
  driver.setInput({throttle:.3,steering:.1});
  for(let i=0;i<120;i++)driver.step(1/120);
  const diagnostics=driver.getDiagnostics(),telemetry=driver.getTelemetry();
  assert.equal(diagnostics.rays.length,4);
  assert.ok(diagnostics.rays.every(ray=>ray.hit?.hit&&ray.hit.distance<=ray.maxDistance));
  for(const force of diagnostics.forces){
    const wheel=telemetry.wheels.find(w=>w.id===force.id);
    assert.ok(Math.abs(Math.hypot(...Object.values(force.normal))-wheel.normalLoadN)<1e-5);
    assert.ok(Math.abs(Math.hypot(...Object.values(force.longitudinal))-Math.abs(wheel.longitudinalForceN))<1e-5);
    assert.ok(Math.abs(Math.hypot(...Object.values(force.lateral))-Math.abs(wheel.lateralForceN))<1e-5);
  }
  assert.ok(Object.isFrozen(diagnostics.rays[0]));
});

test('published hubs stay on the chassis axles at speed, during braking and after impacts',()=>{
  for(const presetId of ['f1_2026','wrc_ford_puma_rally1']){
    for(const mode of ['sport','pro','simulation']){
      const driver=createSimcadeDriver({presetId,raycast,assistMode:mode});
      driver.reset({...spawn,linearVelocity:{x:0,y:0,z:-40}});
      const d=driver.getTelemetry().rigidBody.dimensions;
      function check(){
        const state=driver.getState(),q=Quat.from(state.quaternion).conjugate(),origin=Vec3.from(state.position);
        for(const w of state.wheels){
          const p=q.rotateVec3(Vec3.from(w.position).sub(origin));
          const front=w.id.startsWith('F'),left=w.id.endsWith('L');
          assert.ok(Math.abs(p.x-(left?-1:1)*(front?d.trackFrontM:d.trackRearM)/2)<1e-8,JSON.stringify({presetId,mode,id:w.id,p}));
          assert.ok(Math.abs(p.z-(front?-1:1)*d.wheelbaseM/2)<1e-8,JSON.stringify({presetId,mode,id:w.id,p}));
        }
      }
      for(const input of [{throttle:1,steering:0},{throttle:1,steering:.2},{brake:1,steering:-.2},{handbrake:1,steering:.3}]){
        driver.setInput(input);for(let i=0;i<120;i++){driver.step(1/120);check();}
      }
      driver.applyImpulse({impulse:{x:100,y:0,z:0},point:driver.getState().position,correction:{x:.25,y:0,z:.4}});
      check();
    }
  }
});
