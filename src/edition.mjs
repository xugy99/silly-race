import {cartoonVehicleKeys,vehicleAsset} from '../assets/vehicles/catalog.mjs';
import {ARCADE_BALANCE_VERSION} from './race/arcade-balance.mjs';

// This allowlist is independent of model availability and the shared art catalog.
export const realCars=Object.freeze([
  'mclaren','puma','f1','ferrari','golf','mazda6','polo2009','polo','skoda','van','truck'
]);
export const practiceCars=Object.freeze(['mclaren','puma','skoda','polo']);

export const modernCars=Object.freeze(cartoonVehicleKeys.filter(id=>vehicleAsset(id).loader==='pig-shared-art.js'));

// Spectators need an initial camera target. Drivers must have their own
// server-assigned seat, even if a compatible racer is first on the grid.
export function modernRaceTarget(racers,id,role){
  if(!racers?.length||racers.some(r=>!cartoonVehicleKeys.includes(r.car)))return null;
  if(role==='spectator')return racers[0];
  if(role!=='player'||!id)return null;
  return racers.find(r=>r.id===id&&modernCars.includes(r.car))??null;
}

export const editions = {
  cartoon: {
    load:()=>import('./cartoon.js'),
    styles:['src/ui/cartoon-theme.css', 'src/ui/cartoon-menus.css'],
    title:'Silly Race · Ready, Set, Fun!',
    rules:ARCADE_BALANCE_VERSION
  },
  simulation: {
    load:()=>import('./simulation.js'),
    styles:['src/ui/simulation.css'],
    title:'Octane GP · Circuit and Rally',
    rules:'simulation-realistic-v1'
  },
  modern: {
    load:()=>import('./modern.js'),
    styles:['src/ui/modern.css'],
    title:'Silly Race · Extreme Circuit',
    rules:ARCADE_BALANCE_VERSION
  }
};

export function resolveEdition(search){
  const id=new URLSearchParams(search).get('edition');
  return Object.hasOwn(editions,id) ? id : 'cartoon';
}

export const edition=resolveEdition(globalThis.location?.search);
export const cartoon=edition==='cartoon';
export const modern=edition==='modern';
export const arcade=cartoon||modern;
const prefix=cartoon?'octane':'octane.'+edition;
export const onlineKey=prefix+'.online';
export const setupKey=prefix+'.setup';

export function compatibleRoom(config,id=edition){
  if(!config)return false;
  if(id==='simulation')return config.edition===editions.simulation.rules;
  return (id==='cartoon'||id==='modern') && config.edition===editions.cartoon.rules &&
    config.mode==='fun' && config.weather==='clear' && config.time==='day';
}
