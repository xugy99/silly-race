import { rpmFor, shiftLights } from './instruments.js';
import * as T from 'three';

// Build in millimetres, then mount the whole assembly on the sprung tub.
function part(parent,geometry,material,x=0,y=0,z=0) {
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
function surface(color,roughness=.55,metalness=.12,map=null) {
  return new T.MeshStandardMaterial({color,roughness,metalness,map,envMapIntensity:.52});
}
function canvas(width,height) {
  const image=document.createElement('canvas');
  image.width=width;image.height=height;
  const map=new T.CanvasTexture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const ctx=image.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';
  return {map,ctx};
}

function lcd(wheel) {
  const {map,ctx}=canvas(512,288);
  const panel=part(wheel,new T.PlaneGeometry(122,68.6),new T.MeshBasicMaterial({map}),0,31,15);
  panel.name='McLaren instruments';
  function text(s,x,y,size,color='#f4fdff') {
    ctx.font='bold '+size+'px Arial';
    ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  let last;
  return (speed,rev,gear)=>{
    const km=Math.round(Math.abs(speed)*3.6);
    const rpm=rpmFor('mclaren',rev);
    const lights=shiftLights(rev);
    const selected=speed<-.5?'R':gear||'N';
    const state=km+' '+rpm+' '+selected+' '+lights;
    if(last===state)return;
    last=state;
    ctx.fillStyle='#04070b';ctx.fillRect(0,0,512,288);
    for(let i=0;i<15;i++) {
      const lit=i<lights;
      ctx.fillStyle=lit?i<5?'#20ff61':i<10?'#ff2816':'#499bff':'#1c2934';
      ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=lit?19:0;
      ctx.beginPath();ctx.arc(25+i*33,24,10,0,2*Math.PI);ctx.fill();
    }
    ctx.shadowBlur=0;
    ctx.fillStyle='#111e29';ctx.fillRect(5,51,502,224);
    ctx.fillStyle='#050a11';ctx.fillRect(152,51,208,224);
    ctx.fillStyle=rev>.945?'#ff4132':'#ff9500';ctx.fillRect(152,51,208,8);
    text(selected,256,175,190);
    text('KM/H',78,94,32,'#70c6ff');text(km,78,169,75);
    text('RPM',437,94,32,'#70c6ff');text(rpm,434,172,47);
    text('MCL',78,246,27,'#ff9700');text('RACE',436,246,27,'#79ffc2');
    map.needsUpdate=true;
  };
}

const buttons=[
  [-110,49,'OT','#ff6217'],[-85,33,'RAD','#38ceeb'],[-98,9,'DRS','#85eb35'],[-79,-12,'BB–','#ff413d'],
  [110,49,'PIT','#f0433c'],[85,33,'N','#98ee2c'],[98,9,'ACK','#ffcf33'],[79,-12,'BB+','#42a5ff']
];
const dials=[[-48,'DIFF','#49aaff'],[0,'STRAT','#ff9000'],[48,'MODE','#91e948']];

function faceTexture() {
  const {ctx,map}=canvas(1200,720);
  ctx.translate(600,360);ctx.scale(4,4);
  for(let y=-90;y<90;y+=2)for(let x=-150;x<150;x+=2) {
    ctx.fillStyle=['#343a3f','#292d32','#12161b','#191e22'][((x+y)/2+128)%4];
    ctx.fillRect(x,y,2,2);
  }
  function circle(x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  }
  ctx.fillStyle='#080a0c';ctx.fillRect(-66,-69,132,78);
  ctx.font='bold 6px Arial';
  for(const [x,y,label] of buttons){
    circle(x,-y,11,'#07070b');
    ctx.fillStyle='#ffffff';ctx.fillText(label,x,-y-15);
  }
  for(const [x,label,color] of dials){
    circle(x,42,20,'#090b0e');
    ctx.fillStyle='#ffffff';ctx.fillText(label,x,17);
    ctx.save();ctx.translate(x,42);
    for(let i=0;i<20;i++){
      ctx.fillStyle=i<6?color:i<14?'#eeeeee':'#ff3b1c';
      ctx.fillRect(-1,-20,2,4);ctx.rotate(Math.PI/10);
    }
    ctx.restore();
  }
  for(const x of [-71,71])for(const y of [-62,37]){
    circle(x,y,4,'#070809');circle(x,y,3,'#929c9a');circle(x,y,1.7,'#1a1c1e');
  }
  return map;
}

function controls(wheel) {
  const dark=surface(0x101217,.49);
  const alloy=surface(0x9ca5ae,.29,.72);
  const outline=[[0,76],[66,76],[99,69],[137,74],[147,60],[122,36],[114,7],[94,-15],[84,-47],[62,-67],[0,-74]];
  const shape=new T.Shape([...outline,...outline.slice(1,-1).reverse().map(([x,y])=>[-x,y])].map(([x,y])=>new T.Vector2(x,y)));
  const plate=new T.ExtrudeGeometry(shape,{depth:21,bevelSegments:4,bevelSize:3,bevelThickness:3});
  const {uv,position}=plate.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/300,.5+position.getY(i)/180);
  part(wheel,plate,[surface(0xeeeeee,.46,.16,faceTexture()),dark],0,0,-11);
  const cylinder=(r,h,n=32)=>new T.CylinderGeometry(r,r,h,n).rotateX(Math.PI/2);
  const bezel=cylinder(9.3,4),switchCap=cylinder(7,5);
  for(const [x,y,,color] of buttons) {
    part(wheel,bezel,alloy,x,y,15);
    part(wheel,switchCap,surface(color,.35),x,y,19);
  }
  for(const [x,,color] of dials) {
    const knob=part(wheel,cylinder(14,11,16),dark,x,-42,19);
    knob.rotation.z=x/58-.26;
    part(knob,new T.BoxGeometry(8,24,6),alloy,0,0,7);
    part(knob,new T.BoxGeometry(5,12,2),surface(color),0,6,11);
  }
  const paddles=[];
  for(const side of [-1,1]) {
    const paddle=part(wheel,new T.BoxGeometry(63,56,5),alloy,side*116,13,-32);
    paddle.rotation.y=side*.32;
    paddles.push(paddle);
    tube(wheel,[[122,61,0],[146,56,0],[149,-38,0],[122,-55,0],[72,-44,0]].map(([x,y,z])=>[x*side,y,z]),14,dark);
  }
  return paddles;
}

function tube(parent,points,radius,mat) {
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return part(parent,new T.TubeGeometry(path,20,radius,10),mat);
}

// Sections run from cuff to knuckles. The fingers wrap behind the grip.
function glove(wheel,side,fabric,trim,thread) {
  const hand=new T.Group();
  hand.scale.x=side;wheel.add(hand);
  const sections=[
    [162,-73,65,34,25],[160,-63,60,34,25],[157,-43,49,31,23],
    [156,-28,41,35,24],[155,-5,30,36,24],[154,16,23,35,23],
    [153,26,17,32,20],[152,31,11,27,12],[152,32,7,20,7]
  ];
  const position=[],uv=[],indices=[];
  for(const [i,[x,y,z,rx,rz]] of sections.entries())for(let j=0;j<=32;j++){
    const a=2*Math.PI*j/32;
    position.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a));
    uv.push(j/32,i/8);
    const k=i*33+j;
    if(i&&j)indices.push(k-34,k-33,k,k-34,k,k-1);
  }
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(position,3));
  skin.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  skin.setIndex(indices);skin.computeVertexNormals();
  part(hand,skin,fabric);
  // Suede reinforcement on the outside of the palm.
  const patch=part(hand,new T.SphereGeometry(1,20,16),trim,182,-12,35);
  patch.scale.set(9,38,15);
  patch.rotation.x=-.42;
  for(const offset of [-.63,.67]) {
    const seam=sections.map(([x,y,z,rx,rz])=>[x+rx*Math.sin(offset),y,z+rz*Math.cos(offset)]);
    tube(hand,seam,1.1,trim);
  }
  const fingers=[];
  for(let j=0;j<4;j++){
    const y=22-19*j;
    const finger=tube(hand,[[166,y-9,29],[175,y,11],[171,y+3,-7],[151,y+5,-17],[138,y+5,-11]],10,j===0?fabric:trim);
    if(j<2){
      finger.geometry.translate(-166,9-y,-29);
      finger.position.set(166,y-9,29);
      fingers.push(finger);
    }
  }
  tube(hand,[[146,-27,43],[133,-15,36],[125,5,29],[118,19,23],[117,28,15]],14,fabric);
  const thumb=part(hand,new T.SphereGeometry(14,16,12),fabric,117,28,15);
  thumb.scale.set(.98,1,.96);
  tube(hand,[[131,-14,49],[119,7,41],[113,20,34]],1.25,trim);
  tube(hand,[[142,0,51],[154,-7,55],[168,0,49]],2,thread);
  tube(hand,[[142,-7,54],[154,-14,58],[168,-7,52]],1.7,thread);
  const cuff=part(hand,new T.CylinderGeometry(34,38,25,32),trim,162,-64,61);
  cuff.rotation.x=-.48;
  part(cuff,new T.CylinderGeometry(36,36,4,32),fabric,0,7,0);
  // Pivot at the grip. The cuff and forearm follow the wrist as it flexes.
  const grip=new T.Group();
  grip.position.set(150*side,0,0);
  wheel.add(grip);grip.add(hand);hand.position.x=-150*side;
  const wrist=new T.Vector3(12*side,-67,62);
  return {grip,wrist,fingers};
}

