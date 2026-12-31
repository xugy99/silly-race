import {trimGarageCache} from './garage-cache.mjs';

// Own transient preview meshes in one place. A pending fit is shared by all
// selections of the same key; clearing the cache defers release until that
// fit settles so a late loader cannot mutate a disposed mesh.
export function releaseCar(car){
  car.group.removeFromParent();
  const resources=new Set();
  car.group.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);
    if(node.isInstancedMesh)resources.add(node);
    if(node.isSkinnedMesh&&node.skeleton)resources.add(node.skeleton);
    for(const material of [node.material].flat()){
      if(!material)continue;
      resources.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
    }
  });
  for(const resource of resources){
    resource.dispose();
    if(resource.isTexture)resource.image?.close?.();
  }
}

export function createGarageAssets({release=releaseCar}={}){
  const cache=new Map();
  const released=new WeakSet();
  function dispose(car){
    if(released.has(car))return;
    released.add(car);
    release(car);
  }
  function acquire(kind,create){
    let car=cache.get(kind);
    if(!car)car=create();
    cache.delete(kind);cache.set(kind,car);
    return car;
  }
  async function ready(kind,car){
    try{await car.ready;}
    catch(error){
      if(cache.get(kind)===car){cache.delete(kind);dispose(car);}
      throw error;
    }
    car.ready=null;
    return cache.get(kind)===car;
  }
  function clear(){
    const pending=[...cache.values()];cache.clear();
    for(const car of pending){
      if(car.ready)car.ready.then(()=>dispose(car),()=>dispose(car));
      else dispose(car);
    }
  }
  return {acquire,ready,clear,trim:(current,owns)=>trimGarageCache(cache,current,owns,dispose),get size(){return cache.size;}};
}
