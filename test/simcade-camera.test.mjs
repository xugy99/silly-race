import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraFeedback, sanitizeCameraSettings, stabilizedCameraAngles, stabilizedCameraBlend } from '../src/render/simcade-camera.mjs';

test('camera feedback is bounded, uses measured G-force and can be disabled', () => {
  const chassis = { gForceLateral:100, gForceLongitudinal:-100, gForceVertical:100 };
  const defaults = sanitizeCameraSettings({ smoothing: -1, shake: 'bad' });
  assert.deepEqual(defaults, { smoothing:.55, shake:.65 });
  const feedback = cameraFeedback(chassis, defaults, 1/60, 0, 0);
  assert.equal(feedback.x, -.65 * .032);
  assert.equal(feedback.z, -.65 * .032);
  assert.ok(feedback.blend > 0 && feedback.blend < 1);
  const off = cameraFeedback(chassis,{smoothing:0,shake:0},1/60,.9,1);
  assert.equal(off.blend,1);
  for (const key of ['x','y','z','pitch','roll']) assert.ok(off[key]===0);
  assert.ok(cameraFeedback(chassis,{smoothing:1,shake:1},1/60,0,0).blend<feedback.blend);
});

test('Simcade camera follows real travel but attenuates body pitch, roll and yaw excursions',()=>{
  const settings={smoothing:.55,shake:.65};
  const feedback=cameraFeedback({gForceLateral:2,gForceLongitudinal:1,gForceVertical:1},settings,1/60,0,0);
  const angles=stabilizedCameraAngles({x:.4,y:.6,z:.5},{x:0,z:-20},feedback,-.15);
  assert.ok(angles.yaw<.6&&angles.yaw>.2);
  assert.ok(Math.abs(angles.roll)<.04);
  assert.ok(Math.abs(angles.pitch+.15)<.12);
  assert.ok(stabilizedCameraBlend(settings,1/60)<feedback.blend);
  assert.equal(stabilizedCameraBlend({smoothing:0},1/60),1);
});
