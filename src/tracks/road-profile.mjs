import { MathUtils } from '../../three.module.js';
import { bridge } from './alpine/sites.js';

export const LAKESIDE_ROAD_HALF_WIDTH = 7.52;
export const ALPINE_ROAD_EDGE_HEIGHT = 0.045;

// Alpine's visible packed-snow road rises 45 mm at the shoulders.
export function alpineRoadEdgeFactor(lateral, halfWidth) {
  return MathUtils.smoothstep(Math.abs(lateral), halfWidth - 1.6, halfWidth);
}

export function alpineRoadHeight(lateral, halfWidth) {
  return ALPINE_ROAD_EDGE_HEIGHT * alpineRoadEdgeFactor(lateral, halfWidth);
}

export function alpineShoulderProfile(index, fraction, side, halfWidth) {
  const {smoothstep}=MathUtils;
  const onBridge=smoothstep(Math.min(index-bridge[0],bridge[1]-index),-2,1);
  const distance=fraction*(10-9*onBridge);
  const bank=(.68+.28*Math.sin(index*.163+side)+.14*Math.cos(index*2.53))*(1-.83*onBridge);
  const drift=bank*smoothstep(distance,0,1.2)*(1-smoothstep(distance,1.2,4.1));
  return {lateral:side*(halfWidth+distance),height:ALPINE_ROAD_EDGE_HEIGHT+drift-fraction**3*(onBridge?.35:2.45),distance};
}
