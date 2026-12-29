// Portable source catalog. GLBs are stored once, in the existing asset tree.
// Both game renderers use metres, +Y up and -Z forward at the interchange boundary.
const imported=(model,credit,loader,fit,garage=null)=>Object.freeze({source:'glb',model,garage,credit,loader,fit,nativeDefault:'shared'});
const pig=(id)=>Object.freeze({...imported('pig-'+id+'.glb',id,'pig-shared-art.js','fitPigShared'),nativeSource:'rigged-glb'});
const webPig=(id)=>Object.freeze({...pig(id),nativeDefault:'unsupported',nativeSource:'web-only'});
const authored=(nativeDefault='detailed')=>Object.freeze({source:'web-procedural',nativeDefault});
export const VEHICLE_ASSETS=Object.freeze({
  mclaren:imported('mclaren-mcl39.glb','mclaren-mcl39','mclaren-art.js','fitMcLaren','mclaren-mcl39-garage.glb'),
  puma:imported('ford-puma-rally1.glb','puma','puma-art.js','fitPuma','ford-puma-rally1-garage.glb'),
  skoda:imported('skoda.glb','skoda','rally-art.js','fitRally','skoda-garage.glb'),
  polo:imported('polo.glb','polo','rally-art.js','fitRally','polo-garage.glb'),
  mazda6:imported('mazda6.glb','mazda6','mazda-art.js','fitMazda','mazda6-garage.glb'),
  polo2009:imported('polo2009.glb','polo2009','polo2009-art.js','fitPolo2009'),
  f1:authored(),ferrari:authored(),golf:authored(),comet:pig('comet'),manta:pig('manta'),rose:webPig('rose'),ember:webPig('ember'),abyss:webPig('abyss'),star:webPig('star'),duck:authored(),pelican:authored(),
  van:authored('unsupported'),truck:authored('unsupported'),
});
export const cartoonVehicleKeys=Object.freeze(["comet","manta","rose","ember","abyss","star","polo2009","mazda6","pelican"]);
export function cartoonVehicleFiles(){
  const files=new Set(["mazda6-faw-badge.png"]);
  for(const id of cartoonVehicleKeys){const a=vehicleAsset(id);if(a.source!=='glb')continue;files.add(a.model);if(a.loader==='pig-shared-art.js')files.add(a.model.replace('.glb','-lod.glb'));if(a.garage)files.add(a.garage);files.add(a.credit+"-credit.txt");}
  return [...files].sort();
}
export function vehicleAsset(id){
  const entry=VEHICLE_ASSETS[id];
  if(!entry)throw new Error(`Unknown vehicle asset: ${id}`);
  return entry;
}
export function vehicleModelURL(id){
  const entry=vehicleAsset(id);
  if(!entry.model)throw new Error(`${id} is procedurally authored, not a GLB asset`);
  return `./assets/vehicle-previews/${entry.model}`;
}
export const sharedModelKeys=Object.freeze(Object.keys(VEHICLE_ASSETS).filter(id=>VEHICLE_ASSETS[id].nativeDefault==='shared'));
export const detailedModelKeys=Object.freeze(Object.keys(VEHICLE_ASSETS).filter(id=>VEHICLE_ASSETS[id].nativeDefault==='detailed'));
export function publishedVehicleFiles(){
  const files=new Set(['mazda6-faw-badge.png']);
  for(const [id,asset] of Object.entries(VEHICLE_ASSETS)) {
    if(asset.source!=='glb'||asset.nativeSource==='web-only')continue;
    files.add(asset.model);if(asset.garage)files.add(asset.garage);
    // McLaren credit currently lives in the project's asset-credits document.
    if(id!=='mclaren')files.add(`${asset.credit}-credit.txt`);
  }
  return [...files].sort();
}
