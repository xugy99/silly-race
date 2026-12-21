import * as T from 'three';
import {canvas,glove,part,surface} from './cockpit-parts.js';
import {rpmFor,shiftLights} from './instruments.js';

// The wheel, column and both levers are baked into the same interior
// meshes. Separate the controls in their rest pose, keeping the original
// normals, UVs and button labels. The column stays attached to the dash.
function separateControls(cabin,wheel,brake,shifter){
  const local=new T.Vector3(),point=new T.Vector3();
  const inverse=wheel.matrix.clone().invert();
  const controls=[wheel,brake,shifter];
  for(const mesh of cabin){
    const {index,attributes}=mesh.geometry;
    const tags=new Uint8Array(attributes.position.count);
    const shaft=mesh.material.name==='dummy_material_0';
    for(let i=0;i<tags.length;i++){
      point.fromBufferAttribute(attributes.position,i).multiplyScalar(1000);
      // Tuck the foam on the top crossbar against the headliner. Leave
      // the roof skin, instrument binnacle and side pillars in place.
      if(shaft && point.y>1110 && point.z<-350 && point.z>-495 && Math.abs(point.x)<540){
        const lift=43*(1-T.MathUtils.smoothstep(point.y,1175,1270));
        attributes.position.setY(i,(point.y+lift)*.001);
      }
      local.copy(point).applyMatrix4(inverse);
      if(Math.abs(local.z)<26 && local.x**2+local.y**2<180**2)tags[i]=1;
      else if(shaft && point.y>465 && point.y<815 && point.z>-540 && point.z<-350){
        if(point.x>20 && point.x<67)tags[i]=2;
        if(point.x>-90 && point.x<-27)tags[i]=3;
      }
    }
    const groups=[[],[],[],[]];
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
      groups[tags[a]||tags[b]||tags[c]].push(a,b,c);
    }
    mesh.geometry.setIndex(groups[0]);
    for(const [i,parent] of controls.entries()){
      const indices=groups[i+1];
      if(!indices.length)continue;
      const geo=new T.BufferGeometry();
      for(const [key,attr] of Object.entries(attributes))geo.setAttribute(key,attr);
      geo.setIndex(indices);
      const piece=part(parent,geo,mesh.material);
      piece.matrixAutoUpdate=false;
      piece.matrix.copy(parent.matrix).invert().scale(new T.Vector3(1000,1000,1000));
      if(!i)piece.matrix.premultiply(new T.Matrix4().makeRotationZ(Math.PI/2));
    }
  }
}

