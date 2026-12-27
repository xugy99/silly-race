// Runs inside the export page (see export_web_car.py). Builds the player's car exactly as the web game does,
// then writes every visible mesh, material and texture to a GLB, with the parts that move kept apart.
import * as T from 'three';

import {vehicleAsset} from '/assets/vehicles/catalog.mjs';
// Camera of the driving view, from src/render/driving-camera.js: vertical field of view, pitch, and the McLaren's own eye point.
const VIEW={mclaren:{fov:50,pitch:-.189,eye:[0,1.082,-.273]},mazda6:{fov:72,pitch:-.162},polo2009:{fov:72,pitch:-.162},rally:{fov:68,pitch:-.153}};
const SAMPLE={speed:20,rpm:3000,angle:.3};       // readings used to find what moves
const warnings=[];

/** While drawing the instruments, remember each text so the ones that follow a reading can be found and left out. */
const ink={on:false,counts:new Map(),calls:[],skip:new Set(),ids:new Map()};
const fillText=CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
  if(ink.on){
    if(!ink.ids.has(this.canvas))ink.ids.set(this.canvas,ink.ids.size);
    const n=ink.counts.get(this.canvas)??0,id=ink.ids.get(this.canvas)+':'+n;ink.counts.set(this.canvas,n+1);
    if(ink.skip.has(id))return;
    const p=new DOMPoint(x,y).matrixTransform(this.getTransform());
    ink.calls.push({id,canvas:this.canvas,text:String(text),x:p.x,y:p.y,px:parseFloat(this.font.match(/([\d.]+)px/)[1])*Math.abs(this.getTransform().d||1),align:this.textAlign,baseline:this.textBaseline,color:String(this.fillStyle)});
  }
  return fillText.call(this,text,x,y,...rest);
};

function paint(car,{speed=0,rpm=0,gear=1}){
  ink.on=true;ink.counts.clear();ink.calls=[];
  car.paintInstruments?.(speed,rpm/9000,gear,vehicleAsset(car.kind).source==='glb'?[]:undefined,0,null,rpm);
  ink.on=false;return ink.calls;
}
/** Numbers that follow the car. The final picture is drawn without them, for the game to write its own. */
function liveNumbers(car){
  const changes={speed:{speed:SAMPLE.speed},gear:{gear:3},rpm:{rpm:SAMPLE.rpm}},live=[];
  for(const [shows,values] of Object.entries(changes)){
    paint(car,{speed:77,rpm:7777,gear:5});const before=paint(car,{}),after=paint(car,values);
    for(const a of before){const b=after.find(c=>c.id===a.id);if(b&&b.text!==a.text&&!live.some(l=>l.id===a.id))live.push({...b,shows});}
  }
  for(const l of live)ink.skip.add(l.id);
  paint(car,{speed:77,rpm:7777,gear:5});paint(car,{});return live;
}

function setView(car,inside){
  for(const p of car.interior)p.visible=inside;
  for(const p of car.driverParts)p.visible=!inside;
  car.helmet.visible=(car.kind==='f1'||car.kind==='mclaren')&&!inside;
  car.setCabinGlass?.(inside);car.setDriverView?.(inside?'cockpit':'close');
}
/** Visible meshes of one view with the material each one has there. */
function visible(car){
  const found=new Map(),pads=new Set(car.pads);
  (function walk(node){
    if(!node.visible||pads.has(node)||node.name==='contact')return;
    if(node.isSprite||node.isLine||node.isPoints){warnings.push(`skipped ${node.type} ${node.name}`);return;}
    if(node.isMesh)found.set(node,node.material);
    for(const child of node.isLOD?[node.levels[0].object]:node.children)walk(child);
  })(car.group);
  return found;
}

