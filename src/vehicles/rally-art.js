import {vehicleModelURL} from '../../assets/vehicles/catalog.mjs';
import * as T from 'three';
import {loadModel,reflectCoat,reflectionProbe} from './vehicle-finish.js';
import {rallyCockpit} from './rally-cockpit.js';

// Use the model's own inset glass, so the image stays inside its housing.
function mirrors(car,mesh){
  const {geometry:g,material}=mesh;
  const p=g.attributes.position,keep=[],faces=[[],[]];
  for(let i=0;i<g.index.count;i+=3){
    const j=g.index.getX(i),x=p.getX(j),y=p.getY(j),z=p.getZ(j);
    const glass=car.kind==='polo'||(Math.abs(x)>.738&&y>.89&&y<1&&z>-.585&&z<-.446);
    (glass?faces[Number(x>0)]:keep).push(j,g.index.getX(i+1),g.index.getX(i+2));
  }
  g.setIndex(keep);
  const materials=faces.map((indices,side)=>{
    if(!indices.length)throw Error('Missing '+car.kind+' mirror');
    const cut=new T.BufferGeometry();
    for(const [key,value] of Object.entries(g.attributes))cut.setAttribute(key,value);
    cut.setIndex(indices);
    const bounds=new T.Box3(),point=new T.Vector3();
    for(const j of indices)bounds.expandByPoint(point.fromBufferAttribute(p,j));
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    for(const j of indices){
      bounds.getParameter(point.fromBufferAttribute(p,j),point);
      uv.setXY(j,(side?.28:.72)+(.5-point.x)*.23,point.y);
    }
    cut.setAttribute('uv',uv);
    const live=new T.MeshBasicMaterial({color:0xc1d1df,side:T.DoubleSide});
    const face=new T.Mesh(cut,material);face.name='Rally side mirror glass';
    car.chassis.add(face);
    return {live,face};
  });
  car.sideMirrors=map=>{
    for(const {live,face} of materials){
      if(map&&live.map!==map){live.map=map;live.needsUpdate=true;}
      face.material=map?live:material;
    }
  };
}

function brakeLights(car,mesh){
  const {geometry:g,material}=mesh;
  const p=g.attributes.position,rear=[],rest=[];
  for(let i=0;i<g.index.count;i+=3){
    const j=g.index.getX(i);
    const target=p.getZ(j)>1.5&&p.getY(j)>.65?rear:rest;
    target.push(j,g.index.getX(i+1),g.index.getX(i+2));
  }
  const cut=new T.BufferGeometry();
  for(const [key,value] of Object.entries(g.attributes))cut.setAttribute(key,value);
  cut.setIndex(rear);g.setIndex(rest);
  const lamp=material.clone();
  lamp.emissive.setHex(0xff0810);
  car.chassis.add(new T.Mesh(cut,lamp));
  car.setBrakeLights=on=>lamp.emissiveIntensity=on?1.9:.08;
  car.setBrakeLights(false);
}

export async function fitRally(car,anisotropy,progress,preview=false){
  const model=await loadModel(vehicleModelURL(car.kind),anisotropy,progress,preview);
  const coats=[],cabinEnv={value:null},polo=car.kind==='polo';
  car.interior=[];car.driverParts=[];
  model.traverse(source=>{
    if(!source.isMesh)return;
    const m=source.material,mesh=new T.Mesh(source.geometry,m);
    mesh.name=source.name;mesh.castShadow=!m.transparent;mesh.receiveShadow=true;
    if(mesh.castShadow)mesh.layers.enable(6);
    if(source.name.startsWith('wheel_')){
      const [,id]=source.name.split('_');
      const spinner=car.spinners.find(w=>w.userData.front===(id[0]==='F')&&(w.parent.position.x<0)===(id[1]==='L'));
      (m.name==='Caliper'?spinner.parent:spinner).add(mesh);
      // The closed cabin hides all four wheels. Keep the pivots live and
      // restore the meshes for chase, close, cinema and garage views.
      if(!preview)car.driverParts.push(mesh);
      m.envMapIntensity=.48;
      return;
    }
    if(m.name==='Livery'){
      const paint=new T.MeshPhysicalMaterial({map:m.map,roughness:.34,metalness:.2,clearcoat:.85,
        clearcoatRoughness:.15,envMapIntensity:.52,side:m.side});
      paint.name=car.kind+' livery';mesh.material=paint;coats.push(paint);
    }else if(m.transparent){
      m.depthWrite=false;m.envMapIntensity=.45;
      if(['Material.058','mat_10','mat_25'].includes(m.name))car.driverParts.push(mesh);
    }else{
      m.envMapIntensity=.46;
      // Despite the source name, these are the two open tailpipes.
      // The mirror finish made their interiors look like white caps.
      if(polo&&m.name==='Brake_disc'){
        m.color.setHex(0x55585c);m.roughness=.48;m.metalness=.78;
      }
      if(m.name==='DRL_Emission_material_PL')m.emissiveIntensity=.48;
      if(m.name===(polo?'Material.006':'mat_7'))brakeLights(car,mesh);
    }
    if(!preview&&m.name===(polo?'Window_Glass':'mat_9'))mirrors(car,mesh);
    car.chassis.add(mesh);
  });
  if(!coats[0]?.map||car.spinners.some(w=>!w.children.length))throw Error('Incomplete '+car.kind+' model');
  rallyCockpit(car,cabinEnv,preview);

  let capture;
  car.trackReflections=(renderer,scene,sun)=>capture??=reflectionProbe(renderer,scene,car.group,coats,sun,(m,lighting)=>{
    cabinEnv.value=lighting.trackEnv.value;
    m.onBeforeCompile=shader=>reflectCoat(shader,lighting,'.60');
    m.customProgramCacheKey=()=> 'rally-paint';
    m.needsUpdate=true;
  });
  car.group.userData.vehicleArt=car.kind;
}
