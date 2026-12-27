import {vehicleModelURL} from '../../assets/vehicles/catalog.mjs';
import * as T from 'three';
import {loadModel,reflectCoat,reflectionProbe} from './vehicle-finish.js';
import {canvasTexture} from '../shared/textures.js';
import {mazdaCockpit} from './mazda-cockpit.js';
import {chinaAlloyWheel,cutOriginalRear,chinaSideTrim,chinaRearFascia} from './mazda-china-trim.js';

// Values are sRGB, roughness and metalness. The source merges unrelated
// finishes and uses a stone texture on mechanical parts.
const finishes={
  Speakers:[0x1d1a1b,.78,0],Black:[0x18191c,.64,0],Trim:[0x272729,.43,0],Gear:[0x3b3c40,.55,.4],
  Cabin:[0x383638,.74,0],Console:[0x29282a,.47,.21],Chrome:[0xd4d7da,.21,.86],
  MirrorBase:[0x19191b,.48,0],MirrorL:[0xb6c0ce,.11,.9],MirrorR:[0xb6c0ce,.11,.9],
  CabinMirror:[0x19191b,.48,0],Antenna:[0x171717,.58,0],
  Window:[0x283743,.12,.34],Lens:[0xaac2d4,.12,.49],Lamp:[0xb6c2ce,.21,.78],
  Light:[0xfaf9fa,.18,.34],Tail:[0xa21116,.24,.42],Stop:[0xca1419,.22,.4],
  Reverse:[0xf0edef,.18,.62],Amber:[0xe9a159,.32,.18],Tyre:[0xffffff,.85,0],
};
export async function fitMazda(car,anisotropy,progress,preview=false){
  const leather=await loadLeather();
  const model=await loadModel(vehicleModelURL('mazda6'),anisotropy,progress,preview);
  const paint=new T.MeshPhysicalMaterial({name:'25H Silver Contrail Metallic',color:car.v.tint,
    metalness:.77,roughness:.43,clearcoat:.68,clearcoatRoughness:.28,envMapIntensity:.60});
  car.driverParts=[];car.interior=[];
  let stop,glass,referencePaint;
  model.traverse(source=>{
    if(!source.isMesh)return;
    const {name,material:m}=source;
    // The FAW sedan has a glass antenna and an unadorned boot lid.
    if(name==='Antenna'||name==='Tail')return;
    const mesh=new T.Mesh(source.geometry,m);
    if(name==='Black'){
      const g=source.geometry.clone();
      splitRegion(g,(x,y,z)=>Math.abs(x)<.655&&y>1.008&&z>1.94)?.dispose();
      // Remove the American dark aero valance before fitting the smooth sedan bumper.
      splitRegion(g,(x,y,z)=>y<.49&&z>1.70&&Math.abs(x)<.838)?.dispose();
      mesh.geometry=g;
    }
    if(name==='Stop'){
      mesh.geometry=source.geometry.clone();
      splitRegion(mesh.geometry,(x,y,z)=>Math.abs(x)<.255&&y>1.05&&z>2.16)?.dispose();
      splitRegion(mesh.geometry,(x,y,z)=>Math.abs(x)>.645&&y>.81&&y<.95&&z>1.85&&z<1.97)?.dispose();
      splitRegion(mesh.geometry,(x,y,z)=>y<.475&&z>1.75)?.dispose();
    }
    if(name==='Amber'){
      mesh.geometry=source.geometry.clone();
      const marker=splitRegion(mesh.geometry,(x,y,z)=>Math.abs(x)>.78&&y<.622&&y>.49&&z<-1.79);
      marker?.dispose();
      const reflector=splitRegion(mesh.geometry,(x,y,z)=>z>1.90&&
        !(Math.abs(x)>.617&&Math.abs(x)<.639&&y>.855&&y<.878));
      if(reflector){
        const chrome=new T.Mesh(reflector,new T.MeshPhysicalMaterial({color:0xc5c8c7,
          metalness:.65,roughness:.22,clearcoat:.60,clearcoatRoughness:.20,envMapIntensity:.52}));
        chrome.name='FAW clear rear turn-signal reflector';chrome.castShadow=chrome.receiveShadow=true;
        chrome.layers.enable(6);car.chassis.add(chrome);
      }
    }
    mesh.name=name;
    if(source.geometry.hasAttribute('color'))m.vertexColors=true;
    if(name==='Chrome'||name==='Icons')mesh.geometry=removeObsoleteTrim(source.geometry);
    if(name==='Chrome'){
      splitRegion(mesh.geometry,(x,y,z)=>Math.abs(x)>.395&&Math.abs(x)<.55&&y<.415&&z>2.10)?.dispose();
    }
    if(name==='Paint'){
      referencePaint=source.geometry;
      mesh.geometry=cutOriginalRear(source.geometry);
    }
    if(name==='Tail'||name==='Lens'){
      if(mesh.geometry===source.geometry)mesh.geometry=source.geometry.clone();
      splitRegion(mesh.geometry,(x,y,z)=>y<.475&&z>1.8)?.dispose();
    }
    if(name==='Chrome'&&!preview){
      const inner=separateInteriorDoorHandles(mesh.geometry);
      if(inner){
        const handles=new T.Mesh(inner,new T.MeshStandardMaterial({color:0xbfc0bf,metalness:.37,
          roughness:.32,envMapIntensity:.15,vertexColors:inner.hasAttribute('color')}));
        handles.name='Mazda6 interior door handles';handles.receiveShadow=true;
        car.chassis.add(handles);
      }
    }
    if(finishes[m.name]){
      const [color,roughness,metalness]=finishes[m.name];
      m.color.setHex(color);m.roughness=roughness;m.metalness=metalness;
    }
    m.envMapIntensity=.54;
    if(m.name==='Paint'||m.name==='MirrorPaint')mesh.material=paint;
    if(m.name==='Window'||m.name==='Lens'){
      m.transparent=true;m.depthWrite=false;m.opacity=m.name==='Window'?.31:.17;
      if(name==='Window'&&!preview){
        glass=new T.Mesh(mesh.geometry,new T.MeshPhysicalMaterial({color:0xa7b5b3,metalness:.08,
          roughness:.14,clearcoat:.55,clearcoatRoughness:.12,transparent:true,opacity:.045,
          depthWrite:false,side:T.DoubleSide,envMapIntensity:.34}));
        glass.name='cockpit-glazing';glass.visible=false;
      }
    }
    if(m.name==='Stop'){
      stop=m;m.emissive.setHex(0xff0e06);
    }
    if(m.name==='Cabin'){
      m.map=leather['dash-grain'];m.normalMap=leather.normal;m.normalScale.set(.18,.18);
      m.roughness=.79;
      m.emissive.setHex(0x4c4740);m.emissiveIntensity=.18;
      m.envMapIntensity=.18;
    }
    if(m.name==='Cloth'){
      m.color.setHex(0xb9b2a7);m.map=leather['dash-grain'];m.normalMap=leather.normal;
      m.roughnessMap=null;m.normalScale.set(.23,.23);m.roughness=.79;
      m.emissive.setHex(0x504a42);m.emissiveIntensity=.13;m.envMapIntensity=.28;
    }
    if(m.name==='Console'){
      const q=source.geometry.attributes.position,uv=new Float32Array(q.count*2);
      for(let i=0;i<q.count;i++){uv[i*2]=(q.getX(i)+.127)/.254;uv[i*2]=(q.getY(i)-.5)/.405;}
      mesh.geometry=source.geometry.clone();mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
      mesh.material=woodTrim();mesh.material.vertexColors=mesh.geometry.hasAttribute('color');
    }
    mesh.castShadow=!m.transparent;mesh.receiveShadow=true;
    if(mesh.castShadow)mesh.layers.enable(6);
    if(name.endsWith('_Chrome')){m.color.setHex(0x9fa1a5);m.roughness=.34;m.metalness=.65;}
    if(name.startsWith('wheel_')){
      const id=name.split('_')[1];
      const spinner=car.spinners.find(w=>w.userData.front===(id[0]==='F')&&(w.parent.position.x<0)===(id[1]==='L'));
      if(name.endsWith('_Chrome')){
        mesh.geometry=chinaAlloyWheel(id[1]==='L'?-1:1);
        mesh.material=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.58,roughness:.36,envMapIntensity:.48});
      }
      spinner.add(mesh);
      car.driverParts.push(mesh);
      return;
    }
    if(name.startsWith('Mirror')){
      mesh.name='Side mirror';
      if(name==='MirrorL'||name==='MirrorR')mesh.userData.mirrorSide=name.slice(-1);
    }
    if(/^(Window|CabinMirror|Levers|Dials)/.test(name))car.driverParts.push(mesh);
    car.chassis.add(mesh);
  });
  if(!stop||!car.chassis.getObjectByName('Paint')||car.spinners.some(w=>w.children.length!==2))
    throw Error('Incomplete Mazda6 model');
  car.setBrakeLights=on=>stop.emissiveIntensity=on?2.4:.11;
  car.setBrakeLights(false);
  for(const side of [-1,1]){
    const lens=new T.Mesh(new T.SphereGeometry(1,40,22),stop);
    lens.name='FAW outer round brake lamp';lens.scale.set(.055,.053,.010);
    lens.rotation.y=side*.73;lens.position.set(side*.708,.875,1.939);
    lens.castShadow=lens.receiveShadow=true;car.chassis.add(lens);
  }
  const third=new T.Mesh(new T.BoxGeometry(.32,.025,.035),stop);
  third.name='FAW interior third brake light';third.position.set(0,1.035,1.48);
  car.chassis.add(third);
  for(const side of [-1,1]){
    const repeater=new T.Mesh(new T.SphereGeometry(1,24,16),new T.MeshPhysicalMaterial({color:0xe4e5e2,metalness:.16,
      roughness:.27,clearcoat:.5,clearcoatRoughness:.23,envMapIntensity:.32}));
    repeater.name='FAW clear fender repeater';
    repeater.scale.set(.012,.023,.040);repeater.position.set(side*.877,.743,-.94);
    car.chassis.add(repeater);
  }
  chinaSideTrim(car.chassis,paint,referencePaint);
  chinaRearFascia(car.chassis,paint,referencePaint);
  await addChinaBadge(car.chassis);
  if(!preview){mazdaCockpit(car,leather);if(glass){car.chassis.add(glass);car.interior.push(glass);}}
  let capture;
  car.trackReflections=(renderer,scene,sun)=>capture??=reflectionProbe(renderer,scene,car.group,[paint],sun,(m,lighting)=>{
    m.onBeforeCompile=shader=>{
      reflectCoat(shader,lighting,'1.15');
      shader.fragmentShader=shader.fragmentShader.replace('vec3 radianceCar=textureLod(trackEnv,ray,1.15).rgb;',
        'vec3 radianceCar=textureLod(trackEnv,ray,1.15).rgb; radianceCar=mix(radianceCar,vec3(dot(radianceCar,vec3(.2126,.7152,.0722))),.50);');
    };
    m.customProgramCacheKey=()=> 'mazda-silver';
    m.needsUpdate=true;
  });
  car.group.userData.vehicleArt=car.kind;
}

