import {vehicleModelURL} from '../../assets/vehicles/catalog.mjs';
import * as T from 'three';
import {loadModel,reflectCoat,reflectionProbe} from './vehicle-finish.js';
import {cockpit} from './puma-cockpit.js';

const asset=vehicleModelURL('puma');

// The GLB faces +X. Bake its nested transforms once so pivots, contact
// shadows and the driver's hands all work in the car's metre coordinates.
const alignment=new T.Matrix4().makeRotationY(Math.PI/2);
function mountWheel(car,mesh){
  const geometry=mesh.geometry;
  geometry.computeBoundingBox();
  const center=geometry.boundingBox.getCenter(new T.Vector3());
  const wheel=car.spinners.find(w=>w.userData.front===(center.z<0) && w.parent.position.x*center.x>0);
  geometry.translate(-center.x,-center.y,-center.z);
  mesh.name=mesh.material.name==='MI_Tm_Wheel'?'Puma rim':'Puma tread';
  if(mesh.name==='Puma tread'){
    mesh.material.color.setHex(0x212328);
    mesh.material.roughness=.83;
  }else{
    mesh.material.metalness=.24;
    mesh.material.roughness=.54;
  }
  wheel.add(mesh);
}

function trackFinish(material,lighting){
  material.onBeforeCompile=shader=>reflectCoat(shader,lighting,material.transparent?'.25':'.62');
  material.customProgramCacheKey=()=>material.transparent?'puma-glass':'puma-paint';
  material.needsUpdate=true;
}

// Headlamps and brake LEDs share a single texture and mesh in the file.
// Split the index only. Each lamp keeps the original UVs and lens shape.
function lamps(car,mesh){
  const {index,attributes}=mesh.geometry;
  const front=[],rear=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i);
    const side=attributes.position.getZ(a)>0?rear:front;
    side.push(a,index.getX(i+1),index.getX(i+2));
  }
  const tail=new T.BufferGeometry();
  for(const [key,attr] of Object.entries(attributes))tail.setAttribute(key,attr);
  tail.setIndex(rear);
  mesh.geometry.setIndex(front);
  mesh.material.emissiveIntensity=2.4;
  const red=mesh.material.clone();
  const brake=new T.Mesh(tail,red);
  brake.name='Puma brake lights';
  car.chassis.add(brake);
  car.setBrakeLights=on=>red.emissiveIntensity=on?7.5:.68;
  car.setBrakeLights(false);
}

export async function fitPuma(car,anisotropy,progress,preview=false){
  const model=await loadModel(asset,anisotropy,progress,preview);
  const body=new T.Group(),coats=[];
  body.name='Ford Puma Rally1';
  // The wheel arches span 1.87607 m, excluding the mirror housings.
  body.scale.x=car.v.width/1.87607;
  car.chassis.add(body);
  const cabin=[];
  let sideWindow;
  model.traverse(source=>{
    if(!source.isMesh)return;
    const geometry=source.geometry;
    geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(alignment,source.matrixWorld));
    const m=source.material;
    const mesh=new T.Mesh(geometry,m);
    mesh.castShadow=!m.transparent;
    mesh.receiveShadow=true;
    mesh.name=m.name;
    if(m.name.startsWith('MI_Tm_')){
      mountWheel(car,mesh);
      return;
    }
    // The exporter uses duplicate material names with a .001 suffix on
    // the exterior. The first twelve are the cabin, driver and roll cage.
    if(source.name.startsWith('SK_Int_')){
      cabin.push(mesh);
      body.add(mesh);
      return;
    }
    switch(m.name){
      case 'dummy_material_5.001':
        car.driverParts.push(mesh);
        break;
      case 'dummy_material_17':
        // A narrow, dark strip behind the exterior banner keeps the
        // driver's view clear and hides the reversed sponsor text.
        const {position}=geometry.attributes;
        for(let i=0;i<position.count;i++){
          position.setY(i,1.28+(position.getY(i)-1.28)*.28);
        }
        mesh.material=new T.MeshStandardMaterial({color:0x141820,roughness:.9});
        mesh.castShadow=false;
        car.driverParts.push(mesh);
        break;
      case 'dummy_material_2.001': {
        const paint=new T.MeshPhysicalMaterial({
          map:m.map,metalness:.23,roughness:.31,clearcoat:.96,
          clearcoatRoughness:.13,envMapIntensity:.54,side:T.FrontSide
        });
        paint.name='Puma livery';
        mesh.material=paint;
        coats.push(paint);
        break;
      }
      case 'dummy_material_0.001':
      case 'dummy_material_1.001':
      case 'dummy_material_3.001':
        m.color.setHex(m.name==='dummy_material_0.001'?0x232630:0x16181b);
        m.roughness=.49;
        m.metalness=.23;
        m.envMapIntensity=.55;
        break;
      case 'dummy_material_16':
      case 'dummy_material_18':
        m.color.setHex(0x182233);
        m.opacity=.55;m.depthWrite=false;m.side=T.DoubleSide;m.forceSinglePass=true;
        m.clearcoatRoughness=.085;m.roughness=.19;
        m.envMapIntensity=.46;
        mesh.name='cockpit-glazing';
        car.driverParts.push(mesh);
        if(!preview && m.name==='dummy_material_16'){
          // The sliding vent and its rails share a mesh with the windscreen.
          // Keep the vent around its fasteners when looking out of the car.
          const {index,attributes}=geometry;
          const panel=new T.BufferGeometry(),indices=[];
          for(let i=0;i<index.count;i+=3){
            const a=index.getX(i);
            if(Math.abs(attributes.position.getX(a))>.55 && attributes.position.getZ(a)>-.69)
              indices.push(a,index.getX(i+1),index.getX(i+2));
          }
          for(const [key,attr] of Object.entries(attributes))panel.setAttribute(key,attr);
          panel.setIndex(indices);
          sideWindow=new T.Mesh(panel,new T.MeshPhysicalMaterial({
            color:0x708798,transparent:true,opacity:.18,depthWrite:false,
            side:T.DoubleSide,forceSinglePass:true,roughness:.19,clearcoat:.55
          }));
          sideWindow.visible=false;
          body.add(sideWindow);
        }
        coats.push(m);
        break;
      case 'dummy_material_4.001':
        m.depthWrite=false;m.clearcoat=0;
        mesh.name='cockpit-glazing';
        mesh.renderOrder=2;
        car.driverParts.push(mesh);
        break;
      case 'dummy_material_9.001':
        m.roughness=.16;m.opacity=.21;m.depthWrite=false;
        m.envMapIntensity=.4;
        break;
      case 'dummy_material_12.001':
        lamps(car,mesh);
        break;
    }
    if(mesh.castShadow)mesh.layers.enable(6);
    body.add(mesh);
  });
  if(!coats.some(m=>m.map) || !cabin.length || car.spinners.some(w=>w.children.length!==2)){
    throw Error('Missing Puma livery, cockpit or wheel parts');
  }
  const cabinEnv={value:null};
  cockpit(car,cabin,preview,cabinEnv);
  if(sideWindow)car.interior.push(sideWindow);
  let capture;
  car.trackReflections=(renderer,scene,sun)=>capture??=reflectionProbe(renderer,scene,car.group,coats,sun,(material,lighting)=>{
    cabinEnv.value=lighting.trackEnv.value;
    trackFinish(material,lighting);
  });
  car.group.userData.vehicleArt='puma';
}
