import * as T from 'three';
import {mergeGeometries} from '../../assets/three-r160/utils/BufferGeometryUtils.js';
import {canvas,part,tube} from './cockpit-parts.js';
import {insignia} from './puma-materials.js';
import {rpmFor,shiftLights} from './instruments.js';

// Merge fixed details in the pivot's own space. The dial, switch and
// fastener count should not determine the number of draw calls per frame.
function batchDetails(parent){
  const batches=new Map();
  for(const item of parent.children){
    if(!item.isMesh || item.name)continue;
    const key=item.material;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(item);
  }
  for(const [mat,items] of batches){
    if(items.length<2)continue;
    const pieces=items.map(item=>{
      item.updateMatrix();
      const g=item.geometry.index?item.geometry.toNonIndexed():item.geometry.clone();
      return g.applyMatrix4(item.matrix);
    });
    parent.remove(...items);
    part(parent,mergeGeometries(pieces),mat);
  }
}

function panel(parent,mat,points,x,y,z,depth,bevel=1.5){
  const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3});
  const {position,normal,uv}=geo.attributes;
  for(let i=0;i<uv.count;i++){
    const z=position.getZ(i);
    uv.setXY(i,(position.getX(i)+z*Math.abs(normal.getX(i)))/66,
      (position.getY(i)+z*Math.abs(normal.getY(i)))/66);
  }
  return part(parent,geo,mat,x,y,z-depth-bevel);
}

function rect(w,h,r){
  return [[w-r,h],[w,h-r],[w,r-h],[w-r,-h],[r-w,-h],[-w,r-h],[-w,h-r],[r-w,h]];
}

function disc(parent,mat,x,y,z,r,h,segments=24){
  const geo=new T.CylinderGeometry(r,r+.45,h,segments).rotateX(Math.PI/2);
  return part(parent,geo,mat,x,y,z);
}

function bolt(parent,m,x,y,z,r=3.6){
  disc(parent,m.black,x,y,z,r+1.4,1);
  disc(parent,m.graphite,x,y,z+1,r,1.7);
  disc(parent,m.black,x,y,z+2,r*.46,.75,6);
}

function button(parent,m,x,y,z,cap,r=6){
  disc(parent,m.black,x,y,z,r+4,4);
  part(parent,new T.TorusGeometry(r+1.6,1.2,8,28),m.graphite,x,y,z+2);
  const domed=part(parent,new T.SphereGeometry(r,24,12),cap,x,y,z+3);
  domed.scale.z=.62;
}

function steeringWheel(wheel,m,badges){
  // A continuous suede wrap with a recessed seam and a leather centre mark.
  const rim=new T.TorusGeometry(157,17.3,32,144);
  const {position,uv}=rim.attributes;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const grip=Math.pow(Math.abs(Math.cos(u*2*Math.PI)),18);
    position.setZ(i,position.getZ(i)*(1+.26*grip));
    uv.setXY(i,12*u,1.5*v);
  }
  // Keep the contact shadow in the suede just below each glove.
  const shade=[];
  for(let i=0;i<position.count;i++){
    const d=Math.abs(position.getY(i));
    const factor=.38+.62*T.MathUtils.smoothstep(d,31,78);
    shade.push(factor,factor,factor);
  }
  rim.setAttribute('color',new T.Float32BufferAttribute(shade,3));m.suedeRim.vertexColors=true;
  rim.computeVertexNormals();
  part(wheel,rim,m.suedeRim);
  const tape=new T.TorusGeometry(157,17.8,36,10,.076);
  const tapeUV=tape.attributes.uv;
  for(let i=0;i<tapeUV.count;i++)tapeUV.setX(i,tapeUV.getX(i)*.18);
  part(wheel,tape,m.gold).rotation.z=Math.PI/2-.038;
  part(wheel,new T.TorusGeometry(141.3,.78,6,128),m.trim,0,0,7.4);
  const spoke=[[0,32],[59,30],[125,21],[146,32],[158,15],[149,-17],[107,-16],
    [70,-25],[37,-73],[23,-143],[-23,-143],[-37,-73],[-70,-25],[-107,-16],
    [-149,-17],[-158,15],[-146,32],[-125,21],[-59,30]];
  panel(wheel,m.trim,spoke,0,0,10,14,3);
  const hub=[[0,41],[15,38],[42,27],[86,21],[86,-11],[61,-16],[41,-47],
    [21,-71],[-21,-71],[-41,-47],[-61,-16],[-86,-11],[-86,21],[-42,27],[-15,38]];
  panel(wheel,m.graphite,hub,0,0,16,9,2);
  panel(wheel,m.carbon,hub,0,0,19,3,.95);
  for(const s of [-1,1]){
    const pod=[[47,29],[52,42],[71,56],[86,59],[97,51],[98,33],[90,20],[80,16],[53,19]];
    const points=pod.map(([x,y])=>[s*x,y]);
    panel(wheel,m.graphite,points,0,0,16,16,2);
    panel(wheel,m.carbon,points,0,0,18,2);
    button(wheel,m,s*81,44,19,m.red);
    button(wheel,m,s*62,34,19,m.blue,5.5);
    button(wheel,m,s*65,6,19,m.black,6.2);
    button(wheel,m,s*53,-17,19,m.alloy,6);
    bolt(wheel,m,s*40,16,19);
    bolt(wheel,m,s*31,-14,19);
    const x=s*43;
    disc(wheel,m.black,x,-39,19,13,4);
    part(wheel,new T.TorusGeometry(10,1.7,10,32),s<0?m.gold:m.red,x,-39,22);
    disc(wheel,m.graphite,x,-39,24,8,7,12);
    const tab=part(wheel,new T.BoxGeometry(5,14,4),s<0?m.gold:m.red,x,-39,29);
    tab.rotation.z=s*.32;
    disc(wheel,m.black,s*28,-64,19,10,5);
    disc(wheel,m.graphite,s*28,-64,23,7,6,12);
  }
  bolt(wheel,m,0,32,19);bolt(wheel,m,0,-51,19);
  part(wheel,new T.PlaneGeometry(57,22),badges.ford,0,3,19.5);
  part(wheel,new T.PlaneGeometry(43,17),badges.puma,0,-22,19.5);
  batchDetails(wheel);
}