function dash(root){
  const {ctx,map}=canvas(640,272);
  const frame=part(root,new T.BoxGeometry(160,75,23),surface(0x121620),-319,895,-491);
  frame.rotation.x=-.34;
  const display=part(frame,new T.PlaneGeometry(149,63),new T.MeshBasicMaterial({map}),0,0,12);
  display.name='Puma instruments';
  function label(s,x,y,size,color='#effaff'){
    ctx.font='bold '+size+'px Arial';
    ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  let last;
  return (speed,rev,gear,mapPts,idx,note,actualRpm)=>{
    const km=Math.round(Math.abs(speed)*3.6);
    const rpm=actualRpm===undefined?rpmFor('puma',rev):Math.round(actualRpm),light=shiftLights(rev);
    const state=[km,rpm,light,gear].join();
    if(state===last)return;
    last=state;
    ctx.fillStyle='#06101c';ctx.fillRect(0,0,640,272);
    for(let i=0;i<15;i++){
      ctx.fillStyle=light>i?i<6?'#32fa85':i<11?'#ffad19':'#ff3043':'#243141';
      ctx.fillRect(10+i*42,10,35,21);
    }
    ctx.fillStyle=rev>.94?'#bc1222':'#124494';
    ctx.fillRect(221,45,198,219);
    label(gear<0?'R':gear||'N',320,159,203);
    label('KM/H',109,94,38,'#69caff');
    label(km,110,188,98);
    label('RPM',530,94,38,'#69caff');
    label(rpm,530,185,72);
    map.needsUpdate=true;
  };
}

function driver(root,wheel,brake,shifter){
  const {ctx,map}=canvas(64,64);
  ctx.fillStyle='#3378ba';ctx.fillRect(0,0,64,64);
  ctx.fillStyle='#13335b';
  for(let x=0;x<64;x+=4)for(let y=0;y<64;y+=4)ctx.fillRect(x+(y%8)/2,y,2,2);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(6,4);
  const fabric=surface(0xffffff,.83,0,map),trim=surface(0x151924,.77,0);
  fabric.emissive.setHex(0x082349);
  const thread=surface(0xf6f7ff,.66,0);
  thread.emissive.setHex(0x555562);
  const arms=[-1,1].map(side=>{
    const rig=glove(root,side,fabric,trim,thread);
    const sleeve=part(root,new T.CylinderGeometry(60,36,1,24),trim);
    return {...rig,sleeve,side,elbow:new T.Vector3(-319+side*243,550,-60)};
  });
  const up=new T.Vector3(0,1,0),delta=new T.Vector3(),target=new T.Vector3();
  const smooth=T.MathUtils.smoothstep;
  let pull=0;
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
    wheel.rotation.z=angle*.78;
    for(const control of [wheel,brake,shifter])control.updateMatrix();
    for(const {grip,side,sleeve,wrist,fingers,elbow} of arms){
      grip.position.set(side*157,0,0).applyMatrix4(wheel.matrix);
      grip.quaternion.copy(wheel.quaternion);
      if(side>0){
        const lever=pull?brake:shifter;
        const weight=pull?reach:smooth(Math.abs(shift),0,.73);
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
      grip.updateMatrix();
      sleeve.position.copy(wrist).applyMatrix4(grip.matrix);
      delta.subVectors(elbow,sleeve.position);
      sleeve.position.addScaledVector(delta,.5);
      sleeve.scale.y=delta.length();
      sleeve.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  };
}

export function cockpit(car,cabin,preview){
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
      car.sideMirrors=texture=>{
        mirror.map=texture;
        mesh.material=texture?mirror:m;
      };
    }
  }
  if(preview)return;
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
  separateControls(cabin,wheel,brake,shifter);
  const red=surface(0xe72d26,.54,.22),alloy=surface(0xb6c0cc,.26,.73);
  red.emissive.setHex(0x630703);
  const handle=part(brake,new T.CylinderGeometry(17.5,17,152,24),red,0,389,36);
  handle.rotation.x=-.086;
  for(const y of [-75,-68,68,75])part(handle,new T.CylinderGeometry(18.5,18.5,4,24),alloy,0,y,0);
  const mark=part(wheel,new T.TorusGeometry(157,19,16,8,.106),red);
  mark.rotation.z=Math.PI/2-.053;
  // Match the button and dial centres on the imported wheel.
  const cap=new T.CylinderGeometry(6,6,3,24).rotateX(Math.PI/2);
  const switchColors=[0xeb2821,0xffac19,0x129bfc,0x5fcd39];
  for(let i=0;i<4;i++){
    const color=switchColors[i],plastic=surface(color,.33,.07);
    plastic.emissive.setHex(color).multiplyScalar(.18);
    part(wheel,cap,plastic,(i%2?1:-1)*(i<2?74:60),i<2?52:29,23);
  }
  const tick=new T.BoxGeometry(2,8,2);
  for(const x of [-51,0,51])part(wheel,tick,alloy,x,x?-20:-24,34);
  const hands=new T.Group();
  root.add(hands);
  car.interior=[hands];
  hands.visible=false;
  car.paintInstruments=dash(root);
  car.turnWheel=driver(hands,wheel,brake,shifter);
  car.resetPose=()=>{car.turnWheel(0);car.paintInstruments(0,0,0);};
  car.resetPose();
}