const EPS=1e-6;
// Poses are taken inside the car group: the McLaren group is narrowed, which would hide a plain rotation.
const poses=(car,meshes)=>{car.group.updateMatrixWorld(true);const own=(vehicleAsset(car.kind).source==='web-procedural'&&car.chassis?car.chassis:car.group).matrixWorld.clone().invert();return new Map(meshes.map(m=>[m,own.clone().multiply(m.matrixWorld)]));};
const same=(a,b)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<EPS);
/** Rotation that takes one pose to another: axis, angle and whether the size stayed. */
function turn(from,to){
  const d=to.clone().multiply(from.clone().invert()),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();d.decompose(p,q,s);
  if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
  const sin=Math.hypot(q.x,q.y,q.z),angle=2*Math.atan2(sin,q.w);
  return {angle,axis:sin>1e-9?[q.x/sin,q.y/sin,q.z/sin]:[0,0,1],rigid:Math.abs(s.x-1)+Math.abs(s.y-1)+Math.abs(s.z-1)<1e-3};
}
/** The highest node above a mesh that moved: its own origin is the pivot. */
function pivotOf(mesh,before,after){
  const chain=[];for(let n=mesh;n;n=n.parent)chain.push(n);
  let top=mesh;for(const n of chain)if(before.has(n)&&!same(before.get(n),after.get(n)))top=n;
  return top;
}
function findMovers(car,all){
  const nodes=[];car.group.traverse(n=>nodes.push(n));
  const at=(fn)=>{fn();return poses(car,nodes);};
  const steer=angle=>{if(car.kind==='pelican')car.steerPivots[0].rotation.y=angle;else car.turnWheel(angle);};
  const rest=()=>{car.resetHands?.();steer(0);paint(car,{});},still=at(rest);
  const wheel=at(()=>steer(SAMPLE.angle));rest();
  const label=new Map(),pivots={};
  const spin=turnOfLargest(all,still,wheel);
  if(!spin)throw new Error('The steering wheel does not turn');
  pivots.steering={...spin.turn,node:pivotOf(spin.mesh,still,wheel),ratio:spin.turn.angle/SAMPLE.angle};
  for(const m of all){
    if(same(still.get(m),wheel.get(m)))continue;
    const t=turn(still.get(m),wheel.get(m)),along=t.axis.reduce((s,v,i)=>s+v*spin.turn.axis[i],0);
    label.set(m,t.rigid&&along>.95&&t.angle>.5*spin.turn.angle?'steering':'arms');
  }
  for(const [name,value,shows] of [['needle_speed',{speed:SAMPLE.speed},'speed'],['needle_rpm',{rpm:SAMPLE.rpm},'rpm']]){
    const moved=at(()=>paint(car,value));rest();
    for(const m of all)if(!label.has(m)&&!same(still.get(m),moved.get(m))){
      const t=turn(still.get(m),moved.get(m));label.set(m,name);
      pivots[name]??={...t,node:pivotOf(m,still,moved),shows,reading:shows==='speed'?SAMPLE.speed*3.6:SAMPLE.rpm};
    }
  }
  for(const [shift,held] of [[1,false],[-1,false],[0,true]]){
    const moved=at(()=>{for(let i=0;i<6;i++)car.turnWheel(0,shift,held,.04,{gear:3});});rest();
    for(const m of all)if(!label.has(m)&&!same(still.get(m),moved.get(m)))label.set(m,'lever '+(pivotOf(m,still,moved).name||'control'));
  }
  const wheelNames=new Map();
  car.spinners.forEach(w=>{
    const at=w.getWorldPosition(new T.Vector3()),base='wheel_'+(w.userData.front?'F':'R')+(at.x<=0?'L':'R');
    const count=wheelNames.get(base)??0;wheelNames.set(base,count+1);const name=count?base+(count+1):base;
    pivots[name]={node:w,axis:[1,0,0],lean:w.rotation.z};
    w.traverse(m=>{if(m.isMesh)label.set(m,name);});
  });
  car.group.updateMatrixWorld(true);return {label,pivots};
}
function turnOfLargest(all,still,moved){
  let best=null;
  for(const m of all){
    if(same(still.get(m),moved.get(m)))continue;
    const t=turn(still.get(m),moved.get(m)),size=(m.geometry.index??m.geometry.attributes.position).count;
    if(t.rigid&&(!best||size>best.size))best={mesh:m,turn:t,size};
  }
  return best;
}

