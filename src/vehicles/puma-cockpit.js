import * as T from 'three';
import {cockpitMaterials} from './puma-materials.js';
import {part} from './cockpit-parts.js';
import {rallyGlove} from './puma-gloves.js';
import {fitTrim} from './puma-trim.js';

// The wheel, column and both levers are baked into the same interior
// meshes. Separate the controls in their rest pose, keeping the original
// lever meshes. A lined wheel replaces the baked one on the same pivot.
function separateControls(car,cabin,wheel,brake,shifter){
  const local=new T.Vector3(),point=new T.Vector3();
  const inverse=wheel.matrix.clone().invert();
  const controls=[brake,shifter];
  for(const mesh of cabin){
    const {index,attributes}=mesh.geometry;
    const tags=new Uint8Array(attributes.position.count);
    const shaft=mesh.material.name==='dummy_material_0';
    for(let i=0;i<tags.length;i++){
      point.fromBufferAttribute(attributes.position,i).multiplyScalar(1000);
      // Tuck the foam on the top crossbar against the headliner. Leave
      // the roof skin, instrument binnacle and side pillars in place.
      if(point.y>1110 && point.z<-240 && point.z>-495 && Math.abs(point.x)<540){
        const lift=83*(1-T.MathUtils.smoothstep(point.y,1180,1270));
        attributes.position.setY(i,(point.y+lift)*.001);
      }
      local.copy(point).applyMatrix4(inverse);
      // The timing sensor and its lead are part of the window trim.
      // Keep them behind the exterior banner when driving.
      if(point.x>-55 && point.x<550 && point.y>1125 && point.y<1175
        && point.z>-670 && point.z<-580)tags[i]=4;
      else if(Math.abs(local.z)<36 && local.x**2+local.y**2<180**2)tags[i]=3;
      else if(shaft && point.y>465 && point.y<815 && point.z>-540 && point.z<-350){
        if(point.x>20 && point.x<67)tags[i]=1;
        if(point.x>-90 && point.x<-27)tags[i]=2;
      }
    }
    const groups=[[],[],[],[],[]];
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
      groups[tags[a]||tags[b]||tags[c]].push(a,b,c);
    }
    mesh.geometry.setIndex(groups[0]);
    if(groups[4].length){
      const sensor=new T.BufferGeometry();
      for(const [key,attr] of Object.entries(attributes))sensor.setAttribute(key,attr);
      sensor.setIndex(groups[4]);
      car.driverParts.push(part(mesh.parent,sensor,mesh.material));
    }
    for(const [i,parent] of controls.entries()){
      const indices=groups[i+1];
      if(!indices.length)continue;
      const geo=new T.BufferGeometry();
      for(const [key,attr] of Object.entries(attributes))geo.setAttribute(key,attr);
      geo.setIndex(indices);
      const piece=part(parent,geo,mesh.material);
      piece.matrixAutoUpdate=false;
      piece.matrix.copy(parent.matrix).invert().scale(new T.Vector3(1000,1000,1000));
    }
  }
}

