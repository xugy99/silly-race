// Export the same cockpit geometry and original textures as the web game.
import * as T from 'three';

function glb(data,chunks,size){
  data.buffers=[{byteLength:size}];
  let text=new TextEncoder().encode(JSON.stringify(data));
  const jsonSize=(text.length+3)&~3,binSize=(size+3)&~3;
  const bytes=new Uint8Array(28+jsonSize+binSize),dv=new DataView(bytes.buffer);
  dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,bytes.length,true);
  dv.setUint32(12,jsonSize,true);dv.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+jsonSize);bytes.set(text,20);
  dv.setUint32(20+jsonSize,binSize,true);dv.setUint32(24+jsonSize,0x004e4942,true);
  for (const [offset,chunk] of chunks) bytes.set(chunk,28+jsonSize+offset);
  return bytes;
}
function imageBytes(texture){
  const source=texture.image;
  if(!source || !source.width || !source.height) throw new Error('No texture source');
  const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
  const ctx=canvas.getContext('2d');
  if(source.data)ctx.putImageData(new ImageData(new Uint8ClampedArray(source.data),source.width,source.height),0,0);
  else ctx.drawImage(source,0,0);
  const raw=atob(canvas.toDataURL('image/png').split(',')[1]);return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export async function exportCockpit(repo){
  const {cockpit}=await import(repo+'src/vehicles/mclaren-cockpit.js');
  const gloves=await new T.TextureLoader().loadAsync(repo+'assets/mclaren/glove.webp');gloves.colorSpace=T.SRGBColorSpace;
  const chassis=new T.Group();const car={chassis,spinners:[],driverParts:[]};
  cockpit(car,gloves);
  const root=car.interior[0],wheel=root.getObjectByName('McLaren steering wheel');
  root.visible=true;car.turnWheel(0);chassis.updateMatrixWorld(true);
  const wheelAnchor=wheel.getWorldPosition(new T.Vector3());
  const data={asset:{version:'2.0',generator:'Octane actual browser cockpit export'},bufferViews:[],accessors:[],meshes:[],nodes:[],materials:[],images:[],textures:[],samplers:[{wrapS:10497,wrapT:10497,magFilter:9729,minFilter:9987}],scenes:[{nodes:[0,1]}],scene:0};
  const chunks=[],materials=new Map(),images=new Map();let size=0;
  const view=(a,target)=>{size=(size+3)&~3;const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);const i=data.bufferViews.length;data.bufferViews.push({buffer:0,byteOffset:size,byteLength:bytes.length,...(target?{target}:{})});chunks.push([size,bytes]);size+=bytes.length;return i;};
  const accessor=(a,type,component,min,max)=>{const stride=type==='VEC3'?3:type==='VEC2'?2:type==='VEC4'?4:1;const i=data.accessors.length;data.accessors.push({bufferView:view(a,component===5125?34963:34962),componentType:component,type,count:a.length/stride,...(min?{min,max}:{})});return i;};
  const texture=(map)=>{if(images.has(map.image))return images.get(map.image);const i=data.images.length;data.images.push({name:'cockpit_tex_'+i,bufferView:view(imageBytes(map)),mimeType:'image/png'});const t=data.textures.length;data.textures.push({sampler:0,source:i});images.set(map.image,t);return t;};
  const material=(m,n)=>{if(materials.has(m))return materials.get(m);const p={baseColorFactor:[Math.min(1,m.color?.r??1),Math.min(1,m.color?.g??1),Math.min(1,m.color?.b??1),m.opacity??1],roughnessFactor:m.roughness??.7,metallicFactor:m.metalness??0};if(m.map)p.baseColorTexture={index:texture(m.map)};
    const item={name:'CockpitMaterial_'+data.materials.length+'_'+(n||'trim').replace(/[^a-zA-Z0-9]+/g,'_').slice(0,25),pbrMetallicRoughness:p,doubleSided:m.side===T.DoubleSide};if(m.normalMap)item.normalTexture={index:texture(m.normalMap),texCoord:1,scale:Math.abs(m.normalScale?.x??1)};
    // Reserve the wheel LCD for live UE instrumentation, not a baked speed/gear reading.
    if(m.isMeshBasicMaterial){delete p.baseColorTexture;p.baseColorFactor=[.008,.012,.017,1];p.roughnessFactor=.42;}
    const i=data.materials.length;data.materials.push(item);materials.set(m,i);return i;};
  const meshGroups=[new Map(),new Map()];
  const pos=new T.Vector3(),normal=new T.Vector3(),uv=new T.Vector2(),normalM=new T.Matrix3();
  const coord=(v)=>[-v.z,v.y,v.x*(2/2.117)];
  function texcoord(uv,map){if(!map)return [uv.x,1-uv.y];let x=uv.x*map.repeat.x+map.offset.x,y=uv.y*map.repeat.y+map.offset.y;return [x,map.flipY?1-y:y];}
  root.traverse(mesh=>{if(!mesh.isMesh)return;let moving=false;for(let p=mesh;p;p=p.parent)if(p===wheel)moving=true;
    const geo=mesh.geometry;const position=geo.getAttribute('position'),normals=geo.getAttribute('normal'),tex=geo.getAttribute('uv'),colors=geo.getAttribute('color'),index=geo.index;const count=index?.count??position.count;
    const groups=geo.groups.length?geo.groups:[{start:0,count,materialIndex:0}];const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];normalM.getNormalMatrix(mesh.matrixWorld);
    for(const group of groups){const m=mats[group.materialIndex]??mats[0];const verts=new Map(),p=[],n=[],t0=[],t1=[],c=[],indices=[];const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      function vertex(i){if(verts.has(i))return verts.get(i);const k=p.length/3;verts.set(i,k);pos.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);if(moving)pos.sub(wheelAnchor);const q=coord(pos);p.push(...q);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j]);}if(normals)normal.fromBufferAttribute(normals,i).applyMatrix3(normalM).normalize();else normal.set(0,1,0);const nq=coord(normal);const len=Math.hypot(...nq)||1;n.push(...nq.map(v=>v/len));if(tex)uv.fromBufferAttribute(tex,i);else uv.set(0,0);t0.push(...texcoord(uv,m.map));t1.push(...texcoord(uv,m.normalMap));if(colors)c.push(colors.getX(i),colors.getY(i),colors.getZ(i));return k;}
      const negative=mesh.matrixWorld.determinant()<0;
      for(let i=group.start;i<Math.min(group.start+group.count,count);i+=3){const a=vertex(index?index.getX(i):i),b=vertex(index?index.getX(i+1):i+1),c=vertex(index?index.getX(i+2):i+2);indices.push(...(negative?[a,c,b]:[a,b,c]));}
      if(!indices.length)continue;
      const mat=material(m,mesh.name),map=meshGroups[moving?1:0];
      if(!map.has(mat))map.set(mat,{p:[],n:[],t0:[],t1:[],c:[],indices:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]});
      const dst=map.get(mat),off=dst.p.length/3;
      for(const [key,values] of Object.entries({p,n,t0,t1,c:colors?c:new Array(p.length).fill(1)}))for(const value of values)dst[key].push(value);
      for(const ix of indices)dst.indices.push(ix+off);
      for(let j=0;j<3;j++){dst.lo[j]=Math.min(dst.lo[j],lo[j]);dst.hi[j]=Math.max(dst.hi[j],hi[j]);}
    }
  });
  for(const [i,name] of ['CockpitTrim','CockpitWheelRig'].entries()){
    const primitives=[];
    for(const [mat,v] of meshGroups[i]){
      const attributes={POSITION:accessor(new Float32Array(v.p),'VEC3',5126,v.lo,v.hi),NORMAL:accessor(new Float32Array(v.n),'VEC3',5126),TEXCOORD_0:accessor(new Float32Array(v.t0),'VEC2',5126),TEXCOORD_1:accessor(new Float32Array(v.t1),'VEC2',5126),COLOR_0:accessor(new Float32Array(v.c),'VEC3',5126)};
      primitives.push({attributes,indices:accessor(new Uint32Array(v.indices),'SCALAR',5125),material:mat,mode:4});
    }
    data.nodes.push({name,mesh:i});data.meshes.push({name,primitives});
  }
  data.extras={wheelAnchorCM:coord(wheelAnchor).map(v=>100*v)};
  return glb(data,chunks,size);
}
