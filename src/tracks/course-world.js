import { setConditions } from '../render/conditions.js';
import { prepareScenery } from '../render/scenery.js';
import { buildLakeside } from './lakeside/lakeside.js';
import { buildAlpine } from './alpine/alpine.js';
import { buildClassicCourse } from './classic-course.js';
import { gravelMarks } from '../render/gravel-marks.js';

// Build only the selected course and reuse it across race restarts.
export function createCourseWorld(options) {
  const { scene, renderer, track, courseKey, dirLight, sun, LOWFX, conditions } = options;
  const existing = new Set(scene.children);
  const startLights = [];
  const rain=conditions.weather==='rain';
  const alpine=courseKey==='alpine';
  const build=alpine?buildAlpine:courseKey==='lake'?buildLakeside:null;
  const scenic=build?.(scene,track,dirLight,sun,startLights,LOWFX,conditions,options.GRID_SIZE);
  const classic=scenic?null:buildClassicCourse({ ...options, startLights });
  const tireMarks=scenic?gravelMarks(scene,track,false,!alpine,alpine,rain):classic.tireMarks;
  const atmosphere=setConditions(options);
  const followSun=prepareScenery(scene.children.filter(item=>!existing.has(item)),dirLight,sun,LOWFX);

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
    terrainGrid: scenic?.terrainGrid,
    cityRoad: classic?.cityRoad,
    setStartLights,
    start(car) { car.setCabinLight?.(conditions);scenic?.start(renderer, car); },
    frame(subject, player, time, camera, weatherTime) {
      const covered=scenic?.covered?.(subject.idx)??false;
      atmosphere(subject,weatherTime,covered);
      followSun(subject.pos,scenic&&track.tan[subject.idx]);
      scenic?.frame(player, time, camera, weatherTime, covered);
      classic?.frame(subject, time);
    }
  };
}