function instrumentPod(root,m,badges,kind='puma'){
  const pod=new T.Group();
  pod.position.set(-319,884,-497);pod.rotation.x=-.36;root.add(pod);
  const hood=[[0,48],[69,43],[82,37],[84,24],[80,-31],[70,-38],[-70,-38],
    [-80,-31],[-84,24],[-82,37],[-69,43]];
  panel(pod,m.graphite,hood,0,0,-2,63,3);
  panel(pod,m.black,hood,0,0,1,4);
  panel(pod,m.graphite,rect(70,31,3),0,-3,2,2);
  part(pod,new T.PlaneGeometry(24,9.6),badges.ford,0,37,2);
  for(const x of [-76,76])for(const y of [-24,24])bolt(pod,m,x,y,1,2.1);
  const {ctx,map}=canvas(720,306);
  const display=part(pod,new T.PlaneGeometry(137,58.2),new T.MeshBasicMaterial({map}),0,-3,2.5);
  display.name=kind==='puma'?'Puma instruments':'Rally instruments';
  batchDetails(pod);
  function label(s,x,y,size,color='#f6f7f6'){
    ctx.font='bold '+size+'px Arial';
    ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  const glass=ctx.createLinearGradient(0,0,60,306);
  glass.addColorStop(0,'#222429');glass.addColorStop(.55,'#111317');glass.addColorStop(1,'#070909');
  let last;
  return (speed,rev,gear,mapPts,idx,note,actualRpm)=>{
    const km=Math.round(Math.abs(speed)*3.6);
    const rpm=actualRpm===undefined?rpmFor(kind,rev):Math.round(actualRpm),light=shiftLights(rev);
    const state=[km,rpm,light,gear].join();
    if(state===last)return;
    last=state;
    ctx.fillStyle=glass;ctx.fillRect(0,0,720,306);
    ctx.fillStyle='#42434a';ctx.fillRect(17,65,686,3);
    for(const x of [226,489])ctx.fillRect(x,83,2,189);
    for(let i=0;i<15;i++){
      ctx.fillStyle=light>i?i<6?'#65ff44':i<11?'#ffbd19':'#ff3043':'#444548';
      ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=light>i?12:0;
      ctx.fillRect(24+i*45.4,17,33,27);
    }
    ctx.shadowBlur=0;
    label(gear<0?'R':gear||'N',360,174,200,light===15?'#ff675d':'#ffffff');
    label(km,113,155,102);label('km/h',113,232,34,'#d2d5db');
    label(rpm,601,155,75);label('RPM',601,232,34,'#d2d5db');
    ctx.font='italic bold 25px Arial';ctx.fillStyle='#d7d9dd';ctx.fillText('RALLY',351,284);
    ctx.fillStyle='#ff4536';
    if(kind==='puma')ctx.fillText('1',401,284);
    else ctx.fillText(kind==='polo'?'24':'17',408,284);
    map.needsUpdate=true;
  };
}

function handbrake(brake,m){
  const profile=[[11,-88],[13,-87],[13,-47],[16,-46],[17,-44],[17,37],[16.6,39],[15,40],[0,40]];
  const handle=part(brake,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),40),m.red,0,407,36);
  handle.rotation.x=-.086;
  for(const y of [-52,-49])part(handle,new T.CylinderGeometry(13.6,13.6,2,32),m.graphite,0,y,0);
  part(handle,new T.CylinderGeometry(11,11,45,24),m.black,0,-105,0);
}

