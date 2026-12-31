import {cartoonVehicleKeys,vehicleAsset} from '../../assets/vehicles/catalog.mjs';
import {ARCADE_BALANCE_VERSION} from '../race/arcade-balance.mjs';

// The game rules and the presentation are separate capabilities. The same
// arcade room contract is used by two entirely different presentations.
export const realCars=Object.freeze([
  'mclaren','puma','f1','ferrari','golf','mazda6','polo2009','polo','skoda','van','truck'
]);
export const practiceCars=Object.freeze(['mclaren','puma','skoda','polo']);
export const modernCars=Object.freeze(cartoonVehicleKeys.filter(id=>vehicleAsset(id).loader==='pig-shared-art.js'));

export const rulesProfiles=Object.freeze({
  arcade:Object.freeze({id:ARCADE_BALANCE_VERSION,balanced:true,fixedWeather:'clear',fixedTime:'day',fixedMode:'fun',engine:'arcade',maxGrid:8,roomCars:cartoonVehicleKeys}),
  simulation:Object.freeze({id:'simulation-realistic-v1',balanced:false,fixedWeather:null,fixedTime:null,fixedMode:null,engine:'simcade',maxGrid:11,roomCars:realCars})
});

const profile=(id,rules,presentation)=>Object.freeze({id,rules,presentation:Object.freeze({...presentation,styles:Object.freeze(presentation.styles)}),storagePrefix:id==='cartoon'?'octane':'octane.'+id});
export const editionProfiles=Object.freeze({
  cartoon:profile('cartoon',rulesProfiles.arcade,{title:'Silly Race · Ready, Set, Fun!',load:()=>import('../cartoon.js'),styles:['src/ui/cartoon-theme.css','src/ui/cartoon-menus.css'],selectable:cartoonVehicleKeys,cartoonFinish:true,music:true,openingReel:false,cameraStyle:'cartoon'}),
  simulation:profile('simulation',rulesProfiles.simulation,{title:'Octane GP · Circuit and Rally',load:()=>import('../simulation.js'),styles:['src/ui/simulation.css'],selectable:realCars,cartoonFinish:false,music:false,openingReel:true,cameraStyle:'simulation'}),
  modern:profile('modern',rulesProfiles.arcade,{title:'Silly Race · Extreme Circuit',load:()=>import('../modern.js'),styles:['src/ui/modern.css'],selectable:modernCars,cartoonFinish:false,music:false,openingReel:false,cameraStyle:'modern'})
});

export function resolveEdition(search){
  const requested=new URLSearchParams(search).get('edition');
  return Object.hasOwn(editionProfiles,requested)?requested:'cartoon';
}
export function resolveProfile(search){return editionProfiles[resolveEdition(search)];}
export function compatibleRules(config,rules){
  if(!config||config.edition!==rules.id)return false;
  return !rules.fixedMode||(config.mode===rules.fixedMode&&config.weather===rules.fixedWeather&&config.time===rules.fixedTime);
}