/** GLB writer: one buffer, one mesh per node. */
function writer(){
  const data={asset:{version:'2.0',generator:'Octane web car export'},extensionsUsed:['KHR_texture_transform'],bufferViews:[],accessors:[],meshes:[],nodes:[],materials:[],images:[],textures:[],samplers:[{wrapS:10497,wrapT:10497,magFilter:9729,minFilter:9987}],scenes:[{nodes:[]}],scene:0},chunks=[];let size=0;
  const view=(a,target)=>{const at=(size+3)&~3;data.bufferViews.push({buffer:0,byteOffset:at,byteLength:a.byteLength,...(target?{target}:{})});chunks.push([at,new Uint8Array(a.buffer,a.byteOffset,a.byteLength)]);size=at+a.byteLength;return data.bufferViews.length-1;};
  return {data,view,
    accessor(a,type,bounds){const width={VEC2:2,VEC3:3,SCALAR:1}[type],index=type==='SCALAR';data.accessors.push({bufferView:view(a,index?34963:34962),componentType:index?5125:5126,type,count:a.length/width,...bounds});return data.accessors.length-1;},
    finish(){
      const total=(size+3)&~3;data.buffers=[{byteLength:total}];const json=new TextEncoder().encode(JSON.stringify(data)),pad=(json.length+3)&~3;
      const out=new Uint8Array(28+pad+total),v=new DataView(out.buffer);out.fill(32,20,20+pad);
      [0x46546c67,2,out.length,pad,0x4e4f534a].forEach((n,i)=>v.setUint32(i*4,n,true));out.set(json,20);v.setUint32(20+pad,total,true);v.setUint32(24+pad,0x004e4942,true);
      for(const [at,bytes] of chunks)out.set(bytes,28+pad+at);return out;
    }};
}