let chinaBadgeTexture;
async function addChinaBadge(chassis){
  const body=chassis.getObjectByName('Paint');
  const surface=new T.Mesh(body.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
  surface.updateMatrixWorld(true);
  const map=await (chinaBadgeTexture??=new T.TextureLoader().loadAsync('./assets/vehicle-previews/mazda6-faw-badge.png'));
  map.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(.166,.0415,24,4);
  const verts=geo.attributes.position,ray=new T.Raycaster(),dir=new T.Vector3(0,0,-1);
  for(let i=0;i<verts.count;i++){
    const x=.405+verts.getX(i),y=.762+verts.getY(i);
    ray.set(new T.Vector3(x,y,3),dir);
    const hit=ray.intersectObject(surface,false)[0];
    const panelZ=2.166-.30*(x-.42)-.70*(x-.42)**2-.04*(y-.762);
    verts.setXYZ(i,x,y,((hit&&hit.point.z>1.9)?hit.point.z:panelZ)+.004);
  }
  geo.computeVertexNormals();surface.material.dispose();
  const badge=new T.Mesh(geo,new T.MeshStandardMaterial({map,transparent:true,alphaTest:.16,
    depthWrite:true,metalness:.48,roughness:.31,emissive:0x444444,emissiveMap:map}));
  badge.name='FAW Chinese rear badge';chassis.add(badge);
}

function removeObsoleteTrim(geometry){
  const result=geometry.clone(),p=result.attributes.position,indices=result.index;
  if(!indices)return result;
  const kept=[];
  const oldBadge=i=>p.getX(i)>.315&&p.getX(i)<.49&&p.getY(i)>.74&&p.getY(i)<.78&&p.getZ(i)>2.10;
  const oldPedal=i=>p.getX(i)>-.51&&p.getX(i)<-.215&&p.getY(i)>.285&&p.getY(i)<.54&&p.getZ(i)>-1.008&&p.getZ(i)<-.83;
  for(let i=0;i<indices.count;i+=3){
    const a=indices.getX(i),b=indices.getX(i+1),c=indices.getX(i+2);
    if(!(oldBadge(a)&&oldBadge(b)&&oldBadge(c))&&!(oldPedal(a)&&oldPedal(b)&&oldPedal(c)))kept.push(a,b,c);
  }
  result.setIndex(kept);
  return result;
}

function splitRegion(geometry,predicate,wholeFace=false){
  if(!geometry.index)return null;
  const p=geometry.attributes.position,ix=geometry.index,selected=[],kept=[];
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    const inside=wholeFace?[a,b,c].every(i=>predicate(p.getX(i),p.getY(i),p.getZ(i))):predicate(x,y,z);
    (inside?selected:kept).push(a,b,c);
  }
  if(!selected.length)return null;
  const copy=geometry.clone();copy.setIndex(selected);geometry.setIndex(kept);
  return copy;
}

