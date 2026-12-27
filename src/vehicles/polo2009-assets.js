import {vehicleModelURL} from '../../assets/vehicles/catalog.mjs';
export const POLO_ID='polo2009';
export const POLO_ASSET=vehicleModelURL('polo2009');
export const POLO_PBR='./assets/polo2009';
export const POLO_TEXTURES=Object.freeze(['leather_white','dirty_carpet'].flatMap(name=>['diff','nor_gl','rough'].map(kind=>`${POLO_PBR}/${name}_${kind}_1k.jpg`)));
export async function polo2009Available({full,fetcher=globalThis.fetch}){
  if(!full||!fetcher)return false;
  try{
    const responses=await Promise.all([POLO_ASSET,...POLO_TEXTURES].map(url=>fetcher(url,{method:'HEAD',cache:'no-store'})));
    return responses.every((r,i)=>{
      if(!r.ok||!r.headers)return false;
      const type=(r.headers.get('content-type')||'').toLowerCase();
      if(type.includes('text/html'))return false;
      const length=r.headers.get('content-length');
      if(length!==null)return Number(length)>(i===0?1000000:10000);
      return i===0?/^(model\/gltf-binary|application\/octet-stream)/.test(type):/^image\/jpeg/.test(type);
    });
  }catch{return false;}
}
