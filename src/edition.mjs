// The only URL-bound composition boundary. New domain modules take an
// explicit rules/profile input rather than importing browser-global flags.
import {editionProfiles,resolveProfile,compatibleRules,modernCars} from './editions/profiles.mjs';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';
export {realCars,practiceCars,modernCars,resolveEdition} from './editions/profiles.mjs';

export const profile=resolveProfile(globalThis.location?.search);
export const edition=profile.id;
export const rulesProfile=profile.rules,presentationProfile=profile.presentation;
export const cartoon=presentationProfile.cartoonFinish;
export const modern=presentationProfile.cameraStyle==='modern';
export const arcade=rulesProfile.balanced;
export const onlineKey=profile.storagePrefix+'.online';
export const setupKey=profile.storagePrefix+'.setup';

// Compatibility facade for existing application entry and integrations.
export const editions=Object.freeze(Object.fromEntries(Object.entries(editionProfiles).map(([id,p])=>[id,Object.freeze({load:p.presentation.load,styles:p.presentation.styles,title:p.presentation.title,rules:p.rules.id})])));

export function modernRaceTarget(racers,id,role){
  if(!racers?.length||racers.some(r=>!cartoonVehicleKeys.includes(r.car)))return null;
  if(role==='spectator')return racers[0];
  if(role!=='player'||!id)return null;
  return racers.find(r=>r.id===id&&modernCars.includes(r.car))??null;
}
export function compatibleRoom(config,id=edition){
  return Object.hasOwn(editionProfiles,id)&&compatibleRules(config,editionProfiles[id].rules);
}
