import {ARCADE_BALANCE_VERSION} from './race/arcade-balance.mjs';

// This allowlist is independent of model availability and the shared art catalog.
export const realCars=Object.freeze([
  'mclaren','puma','f1','ferrari','golf','mazda6','polo2009','polo','skoda','van','truck'
]);
export const practiceCars=Object.freeze(['mclaren','puma','skoda','polo']);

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
  modern: {title:'Modern racing', comingSoon:true}
};

export function resolveEdition(search){
  const id=new URLSearchParams(search).get('edition');
  return Object.hasOwn(editions,id) ? id : 'cartoon';
}

export const edition=resolveEdition(globalThis.location?.search);
export const cartoon=edition==='cartoon';
export const onlineKey=cartoon?'octane.online':'octane.simulation.online';
export const setupKey=cartoon?'octane.setup':'octane.simulation.setup';

export function compatibleRoom(config,id=edition){
  if(!config)return false;
  if(id==='simulation')return config.edition===editions.simulation.rules;
  return id==='cartoon' && config.edition===editions.cartoon.rules &&
    config.mode==='fun' && config.weather==='clear' && config.time==='day';
}
