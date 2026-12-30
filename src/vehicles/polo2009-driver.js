import * as T from 'three';
import {glove,part,surface} from './cockpit-parts.js';
import {createRoadSteeringGrip} from './steering-grip.mjs';
import {canvasTexture} from '../shared/textures.js';

// The owner wanted a real racing driver, not a floating wheel. Reuse the
// detailed common rally glove mesh, but follow the Polo's actual metre pivots.
// Driver rig uses game chassis axes (model source is forward +Z, game -Z).
export function fitPoloDriver(car,model,root,wheel,lever,baseLever,fabric){
  const rig=new T.Group();rig.name='Polo physically seated racing driver';rig.scale.setScalar(.001);car.chassis.add(rig);
  const gloveAlbedo=canvasTexture(512,512,c=>{c.drawImage(fabric.image,0,0,512,512);const im=c.getImageData(0,0,512,512);let mean=0;for(let i=0;i<im.data.length;i+=4)mean+=.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2];mean/=im.data.length/4;for(let i=0;i<im.data.length;i+=4){const l=.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2],v=Math.max(95,Math.min(192,142+(l-mean)*1.13));im.data[i]=im.data[i+1]=im.data[i+2]=v;}c.putImageData(im,0,0);});
  const cloth=surface(0xb3b5b8,.82,0,gloveAlbedo),trim=surface(0x45494d,.78,0,gloveAlbedo),back=surface(0xc1c3c4,.77,0,gloveAlbedo),thumb=surface(0xdc463d,.72,0,gloveAlbedo);
  const suit=surface(0x929598,.84,0,fabric),cuff=surface(0xd64336,.82,0,gloveAlbedo);
  const skinGrain=canvasTexture(256,256,c=>{const im=c.createImageData(256,256);let seed=42;for(let i=0;i<im.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=125+(seed%28);im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}c.putImageData(im,0,0);},2,3);
  // A close driver's forearm should not look like a uniform plastic tube.
  // Build a restrained deterministic skin albedo with faint pores and
  // fine, directionally aligned hairs. No reference photograph is copied.
  const skinAlbedo=canvasTexture(512,512,c=>{
    let seed=8123;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const im=c.createImageData(512,512);
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4,m=1.7*Math.sin(x*.036+y*.017)*Math.cos(y*.039)+(rand()-.5)*6;
      im.data[i]=189+m;im.data[i+1]=145+m*.88;im.data[i+2]=122+m*.76;im.data[i+3]=255;}
    c.putImageData(im,0,0);
    for(let i=0;i<730;i++){const x=rand()*512,y=rand()*512,len=2+rand()*5;c.strokeStyle='rgba(75,48,37,'+(.07+rand()*.13)+')';c.lineWidth=.45+rand()*.25;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+(rand()-.5)*2,y+len*.6,x+(rand()-.5)*3,y+len);c.stroke();}
  });
  const skinMaterial=new T.MeshPhysicalMaterial({color:0xffffff,map:skinAlbedo,roughness:.76,metalness:0,clearcoat:.02,clearcoatRoughness:.76,envMapIntensity:.16,emissive:0x745346,emissiveIntensity:.10,bumpMap:skinGrain,bumpScale:.00020,vertexColors:true});
  const gloveNeutral=m=>{m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.63);\n#include <opaque_fragment>');};m.customProgramCacheKey=()=> 'polo-gray-red-glove-neutral-light';};for(const m of [cloth,back,trim])gloveNeutral(m);
  // Tapered elliptical human forearm with wrist bones, extensor belly and
  // elbow transition. The real grip geometry/hand pivots remain unchanged.
  function forearmGeometry(low=false){const pos=[],uv=[],colors=[],indices=[],rows=low?6:24,cols=low?12:36;
    for(let i=0;i<=rows;i++){const t=i/rows,bell=Math.sin(Math.PI*t),rx=32+15*t+8*bell,rz=25+13*t+7*bell;
      for(let j=0;j<=cols;j++){const u=j/cols,a=u*2*Math.PI,bone=(1-t)*1.3*Math.cos(a*2),skin=1+.025*Math.cos(a)*Math.sin(t*Math.PI),x=3*bell+(rx+bone)*Math.cos(a),z=-3*bell+(rz+bone*.5)*Math.sin(a);pos.push(x,t-.5,z);uv.push(u,t);colors.push(skin,skin*(.98+.015*Math.sin(a)),skin*(.97+.015*Math.sin(a)));const k=i*(cols+1)+j;if(i&&j)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
    }const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  for(const m of [cloth,trim,back,thumb,cuff,suit]){m.envMapIntensity=.22;m.emissive.setHex(m===thumb||m===cuff?0x7e2b25:0x595b60);m.emissiveIntensity=m===suit?.12:.18;m.bumpMap=fabric;m.bumpScale=.00033;}
  const sphere=new T.SphereGeometry(1,24,16);
  function padded(parent,name,x,y,z,sx,sy,sz,material=suit){const m=part(parent,sphere,material,x,y,z);m.name=name;m.scale.set(sx,sy,sz);return m;}
  const lowerBody=[],seatX=-354;const torso=padded(rig,'Polo driver seated racing suit torso',seatX,790,85,164,230,73);torso.rotation.x=-.15;
  lowerBody.push(padded(rig,'Polo driver seated pelvis',seatX,505,58,157,105,91));
  padded(rig,'Polo driver suit collar',seatX,1007,76,56,30,54,trim);padded(rig,'Polo driver balaclava neck',seatX,1053,81,43,49,42,trim);
  const seatUp=new T.Vector3(0,1,0);function legSection(name,a,b,r0,r1,material=suit){const delta=b.clone().sub(a),partMesh=part(rig,new T.CylinderGeometry(r1,r0,1,28,16),material);partMesh.name=name;partMesh.position.lerpVectors(a,b,.5);partMesh.scale.y=delta.length()+18;partMesh.quaternion.setFromUnitVectors(seatUp,delta.normalize());return partMesh;}
  for(const s of [-1,1]){const x=seatX+s*84,hip=new T.Vector3(x,530,115),knee=new T.Vector3(x+s*19,559,-211),ankle=new T.Vector3(x+s*13,291,-585);lowerBody.push(legSection('Polo seated driver continuous suit thigh',hip,knee,85,76));lowerBody.push(padded(rig,'Polo padded driver knee',knee.x,knee.y,knee.z,76,73,72));lowerBody.push(legSection('Polo seated driver continuous lower leg',knee,ankle,72,40));const shoe=padded(rig,'Polo driver racing boot',ankle.x,283,-635,48,36,89,trim);shoe.rotation.x=.13;lowerBody.push(shoe);}

  // Clone the game's helmet style; outside view sees the human seated behind
  // the wheel. In cockpit the eye is inside the helmet, so hide that only.
  const helmet=car.helmet.clone(true);helmet.name='Polo racing driver external helmet';helmet.position.set(-.354,1.197,.085);helmet.scale.setScalar(.69);helmet.visible=true;
  helmet.material=helmet.material.clone();helmet.material.color.setHex(0xd1d1cb);helmet.traverse(n=>{if(!n.isMesh)return;n.castShadow=false;if(n!==helmet&&n.geometry.type==='SphereGeometry'){n.material=n.material.clone();n.material.color.setHex(0x111820);n.material.envMapIntensity=.20;n.material.roughness=.25;}});car.chassis.add(helmet);car.driverParts.push(helmet);
  const arms=[-1,1].map(side=>{
    const a=glove(rig,side,{cloth,trim},back,thumb);a.grip.name=side<0?'Polo driver left steering glove':'Polo driver right steering glove';
    // Gray genuine-looking woven dorsal panel with red side reinforcement.
    const geo=a.skin.geometry,uv=geo.attributes.uv,colors=geo.attributes.color,pos=geo.attributes.position;
    // The existing rally glove has deliberately exaggerated accordion folds.
    // A fitted road-driver glove is tighter: preserve the original actual
    // hand, finger joints, cuff and pivot, but fit each dorsal-ring cross
    // section to an ellipse and retain only 30% of the wrinkle displacement.
    const columns=57,rows=pos.count/columns;
    if(Number.isInteger(rows))for(let row=0;row<rows;row++){
      const base=row*columns,count=columns-1;let cx=0,cz=0;
      for(let j=0;j<count;j++){cx+=pos.getX(base+j)/count;cz+=pos.getZ(base+j)/count;}
      let numeratorX=0,numeratorZ=0,denominatorX=0,denominatorZ=0;
      for(let j=0;j<count;j++){const i=base+j,angle=(uv.getX(i)-.5)*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle);numeratorX+=(pos.getX(i)-cx)*s;numeratorZ+=(pos.getZ(i)-cz)*c;denominatorX+=s*s;denominatorZ+=c*c;}
      const cuffFit=.87+.13*T.MathUtils.smoothstep(row/Math.max(1,rows-1),0,.28),rx=numeratorX/denominatorX*cuffFit,rz=numeratorZ/denominatorZ*cuffFit;
      for(let j=0;j<columns;j++){const i=base+j,angle=(uv.getX(i)-.5)*Math.PI*2;pos.setX(i,T.MathUtils.lerp(cx+rx*Math.sin(angle),pos.getX(i),.30));pos.setZ(i,T.MathUtils.lerp(cz+rz*Math.cos(angle),pos.getZ(i),.30));}
    }
    pos.needsUpdate=true;geo.computeVertexNormals();
    // Real gray palm/thumb fabric with muted red lateral reinforcement.
    // Keep the articulated grip shape: color the actual curved thumb mesh
    // vertex islands instead of painting the whole thumb bright red.
    const thumbPad=a.thumbParts[0],thumbUv=thumbPad.geometry.attributes.uv,thumbColor=thumbPad.geometry.attributes.color;
    if(thumbColor&&thumbUv){const natural=thumbPad.material.clone();natural.color.setHex(0xe3e4e4);natural.emissive.setHex(0x6a4f4b);natural.emissiveIntensity=.16;natural.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.18);\n#include <opaque_fragment>');};natural.customProgramCacheKey=()=> 'polo-gray-red-thumb-natural';thumbPad.material=natural;
      for(let i=0;i<thumbColor.count;i++){const a=thumbUv.getY(i)*Math.PI*2,side=.03+.97*T.MathUtils.smoothstep(-Math.cos(a),.25,.65),g=.66+.34*thumbColor.getX(i);thumbColor.setXYZ(i,g,g*(1-.68*side),g*(1-.76*side));}thumbColor.needsUpdate=true;
    }
    // The underlying cuff binding comes from the common rally glove.
    // A road-driver glove fits a closer wrist, with the original fingers
    // and wheel/handbrake kinematics still located at the same pivots.
    for(const n of a.grip.children[0].children){if(n.isMesh&&n.geometry.type==='CylinderGeometry'){n.scale.x*=.88;n.scale.z*=.88;}}

    for(let i=0;i<colors.count;i++){const angle=(uv.getX(i)-.5)*Math.PI*2,u=Math.abs(uv.getX(i)-.5),w=T.MathUtils.smoothstep(u,.18,.28)*(1-T.MathUtils.smoothstep(u,.38,.47)),v=T.MathUtils.lerp(.86+.10*Math.cos(angle),colors.getX(i),.32);colors.setXYZ(i,v,v*(1-.75*w),v*(1-.76*w));}colors.needsUpdate=true;
    // Reference driver wears short sleeves: the actual shaped forearms
    // must connect continuously from the glove cuffs to the dark upper arm.
    a.sleeve.geometry.dispose();a.sleeve.geometry=forearmGeometry();a.sleeve.material=skinMaterial;
    const upper=part(rig,new T.CylinderGeometry(60,48,1,24,14),suit);upper.name='Polo driver racing suit upper arm';
    const wristBand=part(rig,new T.CylinderGeometry(35,33,1,24),cuff);wristBand.name='Polo driver glove wrist cuff';
    const detailed=a.grip.children[0],proxy=padded(a.grip,'Polo distant racing glove silhouette',0,0,23,37,56,28,back);proxy.visible=false;
    const lowSleeve=part(rig,forearmGeometry(true),skinMaterial);lowSleeve.visible=false;lowSleeve.name='Polo distant racing suit forearm';
    return {...a,side,upper,wristBand,detailed,proxy,lowSleeve,shoulder:new T.Vector3(seatX+side*159,935,61),elbow:new T.Vector3(seatX+side*202,666,-35),gripTarget:new T.Vector3()};
  });
  model.updateMatrix();root.updateMatrix();const srcMatrix=new T.Matrix4().multiplyMatrices(model.matrix,root.matrix),srcQ=new T.Quaternion().multiplyQuaternions(model.quaternion,root.quaternion);
  const flip=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI),up=new T.Vector3(0,1,0),xAxis=new T.Vector3(1,0,0);
  const brakeCenter=new T.Vector3(0,.035,.184),target=new T.Vector3(),brakeAxis=new T.Vector3(),dorsal=new T.Vector3(),sideAxis=new T.Vector3(),basis=new T.Matrix4(),brakeQ=new T.Quaternion(),rimQ=new T.Quaternion(),delta=new T.Vector3(),wrist=new T.Vector3(),elbow=new T.Vector3(),q=new T.Quaternion();
  let reach=0,pull=0,tap=0,wasHeld=false;
  const stats={reach:0,pull:0,brakeGripErrorM:0,leftWheelGripErrorM:0,rightWheelGripErrorM:0};car.group.userData.poloDriverPose=stats;
  const smooth=t=>T.MathUtils.smoothstep(t,0,1);
  function segment(mesh,a,b){delta.subVectors(b,a);mesh.position.lerpVectors(a,b,.5);mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(up,delta.normalize());}
  const steeringGrip=createRoadSteeringGrip();
  const poseStats={kind:"road",wheelAngle:0,hands:[]};car.group.userData.steeringGrip=poseStats;
  const zAxis=new T.Vector3(0,0,1),correctionQ=new T.Quaternion(),liftAxis=new T.Vector3();
  function update(held=false,dt=0,angle=0){
    if(!dt){reach=pull=tap=0;wasHeld=false;}
    else{
      if(held&&!wasHeld)tap=.28;
      tap=Math.max(0,tap-dt);wasHeld=held;
      if(held||tap>0){reach=Math.min(1,reach+dt/.145);if(reach>=.99)pull=Math.min(1,pull+dt/.135);}
      else{pull=Math.max(0,pull-dt/.105);if(pull<=.01)reach=Math.max(0,reach-dt/.17);}
    }
    // Physics applies the brake immediately; the visible lever waits until
    // the glove reaches the actual grip and returns before the hand leaves.
    lever.quaternion.copy(baseLever).multiply(q.setFromAxisAngle(xAxis,-.43*smooth(pull)));lever.updateMatrix();wheel.updateMatrix();
    const weight=smooth(reach);target.copy(brakeCenter).applyMatrix4(lever.matrix).applyMatrix4(srcMatrix).multiplyScalar(1000);
    brakeAxis.set(0,0,1).applyQuaternion(lever.quaternion).applyQuaternion(srcQ).normalize();
    dorsal.copy(up).addScaledVector(brakeAxis,-up.dot(brakeAxis)).normalize();sideAxis.crossVectors(brakeAxis,dorsal).normalize();basis.makeBasis(sideAxis,brakeAxis,dorsal);brakeQ.setFromRotationMatrix(basis);
    poseStats.wheelAngle=-angle;steeringGrip.advance(-angle,dt);
    for(const a of arms){
      const steering=steeringGrip.pose(-angle,a.side,a.side<0&&reach>0);
      const correction=steering.angle+angle;
      correctionQ.setFromAxisAngle(zAxis,correction);
      rimQ.copy(srcQ).multiply(wheel.quaternion).multiply(correctionQ).multiply(flip);
      // x sign reverses with GLTF's source-facing +Z. Exactly 168mm from
      // the steering pivot, the wheel's real tube centerline, not a guess.
      a.gripTarget.set(-a.side*.168,0,0).applyQuaternion(correctionQ).applyMatrix4(wheel.matrix).applyMatrix4(srcMatrix).multiplyScalar(1000);
      a.grip.position.copy(a.gripTarget);a.grip.quaternion.copy(rimQ);
      elbow.copy(a.elbow);
      if(a.side<0||reach===0){liftAxis.set(0,0,-1).applyQuaternion(wheel.quaternion).applyQuaternion(srcQ);a.grip.position.addScaledVector(liftAxis,45*steering.release);for(const f of a.fingers)f.rotation.y=-.5*steering.release;}
      if(a.side>0){const lift=4*weight*(1-weight);a.grip.position.lerp(target,weight);a.grip.position.y+=lift*47;a.grip.position.z+=lift*35;a.grip.quaternion.slerp(brakeQ,weight);elbow.lerp(new T.Vector3(seatX+232,605,52),weight);for(const f of a.fingers){f.rotation.y=-.50*Math.max(lift,steering.release*(1-weight));f.scale.x=f.scale.z=1-.09*weight;}for(const p of a.thumbParts)p.rotation.z=.13*lift;}
      poseStats.hands[a.side<0?0:1]={side:a.side,angle:steering.angle,release:a.side>0&&reach>0?reach:steering.release,rimError:a.grip.position.distanceTo(a.gripTarget)/1000,reach:a.side>0?reach:0};
      a.grip.updateMatrix();wrist.copy(a.wrist).applyMatrix4(a.grip.matrix);
      segment(a.sleeve,wrist,elbow);a.lowSleeve.position.copy(a.sleeve.position);a.lowSleeve.scale.copy(a.sleeve.scale);a.lowSleeve.quaternion.copy(a.sleeve.quaternion);segment(a.upper,elbow,a.shoulder);delta.subVectors(elbow,wrist).normalize();a.wristBand.position.copy(wrist).addScaledVector(delta,10);a.wristBand.scale.y=13;a.wristBand.quaternion.setFromUnitVectors(up,delta);
    }
    stats.reach=reach;stats.pull=pull;stats.brakeGripErrorM=arms[1].grip.position.distanceTo(target)/1000;stats.leftWheelGripErrorM=arms[0].grip.position.distanceTo(arms[0].gripTarget)/1000;stats.rightWheelGripErrorM=arms[1].grip.position.distanceTo(arms[1].gripTarget)/1000;
  }
  let distant=false;
  car.setDriverView=mode=>{for(const part of lowerBody)part.visible=mode!=='cockpit';const low=mode==='chase';if(low===distant)return;distant=low;for(const a of arms){a.detailed.visible=!low;a.proxy.visible=low;a.sleeve.visible=!low;a.lowSleeve.visible=low;a.wristBand.visible=!low;}};
  update();return {update};
}