const MAPS=['map','normalMap','roughnessMap','metalnessMap','emissiveMap','bumpMap','aoMap','alphaMap'];
const hex=c=>c.getHexString();
function surfaces(file){
  const materials=new Map(),images=new Map(),names=new Map();
  const unique=name=>{const n=(names.get(name)??0)+1;names.set(name,n);return n===1?name:name+'_'+n;};
  async function image(t){
    const src=t.image;if(!src?.width)throw new Error('Texture without a picture: '+t.name);
    if(images.has(src))return images.get(src);
    const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d');
    if(src.data){
      const n=src.data.length/(src.width*src.height),rgba=new Uint8ClampedArray(src.width*src.height*4);
      for(let i=0;i<src.width*src.height;i++)for(let j=0;j<4;j++)rgba[i*4+j]=j<n?src.data[i*n+j]:j===3?255:src.data[i*n];
      x.putImageData(new ImageData(rgba,src.width,src.height),0,0);
    }else x.drawImage(src,0,0);
    const bytes=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());
    const {data}=file,i=data.images.length;data.images.push({name:'web_'+i,bufferView:file.view(bytes),mimeType:'image/png'});data.textures.push({sampler:0,source:i});
    images.set(src,i);return i;
  }
  /** Tiling of a texture as scale and offset of the mesh's own UVs, for pictures whose first row is the top. */
  const tile=t=>({scale:[t.repeat.x,t.flipY?-t.repeat.y:t.repeat.y],offset:[t.offset.x,t.flipY?1-t.offset.y:t.offset.y],channel:t.channel});
  async function material(m,coloured){
    const key=m.uuid+coloured;if(materials.has(key))return materials.get(key);
    const slot=file.data.materials.length;materials.set(key,slot);
    const web={type:m.type,color:m.color?m.color.toArray():[1,1,1],rough:m.roughness??1,metal:m.metalness??0,coat:m.clearcoat??0,coatRough:m.clearcoatRoughness??0,
      emissive:m.emissive?m.emissive.clone().multiplyScalar(m.emissiveIntensity??1).toArray():[0,0,0],opacity:m.opacity,transparent:m.transparent,alphaTest:m.alphaTest,transmission:m.transmission??0,
      doubleSided:m.side===T.DoubleSide,backSide:m.side===T.BackSide,vertexColors:coloured,env:m.envMapIntensity??1,bumpScale:m.bumpScale??0,maps:{}};
    for(const role of MAPS){
      const t=m[role];if(!t)continue;
      if(t.rotation)warnings.push(`${m.name}: ${role} is rotated`);
      web.maps[role]={image:await image(t),clamp:t.wrapS!==T.RepeatWrapping,...tile(t)};
    }
    if(m.normalMap){const f=web.maps.normalMap.scale;web.normalScale=[m.normalScale.x*Math.sign(f[0]),-m.normalScale.y*Math.sign(f[1])];}
    if(String(m.onBeforeCompile)!==String(new T.Material().onBeforeCompile))web.shader=String(m.onBeforeCompile).slice(0,4000);
    const name=unique((m.name||`web_${m.color?hex(m.color):'none'}_${Math.round(web.rough*100)}_${Math.round(web.metal*100)}`).replace(/[^A-Za-z0-9]+/g,'_').slice(0,48));
    file.data.materials.push({name,doubleSided:web.doubleSided,pbrMetallicRoughness:{baseColorFactor:[...web.color.map(v=>Math.min(1,v)),1],roughnessFactor:Math.min(1,web.rough),metallicFactor:Math.min(1,web.metal),...(m.map?{baseColorTexture:{index:web.maps.map.image}}:{})},extras:{web:JSON.stringify(web)}});
    return slot;
  }
  return material;
}

/** The mesh in car space, relative to its pivot. Morphs, instances and mirrored sizes are applied. */
function bake(mesh,range,pivot,uvTile){
  const g=mesh.geometry,{position,normal,uv,color}=g.attributes,index=g.index,seen=new Map(),out={p:[],n:[],t:[],c:[],i:[]};
  const p=new T.Vector3(),n=new T.Vector3(),morphs=g.morphAttributes.normal,copies=mesh.isInstancedMesh?mesh.count:1,one=new T.Matrix4();
  if(range.start===0&&!normal)g.computeVertexNormals();
  for(let k=0;k<copies;k++){
    const world=mesh.matrixWorld.clone();if(mesh.isInstancedMesh){mesh.getMatrixAt(k,one);world.multiply(one);}
    const nm=new T.Matrix3().getNormalMatrix(world),flip=world.determinant()<0;seen.clear();
    const vertex=i=>{
      if(seen.has(i))return seen.get(i);
      const v=out.p.length/3;seen.set(i,v);mesh.getVertexPosition(i,p);p.applyMatrix4(world).sub(pivot);out.p.push(p.x,p.y,p.z);
      n.fromBufferAttribute(g.attributes.normal,i);
      if(morphs)morphs.forEach((a,j)=>{const w=mesh.morphTargetInfluences[j];if(!w)return;const d=new T.Vector3().fromBufferAttribute(a,i);if(!g.morphTargetsRelative)d.sub(new T.Vector3().fromBufferAttribute(g.attributes.normal,i));n.addScaledVector(d,w);});
      n.applyMatrix3(nm).normalize();out.n.push(n.x,n.y,n.z);
      const [u,w]=uv?[uv.getX(i),uv.getY(i)]:[0,0];out.t.push(u*uvTile.scale[0]+uvTile.offset[0],w*uvTile.scale[1]+uvTile.offset[1]);
      if(color)out.c.push(color.getX(i),color.getY(i),color.getZ(i));
      return v;
    };
    const end=Math.min(range.start+range.count,(index??position).count);
    for(let i=range.start;i+2<end;i+=3){const [a,b,c]=[0,1,2].map(j=>vertex(index?index.getX(i+j):i+j));out.i.push(...(flip?[a,c,b]:[a,b,c]));}
  }
  return out;
}
const NO_TILE={scale:[1,-1],offset:[0,1],channel:0};
function bounds(p){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i++){min[i%3]=Math.min(min[i%3],p[i]);max[i%3]=Math.max(max[i%3],p[i]);}
  return {min,max};
}