// Sweep one skin from the base of the windscreen over the curved leading
// edge and down the passenger fascia. UV distance follows each fold.
function dashShell(root,m,badges){
  const profile=[[905,-1122],[913,-1040],[911,-961],[899,-880],[885,-826],[878,-804],
    [873,-797],[869,-794],[862,-791],[851,-791],[764,-777],[734,-779],[724,-783],[721,-796],[721,-850]];
  const stations=[[-594,-44,-49],[-559,-26,-33],[-515,-9,-13],[-476,0,-6],[-411,6,0],
    [-260,7,0],[-198,5,0],[-163,4,0],[-134,1,-3],[-103,-6,-6],[-79,-25,-5],[-56,-36,-2],
    [-23,-37,0],[166,-37,0],[336,-38,-7],[490,-42,-21],[560,-45,-31],[600,-58,-54]];
  const pos=[],uv=[],index=[],shades=[];
  for(const [i,[x,drop,setback]] of stations.entries()){
    let dist=0;
    for(const [j,[y,z]] of profile.entries()){
      const f=T.MathUtils.smoothstep(z,-1090,-790);
      pos.push(x,y+drop*f,z+setback);
      if(j)dist+=Math.hypot(y-profile[j-1][0],z-profile[j-1][1]);
      uv.push(x/100+.21*dist/100,dist/100);
      const shadow=(.55+.45*T.MathUtils.smoothstep(610-Math.abs(x),0,130))*
        (.27+.73*T.MathUtils.smoothstep(y,705,842))*(.44+.56*T.MathUtils.smoothstep(z,-1125,-1000));
      shades.push(shadow,shadow,shadow);
      const k=i*profile.length+j;
      if(i&&j)index.push(k-profile.length-1,k-profile.length,k,k-profile.length-1,k,k-1);
    }
  }
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  skin.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  skin.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  skin.setIndex(index);skin.computeVertexNormals();
  const varnish=m.paint(0x706e70,.33,.32,m.weave,1.1);
  varnish.vertexColors=true;
  part(root,skin,varnish);
  // The coaming wraps around the LCD. This gives the dash a second,
  // lower edge and shades the recess above the steering column.
  const hood=[[-212,-30],[-198,10],[-172,28],[-95,43],[0,47],[108,40],[156,32],[187,14],[203,-23],
    [188,-28],[168,1],[147,10],[97,19],[0,25],[-103,18],[-161,3],[-189,-35]];
  panel(root,m.carbon,hood,-319,813,-686,111,4);
  for(const x of [-483,-156])bolt(root,m,x,828,-683,4);
  // The badge and script sit just proud of the passenger side.
  const face=new T.Group();root.add(face);
  face.position.set(315,756,-775);
  face.rotation.order='YXZ';face.rotation.set(-.16,.065,-.016);
  part(face,new T.PlaneGeometry(97,38),badges.ford,-86,4,2);
  part(face,new T.PlaneGeometry(137,54),badges.puma,68,-1,2);
  for(const x of [-208,196])bolt(face,m,x,-12,2,5);
  batchDetails(face);
  for(const sign of [-1,1]){
    const x=-319+sign*151;
    const vent=new T.Group();root.add(vent);
    vent.position.set(x,814,-774);vent.rotation.x=-.16;
    panel(vent,m.graphite,rect(46,40,9),0,0,2,13,3);
    panel(vent,m.black,rect(42,35,8),0,0,4,4);
    for(let j=-2;j<=2;j++){
      part(vent,new T.BoxGeometry(76,3,11),m.graphite,0,12*j,7).rotation.x=.28;
    }
    batchDetails(vent);
  }
}