function separateInteriorDoorHandles(geometry){
  if(!geometry.index)return null;
  const p=geometry.attributes.position,ix=geometry.index,inner=[],outer=[];
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const x=Math.abs((p.getX(a)+p.getX(b)+p.getX(c))/3),
      y=(p.getY(a)+p.getY(b)+p.getY(c))/3,
      z=Math.abs((p.getZ(a)+p.getZ(b)+p.getZ(c))/3);
    (x>.61&&x<.81&&y>.72&&y<1.02&&z>.38&&z<.79?inner:outer).push(a,b,c);
  }
  if(!inner.length)return null;
  const copy=geometry.clone();copy.setIndex(inner);geometry.setIndex(outer);
  return copy;
}

let leatherTextures, woodTexture;
function loadLeather(){
  return leatherTextures??=Promise.all(['color','normal','roughness','driver-fabric','dash-grain'].map(async part=>{
    const t=await new T.TextureLoader().loadAsync('./assets/mazda/'+((part==='driver-fabric'||part==='dash-grain')?part:'leather-'+part)+'.webp');
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
    if(part==='color'||part==='driver-fabric'||part==='dash-grain')t.colorSpace=T.SRGBColorSpace;
    return [part,t];
  })).then(Object.fromEntries);
}
function woodTrim(){
  const map=woodTexture??=canvasTexture(512,1024,(c,w,h)=>{
    const d=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      const bend=x+8*Math.sin(y*.012+x*.026)+3*Math.sin(y*.047);
      const n=31+3.4*Math.sin(bend*.57)+2.6*Math.sin(bend*1.24+y*.008)+1.5*Math.sin(bend*2.31);
      d.data.set([n+2,n,n-1,255],i);
    }
    c.putImageData(d,0,0);
  });
  return new T.MeshPhysicalMaterial({map,color:0xc2bdbc,metalness:.04,roughness:.27,
    clearcoat:.77,clearcoatRoughness:.20,envMapIntensity:.38});
}