/** Where a live number sits on the car: its point, the way it faces, its up direction and the metres per canvas pixel. */
function place(live,meshes,label){
  for(const mesh of meshes){
    const map=[mesh.material].flat().map(m=>m.map).find(t=>t?.image===live.canvas);if(!map)continue;
    const {position,uv}=mesh.geometry.attributes,index=mesh.geometry.index,u=live.x/live.canvas.width,v=1-live.y/live.canvas.height;
    for(let i=0;i<(index??position).count;i+=3){
      const id=[0,1,2].map(j=>index?index.getX(i+j):i+j),t=id.map(k=>new T.Vector2(uv.getX(k)*map.repeat.x+map.offset.x,uv.getY(k)*map.repeat.y+map.offset.y)),P=id.map(k=>new T.Vector3().fromBufferAttribute(position,k).applyMatrix4(mesh.matrixWorld));
      const e1=t[1].clone().sub(t[0]),e2=t[2].clone().sub(t[0]),det=e1.x*e2.y-e1.y*e2.x;if(Math.abs(det)<1e-9)continue;
      const d=new T.Vector2(u,v).sub(t[0]),a=(d.x*e2.y-d.y*e2.x)/det,b=(e1.x*d.y-e1.y*d.x)/det;if(a<-1e-4||b<-1e-4||a+b>1.0001)continue;
      const E1=P[1].clone().sub(P[0]),E2=P[2].clone().sub(P[0]),up=E2.clone().multiplyScalar(e1.x/det).addScaledVector(E1,-e2.x/det),right=E1.clone().multiplyScalar(e2.y/det).addScaledVector(E2,-e1.y/det);
      return {shows:live.shows,sample:live.text,at:P[0].clone().addScaledVector(E1,a).addScaledVector(E2,b).toArray(),up:up.clone().normalize().toArray(),normal:right.clone().cross(up).normalize().toArray(),
        size:live.px*up.length()/live.canvas.height,align:live.align,baseline:live.baseline,color:live.color,on_wheel:label.get(mesh)==='steering'};
    }
  }
  warnings.push(`no surface found for the live ${live.shows} number`);return null;
}