export function cockpit(car) {
  const root=new T.Group(),wheel=new T.Group();
  root.visible=false;
  root.scale.setScalar(.001);
  car.chassis.add(root);
  root.add(wheel);
  wheel.name='McLaren steering wheel';
  wheel.position.set(0,809,-396);
  wheel.rotation.x=-.55;
  const paddles=controls(wheel);
  const update=lcd(wheel);
  const {map,ctx}=canvas(128,128);
  ctx.fillStyle='#ff7512';ctx.fillRect(0,0,128,128);
  for(let i=0;i<128;i+=4)for(let j=0;j<128;j+=4){
    ctx.fillStyle='#cc4909';ctx.fillRect(i+(j%8)/2,j,2,2);
  }
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(3,2);
  const fabric=surface(0xffffff,.74,0,map);
  fabric.bumpMap=map;fabric.bumpScale=.002;
  const trim=surface(0x16191d,.87,0);
  const thread=surface(0xf1ece9,.7,0);
  const arms=[-1,1].map((side,i)=>{
    const gloveRig=glove(wheel,side,fabric,trim,thread);
    const sleeve=part(root,new T.CylinderGeometry(59,37,1,32),trim);
    return {...gloveRig,side,paddle:paddles[i],sleeve,elbow:new T.Vector3(side*218,564,-127)};
  });
  const axis=new T.Vector3(0,1,0),delta=new T.Vector3();
  car.interior=[root];
  car.turnWheel=(angle,shift=0)=>{
    wheel.rotation.z=angle;
    wheel.updateMatrix();
    for(const {wrist,sleeve,elbow,grip,side,paddle,fingers} of arms){
      const pull=Math.max(0,side*shift);
      paddle.rotation.y=side*(.32-.23*pull);
      paddle.position.z=-32+9*pull;
      grip.rotation.set(-.115*pull,-side*.145*pull,side*.07*pull);
      grip.position.y=5*pull;
      fingers[0].rotation.y=-.23*pull;
      fingers[1].rotation.y=-.16*pull;
      grip.updateMatrix();
      sleeve.position.copy(wrist).applyMatrix4(grip.matrix).applyMatrix4(wheel.matrix);
      delta.subVectors(elbow,sleeve.position);
      sleeve.position.addScaledVector(delta,.5);
      sleeve.scale.y=delta.length();
      sleeve.quaternion.setFromUnitVectors(axis,delta.normalize());
    }
  };
  car.turnWheel(0);
  update(0,0,0);
  car.paintInstruments=(speed,rev,gear)=>{if(root.visible)update(speed,rev,gear);};
}