function switchPanel(root,m){
  const console=new T.Group();root.add(console);
  console.position.set(268,570,-630);console.rotation.order='YXZ';
  console.rotation.set(-.32,-.36,-.06);
  panel(console,m.graphite,rect(174,97,20),0,0,-2,60,5);
  panel(console,m.carbon,rect(169,92,20),0,0,1,7,3);
  panel(console,m.black,rect(137,65,11),0,0,5,4);
  for(const x of [-152,152])for(const y of [-72,72])bolt(console,m,x,y,3,5);
  const {ctx,map}=canvas(1024,512);
  ctx.fillStyle='#1e1d1f';ctx.fillRect(0,0,1024,512);
  ctx.font='bold 27px Arial';
  const names=['IGN','START','PUMP','FAN','LIGHT','AUX','DEMIST','WIPER','MAP','RADIO','TRIP','RESET'];
  names.forEach((name,i)=>{
    const x=86+(i%6)*170,y=125+252*Math.floor(i/6);
    ctx.fillStyle='#e0ded8';ctx.fillText(name,x,y-82);
    ctx.strokeStyle='#737070';ctx.lineWidth=4;ctx.strokeRect(x-76,y-111,152,224);
    ctx.fillStyle='#070709';ctx.beginPath();ctx.arc(x,y+21,64,0,7);ctx.fill();
    button(console,m,(x-512)/4,(236-y)/4,9,i===1?m.red:i===0?m.gold:m.graphite,11);
  });
  const plate=m.paint(0xf0f0f0);plate.map=map;
  part(console,new T.PlaneGeometry(256,128),plate,0,0,6);
  batchDetails(console);
  const cables=[m.black,m.red,m.graphite];
  for(const [i,mat] of cables.entries()){
    tube(root,[[324,614,-704],[221,567,-667-i*9],[122,535-i*13,-615],[53,549-i*13,-538],[14,401,-489]],5,mat);
  }
}

function cage(root,m){
  const tubeMat=m.paint(0x353231,.39,.38,m.nap,.19);
  const axis=new T.Vector3(.28,.92,.39).normalize();
  const post=new T.Group();root.add(post);
  post.position.set(-587,933,-547);
  post.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
  post.rotateY(.02);
  const padding=new T.CylinderGeometry(37,34,233,44,1,true);
  const uv=padding.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*3);
  part(post,padding,tubeMat,0,-25,0);
  for(const y of [-49,37,84]){
    part(post,new T.CylinderGeometry(38,38,19,44),m.graphite,0,y,0);
    for(const dy of [-8,8])part(post,new T.CylinderGeometry(38.6,38.6,2,44),m.alloy,0,y+dy,0);
    part(post,new T.BoxGeometry(14,17,10),m.graphite,15,y,35);
    bolt(post,m,15,y,40,3.6);
  }
  batchDetails(post);
  const rail=tube(root,[[-577,965,-533],[-562,1016,-512],[-542,1099,-427],[-521,1187,-343],[-489,1261,-276]],34,tubeMat);
  const railUV=rail.geometry.attributes.uv;
  for(let i=0;i<railUV.count;i++)railUV.setXY(i,railUV.getX(i)*6,railUV.getY(i)*2);
  tube(root,[[-584,737,-558],[-549,922,-524],[-523,1012,-476],[-502,1116,-393]],4,m.black);
  tube(root,[[-585,737,-551],[-548,919,-518],[-527,1011,-470],[-507,1115,-387]],2,m.graphite);
  // A padded rail and the headliner close the gap above the crossbar.
  tube(root,[[-550,1139,-320],[-479,1197,-323],[-383,1249,-376],[-190,1261,-383],[398,1262,-381]],19,m.black);
  part(root,new T.BoxGeometry(1190,49,351),m.black,0,1286,-242);
  const sill=new T.Group();root.add(sill);
  sill.position.set(-659,836,-357);sill.rotation.y=1.5;
  panel(sill,m.carbon,rect(251,54,9),0,0,35,32,5);
  part(sill,new T.BoxGeometry(486,5,34),m.graphite,0,57,16);
  for(const x of [-187,-75,39,148])bolt(sill,m,x,22,35,4);
  batchDetails(sill);
  // Fluted cable sleeve under the dash, next to the two control levers.
  tube(root,[[-19,492,-594],[36,638,-681],[127,661,-701],[303,670,-693],[552,582,-647]],10,m.graphite);
  for(let i=0;i<4;i++){
    const x=114+i*47;
    part(root,new T.CylinderGeometry(12,12,10,20),m.black,x,660+i*3,-699).rotation.z=Math.PI/2;
  }
}

export {steeringWheel,dashShell,instrumentPod,switchPanel,batchDetails,bolt,panel,rect};

export function fitTrim(root,wheel,brake,m){
  const badges=insignia(m);
  dashShell(root,m,badges);
  switchPanel(root,m);
  cage(root,m);
  steeringWheel(wheel,m,badges);
  handbrake(brake,m);
  return instrumentPod(root,m,badges);
}
