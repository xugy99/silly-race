import { setConditions } from '../render/conditions.js';
import { buildLakeside } from './lakeside/lakeside.js';
import { buildClassicCourse } from './classic-course.js';
import { gravelMarks } from '../render/gravel-marks.js';

// Build only the selected course and reuse it across race restarts.
export function createCourseWorld(options) {
  const { scene, renderer, track, courseKey, dirLight, sun, LOWFX, conditions } = options;
  const startLights = [];
  const rain=conditions.weather==='rain';
  const lakeside = courseKey === 'lake'
    ? buildLakeside(scene, track, dirLight, sun, startLights, LOWFX, conditions)
    : null;
  const classic = lakeside ? null : buildClassicCourse({ ...options, startLights });
  const tireMarks = lakeside ? gravelMarks(scene, track, false, true, false, rain) : classic.tireMarks;
  const atmosphere=setConditions(options);

  function setStartLights(on, go) {
    for (let i = 0; i < startLights.length; i++) {
      const pod = Math.floor(i / 2);
      const m = startLights[i];
      if (go) m.color.set(0x1eff5a);
      else if (pod < on) m.color.set(0xff1e1e);
      else m.color.set(0x331010);
    }
  }

  return {
    tireMarks,
    cityRoad: classic?.cityRoad,
    setStartLights,
    start(car) { lakeside?.start(renderer, car); },
    frame(subject, player, time, camera, weatherTime) {
      atmosphere(subject,weatherTime);
      dirLight.target.position.copy(subject.pos);
      if (lakeside) dirLight.target.position.addScaledVector(track.tan[subject.idx], 30);
      dirLight.position.copy(dirLight.target.position).addScaledVector(sun, 380);
      lakeside?.frame(player, time, camera);
      classic?.frame(subject, time);
    }
  };
}
