import { prepareScenery } from '../render/scenery.js';
import { buildCartoonWorld } from './cartoon-world.js';

// The cartoon edition builds one real-time world for the selected course.
// Original route samples, racing geometry and restart lifecycle remain intact.
export function createCourseWorld(options) {
  const {scene, track, dirLight, sun, LOWFX, conditions}=options;
  const existing=new Set(scene.children),startLights=[];
  const cartoon=buildCartoonWorld({...options,startLights});
  const followSun=prepareScenery(scene.children.filter(item=>!existing.has(item)),dirLight,sun,LOWFX);
  return {
    tireMarks:cartoon.tireMarks,
    terrainGrid:cartoon.terrainGrid,
    setStartLights(on,go) {
      for(let i=0;i<startLights.length;i++){
        startLights[i].color.set(go?0x1eff5a:i%5<on?0xff1e1e:0x331010);
      }
    },
    start(car){car.setCabinLight?.(conditions);},
    frame(subject,player,time,camera,weatherTime){
      followSun(subject.pos,options.livePreview?null:track.tan[subject.idx]);
      cartoon.frame(subject,time);
    }
  };
}
