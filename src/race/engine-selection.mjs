import {polo2009} from '../simcade/presets/polo2009.js';
import {mazda6} from '../simcade/presets/mazda6.js';
export const presetIds=Object.freeze({
  mazda6:mazda6.id,polo2009:polo2009.id,
  mclaren:'f1_2026',puma:'wrc_ford_puma_rally1',polo:'vw_polo_r_wrc',skoda:'skoda_fabia_r5'
});
export const isRoadCar=kind=>kind==='mazda6'||kind==='polo2009';
export const isRallyCar=kind=>['puma','skoda','polo'].includes(kind);

/** The developer switch enables driving modes on the supported SDK cars and courses. */
export function supportsDrivingModes(request, kind, courseKey) {
  const supportedCourse=courseKey==='lake'||courseKey==='alpine';
  return request==='simcade'&&supportedCourse&&Object.hasOwn(presetIds,kind);
}
export function selectPhysicsEngine(request, kind, courseKey, mode='sport') {
  return supportsDrivingModes(request,kind,courseKey)&&mode!=='fun'?'simcade':'arcade';
}
