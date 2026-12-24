import * as T from 'three';
import {mergeGeometries} from '../../assets/three-r160/utils/BufferGeometryUtils.js';

// Reuse a tiny grain map already shipped with road-car art. Project the
// physically scaled texture without depending on the donor's missing maps.
export function grainOn(mesh,texture,scale){
  const geo=mesh.geometry.clone(),p=geo.attributes.position,n=geo.attributes.normal,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    uv[2*i]=(nx>ny&&nx>nz?z:x)*9;uv[2*i+1]=(ny>nx&&ny>nz?z:y)*9;
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));smoothNormals(geo);mesh.geometry=geo;mesh.material.bumpMap=texture;mesh.material.bumpScale=scale;mesh.material.map=texture;mesh.material.roughnessMap=texture;
}

// Cache mesh geometry in chassis space once, with the exact existing faces and
// transforms. Animated groups stay under their own physical pivots.
export function batchStatic(car,model,isDynamic){
  car.group.updateMatrixWorld(true);
  const buckets=new Map(),inv=car.chassis.matrixWorld.clone().invert();
  const cabinOnly=o=>{for(let n=o;n;n=n.parent)if(car.interior.includes(n))return true;return false;};
  model.traverse(o=>{
    if(!o.isMesh||isDynamic(o)||o.userData.keepLocal||Array.isArray(o.material)||o.material.transparent)return;
    const g=o.geometry;
    const key=o.material.uuid+'|'+Boolean(o.userData.poloExteriorOnly)+'|'+cabinOnly(o)+'|'+Boolean(g.index)+'|'+Object.entries(g.attributes).sort().map(([n,a])=>n+':'+a.itemSize+':'+a.normalized).join(',')+'|'+o.castShadow;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(o);
  });
  let saved=0;
  for(const nodes of buckets.values()){
    if(nodes.length<2)continue;
    const copies=nodes.map(n=>n.geometry.clone().applyMatrix4(inv.clone().multiply(n.matrixWorld)));
    const merged=mergeGeometries(copies,false);for(const g of copies)g.dispose();
    if(!merged)continue;
    const m=new T.Mesh(merged,nodes[0].material);m.name='Polo batched '+nodes[0].material.name;m.castShadow=nodes[0].castShadow;m.receiveShadow=true;
    car.chassis.add(m);if(nodes[0].userData.poloExteriorOnly)car.driverParts.push(m);if(cabinOnly(nodes[0]))car.interior.push(m);for(const n of nodes)n.removeFromParent();saved+=nodes.length-1;
  }
  car.group.userData.poloMergedDraws=saved;
}

// The retained model has material batches with duplicated UV-seam vertices.
// Connected component bounds use the shared physical position, not UV IDs.
export function connectedMeshBounds(g){
  const p=g.attributes.position,ix=g.index,parent=Array.from({length:p.count},(_,i)=>i),keys=new Map();
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};const join=(a,b)=>{parent[find(a)]=find(b);};
  for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*10000)).join(':');if(keys.has(k))join(i,keys.get(k));else keys.set(k,i);}
  const used=new Set();for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);join(a,b);join(a,c);used.add(a);used.add(b);used.add(c);}
  const bounds=new Map();for(const i of used){const k=find(i),v=[p.getX(i),p.getY(i),p.getZ(i)];let b=bounds.get(k);if(!b){b={min:v.slice(),max:v.slice(),count:0};bounds.set(k,b);}b.count++;for(let d=0;d<3;d++){b.min[d]=Math.min(b.min[d],v[d]);b.max[d]=Math.max(b.max[d],v[d]);}}
  return {find,bounds,used};
}

export function smoothNormals(g){
  const p=g.attributes.position,n=g.attributes.normal;if(!n)return;
  const bins=new Map(),q=10000,original=n.array.slice();
  for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*q)).join(':');(bins.get(k)||bins.set(k,[]).get(k)).push(i);}
  const a=new T.Vector3(),b=new T.Vector3(),sum=new T.Vector3();
  for(const ids of bins.values()){
    if(ids.length<2)continue;
    for(const i of ids){a.fromArray(original,i*3);sum.set(0,0,0);
      for(const j of ids){b.fromArray(original,j*3);if(a.dot(b)>.70)sum.add(b);}
      if(sum.lengthSq()>.01){sum.normalize();n.setXYZ(i,sum.x,sum.y,sum.z);}
    }
  }
  n.needsUpdate=true;
}
// The donor's lower dash assigns material per large triangle. A projected
// continuous production trim seam covers those jagged boundaries in the game.
// Correct the actual donor dashboard's coarse per-face material boundary
// by clipping triangles against the factory trim seam in its own coordinates.
// Every new vertex lies on the existing surface (no floating glovebox panel).

// Densify only long cap triangles before applying the physical shallow dish.
// Bevel/edge triangles are already small and are reused verbatim.
export function refineWheelFace(geo){
  const p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv,out={p:[],n:[],u:[]};
  const v=i=>({p:[p.getX(i),p.getY(i),p.getZ(i)],n:[n.getX(i),n.getY(i),n.getZ(i)],u:[uv.getX(i),uv.getY(i)]});
  const mid=(a,b)=>Object.fromEntries(['p','n','u'].map(k=>[k,a[k].map((x,i)=>(x+b[k][i])*.5)]));
  const length=(a,b)=>Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1],a.p[2]-b.p[2]);
  function emit(a,b,c,depth){if(depth<3&&[a,b,c].every(t=>Math.abs(t.n[2])>.96)&&Math.max(length(a,b),length(b,c),length(c,a))>.028){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);emit(a,ab,ca,depth+1);emit(ab,b,bc,depth+1);emit(ca,bc,c,depth+1);emit(ab,bc,ca,depth+1);return;}for(const t of[a,b,c])for(const k of ['p','n','u'])out[k].push(...t[k]);}
  for(let i=0;i<p.count;i+=3)emit(v(i),v(i+1),v(i+2),0);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(out.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(out.u,2));geo.dispose();return g;
}