export async function exportWebCar(key){
  const entry=vehicleAsset(key);
  const [{makeCar},{createVehicleCatalog}]=await Promise.all(['car-factory.js','catalog.js'].map(f=>import('/src/vehicles/'+f)));
  const art=entry.loader?await import('/src/vehicles/'+entry.loader):null;
  const catalog=createVehicleCatalog(),v=catalog[key],car=makeCar(new T.Scene(),catalog,v.tint,key,{player:true});
  if(art)await art[entry.fit](car,8,undefined,false);car.resetPose?.();car.setBrakeLights(false);car.sideMirrors?.(null);
  car.driverParts??=[];car.interior??=[];
  setView(car,true);const live=liveNumbers(car),inside=visible(car);
  setView(car,false);const outside=visible(car);
  const every=[...new Set([...inside.keys(),...outside.keys()])];
  const picture=new T.Texture(),plain=new Map(every.map(m=>[m,m.material]));car.sideMirrors?.(picture);
  const mirrors=new Set(every.filter(m=>m.material!==plain.get(m)));car.sideMirrors?.(null);
  const lights=[...new Set(every.flatMap(m=>[m.material].flat()))],level=m=>[...(m.emissive?.toArray()??[]),m.emissiveIntensity,...(m.color?.toArray()??[])].join();
  const off=lights.map(level);car.setBrakeLights(true);const brake=new Set(lights.filter((m,i)=>level(m)!==off[i]));car.setBrakeLights(false);
  setView(car,true);const {label,pivots}=findMovers(car,every);
  const file=writer(),material=surfaces(file),origin=new T.Vector3(),tops=new Map();
  const top=name=>{
    if(!tops.has(name)){
      const at=pivots[name]?.node.getWorldPosition(new T.Vector3())??origin;tops.set(name,{at,children:[]});
      file.data.nodes.push({name,translation:at.toArray(),children:tops.get(name).children});file.data.scenes[0].nodes.push(file.data.nodes.length-1);
    }
    return tops.get(name);
  };
  for(const mesh of every){
    const seen=[[inside.get(mesh),'cockpit'],[outside.get(mesh),'outside']].filter(s=>s[0]),shared=seen.length===2&&seen[0][0]===seen[1][0];
    const g=mesh.geometry,all={start:0,count:(g.index??g.attributes.position).count,materialIndex:0},limit=g.drawRange;
    if(limit.start||limit.count!==Infinity)warnings.push(`${mesh.name}: draw range ignored`);
    for(const [mats,where] of shared?[[seen[0][0],'both']]:seen)for(const range of Array.isArray(mats)?g.groups:[all]){
      const m=Array.isArray(mats)?mats[range.materialIndex]:mats;if(!m||m.visible===false)continue;
      const coloured=!!(m.vertexColors&&g.attributes.color),slot=await material(m,coloured),web=JSON.parse(file.data.materials[slot].extras.web);
      const lead=web.maps.map??web.maps.normalMap??web.maps.roughnessMap??web.maps.bumpMap??web.maps.emissiveMap??NO_TILE,part=top(label.get(mesh)??'body');
      if(lead.channel)warnings.push(`${mesh.name}: uses UV channel ${lead.channel}`);
      const b=bake(mesh,range,part.at,lead);if(!b.i.length)continue;
      if(lead.clamp&&b.t.some(x=>x<-.01||x>1.01))warnings.push(`${mesh.name||'mesh'} (${file.data.materials[slot].name}): picture is clamped at its edge`);
      const attributes={POSITION:file.accessor(new Float32Array(b.p),'VEC3',bounds(b.p)),NORMAL:file.accessor(new Float32Array(b.n),'VEC3'),TEXCOORD_0:file.accessor(new Float32Array(b.t),'VEC2')};
      if(coloured)attributes.COLOR_0=file.accessor(new Float32Array(b.c),'VEC3');
      const name=(mesh.name||'mesh').replace(/[^A-Za-z0-9]+/g,'_').slice(0,40)+'_'+file.data.meshes.length;
      file.data.meshes.push({name,primitives:[{attributes,indices:file.accessor(new Uint32Array(b.i),'SCALAR'),material:slot,mode:4}]});
      part.children.push(file.data.nodes.length);file.data.nodes.push({name,mesh:file.data.meshes.length-1,extras:{seen:where,mirror:mirrors.has(mesh),brake:brake.has(m),web_name:mesh.name}});
    }
  }
  const view=VIEW[key]??VIEW.rally,[sx,sy,sz]=v.shellScale,move={};
  for(const [name,{node,...rest}] of Object.entries(pivots))move[name]={...rest,at:node.getWorldPosition(new T.Vector3()).toArray()};
  setView(car,true);
  file.data.extras={key,catalog:JSON.parse(JSON.stringify(v)),eye:view.eye??[(v.eyeX??v.seatX??0)*sx,v.cock[0]*sy,-v.cock[1]*sz],fov:view.fov,pitch:view.pitch,pivots:move,readouts:live.map(l=>place(l,every,label)).filter(Boolean),warnings:[...new Set(warnings)]};
  if(!file.data.images.length)for(const k of ['images','textures'])delete file.data[k];
  delete file.data.extensionsUsed;return file.finish();
}