function driver(root,wheel,brake,shifter,materials,car){
  const arms=[-1,1].map(side=>({
    ...rallyGlove(root,side,materials),side,elbow:new T.Vector3(-319+side*243,550,-60)
  }));
  const up=new T.Vector3(0,1,0),delta=new T.Vector3(),target=new T.Vector3();
  const smooth=T.MathUtils.smoothstep;
  let pull=0;
  const stats={kind:"yoke",wheelAngle:0,hands:[]},rimTarget=new T.Vector3();car.group.userData.steeringGrip=stats;
  return (angle,shift=0,handbrake=false,dt=0)=>{
    // Complete the pull even on a quick tap. A held Space keeps the
    // lever back. It springs forward before the hand rejoins the rim.
    if(!dt)pull=0;
    else if(handbrake || (pull>0 && pull<.28)){
      // If tapped again during release, reverse from the current grip.
      if(pull>.39)pull=.14*(.55-pull)/.16;
      else if(pull>.29)pull=.14+.12*(.39-pull)/.10;
      pull=Math.min(.28,pull+dt);
    }
    else if(pull>=.28){pull+=dt;if(pull>=.55)pull=0;}
    const reach=smooth(pull,0,.14)*(1-smooth(pull,.39,.55));
    const tension=smooth(pull,.14,.26)*(1-smooth(pull,.29,.39));
    brake.rotation.x=.205*tension;
    shifter.rotation.x=pull?0:shift*.091;
    wheel.rotation.z=angle*.78;stats.wheelAngle=wheel.rotation.z;
    for(const control of [wheel,brake,shifter])control.updateMatrix();
    for(const {grip,side,sleeve,wrist,fingers,elbow} of arms){
      rimTarget.set(side*157,0,0).applyMatrix4(wheel.matrix);grip.position.copy(rimTarget);
      grip.quaternion.copy(wheel.quaternion);
      // Flex the wrists as the forearms cross the column.
      grip.rotateZ(-wheel.rotation.z*.26);
      let release=0;
      if(side>0){
        const lever=pull?brake:shifter;
        const weight=pull?reach:smooth(Math.abs(shift),0,.73);release=weight;
        if(pull)target.set(0,407,36);
        else target.set(0,307,0);
        target.applyMatrix4(lever.matrix);
        // Lift clear of the rim, open the fingers, then close on the grip.
        const lift=4*weight*(1-weight);
        grip.position.lerp(target,weight);
        grip.position.y+=56*lift;
        grip.position.z+=48*lift;
        grip.quaternion.slerp(lever.quaternion,weight);
        for(const finger of fingers)finger.rotation.y=.62*lift;
      }
      stats.hands[side<0?0:1]={side,angle:wheel.rotation.z,release,rimError:grip.position.distanceTo(rimTarget)/1000};
      grip.updateMatrix();
      sleeve.position.copy(wrist).applyMatrix4(grip.matrix);
      delta.subVectors(elbow,sleeve.position);
      sleeve.position.addScaledVector(delta,.5);
      sleeve.scale.y=delta.length();
      sleeve.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  };
}

export function cockpit(car,cabin,preview,cabinEnv){
  const mirrors=[];
  for(const mesh of cabin){
    const m=mesh.material;
    if(m.map)continue;
    if(m.name==='dummy_material_0')m.color.setHex(0x494f5d);
    if(m.name==='dummy_material_3')m.color.setHex(0x979ca2);
    if(m.name==='dummy_material_2')m.color.setHex(0x20232b);
    if(m.name==='dummy_material_1')m.color.setHex(0x1a1d24);
    m.envMapIntensity=.52;
    if(m.name==='dummy_material_10'){
      // Point the two cutouts at opposite edges of the live rear view.
      const {position}=mesh.geometry.attributes;
      const uv=new T.BufferAttribute(new Float32Array(position.count*2),2);
      for(let i=0;i<uv.count;i++){
        const x=position.getX(i);
        const u=(Math.abs(x)-.928)/.053;
        uv.setXY(i,x<0?.66+u*.085:.34-u*.085,(position.getY(i)-.849)/.166);
      }
      mesh.geometry.setAttribute('uv',uv);
      const mirror=new T.MeshBasicMaterial({color:0xb3c9da,side:T.DoubleSide});
      mirrors.push({mesh,glass:m,mirror});
    }
  }
  if(preview)return;
  if(mirrors.length)car.sideMirrors=texture=>{
    for(const {mesh,glass,mirror} of mirrors){
      if(mirror.map===texture)continue;
      mirror.map=texture;
      mesh.material=texture?mirror:glass;
    }
  };
  const materials=cockpitMaterials(car.chassis,cabinEnv);
  const colors={dummy_material_0:0x373435,dummy_material_1:0x202022,dummy_material_2:0x646163,dummy_material_3:0x393639};
  for(const mesh of cabin){
    const m=mesh.material;
    if(!colors[m.name])continue;
    materials.finish(m);
    m.color.setHex(colors[m.name]);m.roughness=.46;m.metalness=.26;
    const {position,uv}=mesh.geometry.attributes;
    const carbon=m.name==='dummy_material_2';
    const cloth=carbon?materials.carbon:materials.trim;
    for(let i=0;i<position.count;i++){
      uv.setXY(i,(position.getX(i)+position.getZ(i)*(carbon?0:.53))*11,
        (position.getY(i)-position.getZ(i)*.73)*10);
    }
    m.map=cloth.map;m.normalMap=cloth.normalMap;m.normalScale.setScalar(carbon?.49:.15);
  }
  const root=new T.Group();
  root.scale.setScalar(.001);
  car.chassis.add(root);
  function control(name,x,y,z,tilt=0){
    const pivot=new T.Group();
    pivot.name=name;
    pivot.position.set(x,y,z);
    pivot.rotation.x=tilt;
    pivot.updateMatrix();
    root.add(pivot);
    return pivot;
  }
  const wheel=control('Puma steering wheel',car.v.seatX*1000,car.v.wheelC[0]*1000,car.v.wheelC[1]*1000,-.341);
  const brake=control('Puma handbrake',41,433,-496);
  const shifter=control('Puma shifter',-59,433,-402);
  separateControls(car,cabin,wheel,brake,shifter);
  brake.position.y-=39;
  const hands=new T.Group();
  root.add(hands);
  car.interior=[hands];
  hands.visible=false;
  car.paintInstruments=fitTrim(root,wheel,brake,materials);
  car.turnWheel=driver(hands,wheel,brake,shifter,materials,car);
  car.resetPose=()=>{car.turnWheel(0);car.paintInstruments(0,0,0);};
  car.resetPose();
}
