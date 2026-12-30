import * as T from 'three';
import {loadModel} from './vehicle-finish.js';
import {POLO_ASSET} from './polo2009-assets.js';
import {fitPoloDriver} from './polo2009-driver.js';
import {fitChinaRearTrim} from './polo2009-rear-trim.js';
import {fitPoloOpticalLamps} from './polo2009-light-art.js';
import {configurePoloSilverMetallic,installPoloMetallicEnvironment} from './polo2009-paint.js';
import {cabinGrain,loadPoloLeather,loadPoloCarpet,cabinSpecularEnvironment,poloDriverFabric} from './polo2009-materials.js';
import {grainOn,batchStatic,smoothNormals} from './polo2009-mesh.js';
import {roadWheel,charadeWheelFace,fitWheelhouseLiners} from './polo2009-wheel-art.js';
import {mountSideMirrors,addSteeringBadge,fitThreeSpokeSteering,addRadioDisplay,addRadioButtonLabels,fitInstrumentCluster,fitConsoleTopTray,fitOEMCenterStack,fitOEMWipers,fitWindscreenSeal,fitProjectedCabinDetails,fitAutomaticPedals,removeLegacyParkingBrakeDuplicate,fitParkingBrakeConsole,fitIvoryHandbrake,fitAutomaticRangeIndicator,fitHighlineAutomaticShiftGrip,removeDonorStaticWheelSpokes,fitGloveboxTrim} from './polo2009-cockpit-art.js';
import {removeLegacyHeadrestPatches,restoreHighlineHeadliner,fitHighlineSeatbacks,fitHighlineDoorPanels,fitRearHatchTrim,fitHighlineCarpet} from './polo2009-upholstery.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export async function fitPolo2009(car,anisotropy,progress,preview=false){
  // Identical physical donor geometry in garage and race; 20MB reviewed derivative.
  const model=await loadModel(POLO_ASSET,anisotropy,progress,false);
  model.rotation.y=Math.PI; // original glTF +Z forward; game -Z forward.
  car.driverParts=[];car.interior=[];
  car.chassis.add(model);car.group.updateMatrixWorld(true);
  const root=model.getObjectByName('Polo2008_Highline_1p4AT');
  if(!root)throw Error('Invalid local 2009 Polo root');
  const must=name=>{const n=model.getObjectByName(name);if(!n)throw Error('Missing Polo animation node '+name);return n;};
  const steering=must('Steering_Wheel'),tach=must('Tachometer_Needle'),speed=must('Speedometer_Needle');
  const handbrake=must('Handbrake_Lever'),selector=must('Gear_Selector');
  const [texture,realLeather,realCarpet,driverFabric]=await Promise.all([cabinGrain(),loadPoloLeather(),loadPoloCarpet(),poloDriverFabric()]),brakes=new Set(),paintMaterials=new Set(),plateMeshes=[],glassMode={value:0};
  car.group.userData.poloLeatherScan=Boolean(realLeather);
  const dynamic=[steering,tach,speed,handbrake,selector,...['FL','FR','RL','RR'].map(id=>must('Wheel_'+id))];
  const isDynamic=n=>{for(let o=n;o;o=o.parent)if(dynamic.includes(o)||o.isLOD)return true;return false;};
  model.traverse(n=>{
    if(!n.isMesh)return;
    let mat=n.material;
    const name=mat.name||'';
    if(name==='Chinese fictitious registration plate cobalt'||name==='Raised plate ivory white'||/Wheel center (boss|VW black insert)/.test(n.name.replace(/_/g,' '))){plateMeshes.push(n);return;}
    if(name==='Polo China 2009 OEM silver metallic'){
      if(!paintMaterials.has(mat)){configurePoloSilverMetallic(mat);paintMaterials.add(mat);}
    }else if(name==='Actual clear slight neutral tinted windows'){
      mat.transparent=true;mat.opacity=.23;mat.depthWrite=false;mat.roughness=.11;mat.metalness=.10;mat.envMapIntensity=.55;mat.side=T.DoubleSide;
      // Neutral real glazing reflects more at grazing angles; the camera
      // inside retains high windshield transmission. All effects stay local.
      mat.onBeforeCompile=shader=>{shader.uniforms.poloGlassInterior=glassMode;shader.fragmentShader='uniform float poloGlassInterior;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`float fresnelGlass=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),5.);diffuseColor.a=mix(.28+.32*fresnelGlass,.045+.10*fresnelGlass,poloGlassInterior);outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.42);\n#include <opaque_fragment>`);};mat.customProgramCacheKey=()=> 'polo-neutral-fresnel-glass';

    }else if(name==='Clear front lamp polycarbonate'||name==='Tinted rear red lamp transparent cover'){
      mat.transparent=true;mat.depthWrite=false;mat.opacity=name.startsWith('Clear')?.15:.23;mat.side=T.DoubleSide;
    }else if(name==='Rear red prismatic material'){
      mat.emissive.setHex(0x7a0103);mat.emissiveIntensity=.18;brakes.add(mat);
    }else if(name==='Highline warm ivory leather'||name==='Highline ivory lower trim'){
      mat.color.setHex(name.includes('leather')?0xb9aa91:0xb8a58b);mat.envMapIntensity=.12;mat.emissive.setHex(0x98866e);mat.emissiveIntensity=.33;mat.roughness=.76;
      grainOn(n,texture,.0008);
    }else if(name==='Highline dark textured upper dashboard'||name==='Highline perforated black control polymer'){
      const softDashboard=name==='Highline dark textured upper dashboard';
      mat.color.setHex(softDashboard?0x434647:0x393b3c);mat.envMapIntensity=softDashboard?.34:.15;mat.emissive.setHex(0x3b3d3d);mat.emissiveIntensity=softDashboard?.13:.20;mat.roughness=softDashboard?.77:.78;
      grainOn(n,texture,.00065);
      if(softDashboard&&realLeather){mat.map=realLeather.softTrim;mat.color.setHex(0xffffff);mat.bumpMap=null;mat.roughnessMap=null;mat.normalMap=realLeather.normal;mat.normalScale.set(.58,.58);const uv=n.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.60,uv.getY(i)*.60);uv.needsUpdate=true;}
    }else if(name==='Highline original silver steering and center console'){
      if(isDynamic(n)){mat=n.material=mat.clone();mat.color.setHex(0xb6b5af);mat.metalness=.23;mat.roughness=.43;mat.envMapIntensity=.19;mat.emissive.setHex(0x77756f);mat.emissiveIntensity=.22;}
      else{mat.color.setHex(0xa7a9ab);mat.metalness=.11;mat.roughness=.64;mat.envMapIntensity=.23;mat.emissive.setHex(0x7f8183);mat.emissiveIntensity=.24;mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.78)+diffuseColor.rgb*.34;\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo2009-neutral-center-console';if(n.name.includes('rollcage')){n.geometry=n.geometry.clone();smoothNormals(n.geometry);}}
    }else if(name==='OEM charcoal textured plastic'){
      mat.color.setHex(0x292a2a);mat.emissive.setHex(0x343332);mat.emissiveIntensity=.20;mat.envMapIntensity=.13;
    }else if(name.startsWith('V430 actual compact polished neutral automatic selector')){
      mat.color.setHex(0x777c7e);mat.metalness=.94;mat.roughness=.31;mat.envMap=cabinSpecularEnvironment();mat.envMapIntensity=.37;mat.emissiveIntensity=0;mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.85);outgoingLight=outgoingLight/(vec3(1.)+outgoingLight*1.65);\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo-interior-chrome-reflection';
    }else if(name.startsWith('V301 original grain-finished dark selector')){
      mat.color.setHex(0x282724);mat.roughness=.71;mat.envMapIntensity=.16;grainOn(n,texture,.00095);
    }else if(n.name==='Automatic transmission P R N D S physical indicator'){
      mat=n.material=mat.clone();mat.color.setHex(0x333332);mat.emissiveIntensity=0;
    }else if(name==='Polished metallic chrome'){
      mat.roughness=.26;mat.envMapIntensity=.64;mat.emissive.setHex(0x3e3e3d);mat.emissiveIntensity=.07;
    }else if(name.includes('Tire rubber')){
      mat.metalness=0;mat.roughness=.91;mat.envMapIntensity=.23;
    }else mat.envMapIntensity=.47;
    // Cast the main shell and wheels, not hundreds of tiny cabin controls.
    n.castShadow=!mat.transparent&&(name==='Polo China 2009 OEM silver metallic'||name.includes('Tire rubber'));n.receiveShadow=true;
    if(/Rear red prismatic|Clear front lamp|Tinted rear red|Amber turn light|Reverse lamp|fog lamp clear|fog reflector/.test(name)){n.userData.poloExteriorOnly=true;car.driverParts.push(n);}
  });
  for(const n of plateMeshes)n.removeFromParent();
  car.group.userData.poloOpticalLamps=fitPoloOpticalLamps(car,model);
  car.group.userData.poloChinaRearTrim=fitChinaRearTrim(root);
  for(const id of ['FL','FR','RL','RR']){
    const n=must('Wheel_'+id);
    const spinner=car.spinners.find(w=>w.userData.front===(id[0]==='F')&&(w.parent.position.x<0)===(id[1]==='L'));
    if(!spinner)throw Error('Missing Polo wheel '+id);
    spinner.attach(n);
    // The rig pivot is exactly at the axle center. The game owns spin and steer.
    n.position.set(0,0,0);
    // Replace only the inaccurate alloy face, retaining the approved tire envelope.
    const originalRim=[];n.traverse(m=>{if(m.isMesh&&['Machined wheel alloy','Chrome'].includes(m.material.name))originalRim.push(m);});
    for(const m of originalRim)m.removeFromParent();
    if(!preview){
      const lod=new T.LOD();lod.name='Polo player wheel detail '+id;spinner.add(lod);lod.addLevel(n,0);
      const simplified=roadWheel(id[1]==='L'?-1:1);lod.addLevel(simplified,4.6);car.driverParts.push(lod);
    }else car.driverParts.push(n);
    const sign=id[1]==='L'?-1:1,hub=charadeWheelFace(sign);
    if(preview){spinner.add(hub);car.driverParts.push(hub);}else{const rimLod=new T.LOD();rimLod.name='Polo connected five-spoke alloy LOD '+id;spinner.add(rimLod);rimLod.addLevel(hub,0);rimLod.addLevel(charadeWheelFace(sign,false),4.6);car.driverParts.push(rimLod);}
  }
  fitGloveboxTrim(model);
  removeLegacyHeadrestPatches(model);
  restoreHighlineHeadliner(model,texture);
  fitHighlineSeatbacks(root,model,texture,car,preview,realLeather);
  mountSideMirrors(car,model);
  removeDonorStaticWheelSpokes(model);
  fitThreeSpokeSteering(steering,texture,realLeather);
  car.group.userData.poloAutomaticPedals=fitAutomaticPedals(model);
  car.group.userData.poloLegacyBrakeRemoved=removeLegacyParkingBrakeDuplicate(model);
  fitParkingBrakeConsole(root,texture);
  car.group.userData.poloAuthenticAutomaticGrip=fitHighlineAutomaticShiftGrip(selector,realLeather,texture);
  fitIvoryHandbrake(handbrake,texture,realLeather);
  addSteeringBadge(steering);
  addRadioDisplay(model);
  addRadioButtonLabels(model);
  fitConsoleTopTray(root);
  fitOEMCenterStack(root,model,texture);
  fitOEMWipers(root);
  fitWindscreenSeal(root);
  car.group.userData.poloCabinDetails=fitProjectedCabinDetails(root,model);
  fitHighlineDoorPanels(root,model,car,texture,realLeather);
  car.group.userData.poloCarpetFaces=fitHighlineCarpet(model,realCarpet);
  fitRearHatchTrim(root,model,car,texture);
  fitWheelhouseLiners(car);
  const cluster=fitInstrumentCluster(root,model,car),rangeDisplay=fitAutomaticRangeIndicator(root,model,car);
  car.interior.push(tach,speed);
  batchStatic(car,model,isDynamic);
  const baseSteer=steering.quaternion.clone(),baseTach=tach.quaternion.clone(),baseSpeed=speed.quaternion.clone(),
    baseLever=handbrake.quaternion.clone(),baseSelector=selector.quaternion.clone();
  const driver=preview?null:fitPoloDriver(car,model,root,steering,handbrake,baseLever,driverFabric);
  const z=new T.Vector3(0,0,1),x=new T.Vector3(1,0,0),q=new T.Quaternion();
  let pull=0,shift=0,lastGear=0,lastMps=0,travel=0;
  car.setCabinGlass=inside=>{glassMode.value=inside?1:0;};
  car.setBrakeLights=on=>{for(const m of brakes)m.emissiveIntensity=on?1.2:.18;};
  car.turnWheel=(angle,shiftPulse=0,held=false,dt=1/60,drivetrain={})=>{
    steering.quaternion.copy(baseSteer).multiply(q.setFromAxisAngle(z,-angle));
    const a=1-Math.exp(-Math.max(0,dt)*12);
    travel+=Math.abs(lastMps)*Math.max(0,dt)*.001;
    pull+=(Number(held)-pull)*a;
    if(driver)driver.update(held,dt,angle);else handbrake.quaternion.copy(baseLever).multiply(q.setFromAxisAngle(x,-.27*pull));
    // The automatic selector remains in Drive through forward shifts. It moves
    // between the physical P/R/N/D detents when the driver actually changes range.
    if(Number.isFinite(drivetrain.gear))lastGear=drivetrain.gear;
    const target=lastGear<0?-.18:lastGear===0?-.05:.08;
    shift+=(target-shift)*a;
    selector.quaternion.copy(baseSelector).multiply(q.setFromAxisAngle(x,shift));
  };
  car.paintInstruments=(mps,rev,gear,_map,_idx,_note,rpm)=>{
    const rr=Number.isFinite(rpm)?rpm:750+5500*rev;
    // Source dials use real analog geometry. Needle center/pivot preserved.
    tach.quaternion.copy(baseTach).multiply(q.setFromAxisAngle(z,clamp(rr/7000,0,1)*4.712));
    speed.quaternion.copy(baseSpeed).multiply(q.setFromAxisAngle(z,clamp(Math.abs(mps)*3.6/220,0,1)*4.712));
    lastMps=mps;cluster(gear,travel);rangeDisplay(gear);
  };
  car.resetHands=()=>{pull=shift=lastGear=0;travel=lastMps=0;driver?.update(false,0);car.turnWheel(0);car.paintInstruments(0,0,0);};
  // True physical transmission over both tiny fog lenses forces Three.js
  // to render the entire opaque scene into a second transmission buffer.
  // Retain the actual optical material for the close view and garage;
  // at chase distance (where these lenses cover only a few pixels) use the
  // same physical lens geometry with a conventional clear dielectric alpha.
  const lensModes=[],glassVariants=new Map();
  car.group.traverse(node=>{
    if(!node.isMesh||!(node.material?.transmission>.01))return;
    const detailed=node.material;
    let distant=glassVariants.get(detailed);
    if(!distant){
      distant=detailed.clone();distant.name=detailed.name+' chase clear dielectric';distant.transmission=0;distant.transparent=true;distant.opacity=.16;distant.depthWrite=false;distant.roughness=.11;distant.metalness=.05;if(detailed.name.includes('red optical rear')){distant.color.setHex(0xca1d2b);distant.opacity=.20;}else if(detailed.name.includes('OEM clear main headlamp'))distant.opacity=.09;glassVariants.set(detailed,distant);
    }
    lensModes.push({node,detailed,distant});
  });
  const driverView=car.setDriverView;let distantLenses=false;
  const lensStats={lenses:lensModes.length,distant:false};car.group.userData.poloLensLOD=lensStats;
  car.setDriverView=mode=>{driverView?.(mode);const low=mode==='chase';if(low===distantLenses)return;distantLenses=low;lensStats.distant=low;for(const lens of lensModes)lens.node.material=low?lens.distant:lens.detailed;};
  car.resetHands();installPoloMetallicEnvironment(car,paintMaterials);car.group.userData.vehicleArt=car.kind;
}
