// Game-specific surfaces extend the SDK material interface. Tune against
// driving tests rather than changing upstream preset data in the game copy.
import { bridge, gallery } from './alpine/sites.js';

export const GAME_SURFACES = {
  grass: {
    id: 'grass', label: 'Grass and earth', frictionMu: 0.55,
    rollingResistance: 0.035, roughnessAmplitude: 0.025, roughnessFrequency: 3.2,
    lateralStiffnessScale: 0.62, peakSlipAngleScale: 1.4, postPeakPlateauBoost: 0.1,
    tcSlipTarget: 0.34, corneringDragPenalty: 0.02
  },
  snow_packed: {
    id: 'snow_packed', label: 'Packed snow', frictionMu: .43,
    rollingResistance: .025, roughnessAmplitude: .012, roughnessFrequency: 2.6,
    lateralStiffnessScale: .5, peakSlipAngleScale: 1.9, postPeakPlateauBoost: .18,
    tcSlipTarget: .32, corneringDragPenalty: .01
  },
  snow_loose: {
    id: 'snow_loose', label: 'Loose snow', frictionMu: .29,
    rollingResistance: .055, roughnessAmplitude: .035, roughnessFrequency: 3.1,
    lateralStiffnessScale: .39, peakSlipAngleScale: 2.4, postPeakPlateauBoost: .22,
    tcSlipTarget: .45, corneringDragPenalty: .025
  },
  ice: {
    id: 'ice', label: 'Ice', frictionMu: .19,
    rollingResistance: .013, roughnessAmplitude: .003, roughnessFrequency: 2.1,
    lateralStiffnessScale: .31, peakSlipAngleScale: 2.1, postPeakPlateauBoost: .13,
    tcSlipTarget: .2, corneringDragPenalty: .003
  }
};

export function roadSurface(course, weather) {
  if(course.snow)return 'snow_packed';
  if(course.gravel)return 'gravel_loose';
  return weather==='rain'?'asphalt_wet':'asphalt_dry';
}

// Loose snow collects along the ploughed edges. Local ice forms in the
// gallery and on the exposed bridge, confined to short strips near the edges.
// The normal racing line stays packed snow.
export function alpineRoadSurface(segment, lateral, halfWidth) {
  if (Math.abs(lateral) > halfWidth - 1.6) return 'snow_loose';
  if (segment >= gallery[0] + 16 && segment < gallery[0] + 24 && lateral <= -(halfWidth - 3.2)) return 'ice';
  if (segment >= bridge[0] + 36 && segment < bridge[0] + 44 && lateral >= halfWidth - 3.2) return 'ice';
  return 'snow_packed';
}
