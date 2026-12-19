import * as T from 'three';

export const hexString = value => '#' + value.toString(16).padStart(6, '0');

export function seeded(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2**32);
}
export function paintTexture(n,draw) {
  const c=document.createElement('canvas');c.width=c.height=n;
  draw(c.getContext('2d'),n);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}

export function scatter(scene,geo,mat,items,shadow=true) {
  if(!items.length)return;
  // Allow Three.js to cull dense roadside batches outside each camera.
  if(items.length>800){
    const regions=new Map();
    for(const item of items){
      const cell=Math.floor(item[0]/150)+','+Math.floor(item[2]/150);
      if(!regions.has(cell))regions.set(cell,[]);
      regions.get(cell).push(item);
    }
    if(regions.size>1){
      for(const group of regions.values())scatter(scene,geo,mat,group,shadow);
      return;
    }
  }
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  const o=new T.Object3D();
  for(const [i,[x,y,z,sx,sy,sz,yaw,color]] of items.entries()){
    o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(0,yaw,0);o.updateMatrix();
    mesh.setMatrixAt(i,o.matrix);
    if(color!==undefined)mesh.setColorAt(i,new T.Color(color));
  }
  mesh.castShadow=shadow;mesh.receiveShadow=shadow;
  scene.add(mesh);
}
