export {createCourseWorld} from './tracks/modern/world.js';
export {createLighting} from './tracks/modern/daylight.js';
export {createMinimap} from './ui/minimap.js';
import {CustomToneMapping} from 'three';
import {createSpeedBlur as motionBlur} from './render/speed-blur.js';

// Preserve scene intensity until the final display pass, even at speed.
export function createSpeedBlur(renderer,low){
  return motionBlur(renderer,low,{hdr:renderer.toneMapping===CustomToneMapping});
}
export {makeMenu} from './ui/modern-menu.js';
