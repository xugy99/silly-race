import { rpmFor, shiftLights } from './instruments.js';
import * as T from 'three';
import {part,surface,canvas,tube} from './cockpit-parts.js';
import {mclarenTrim,sidewallBands} from './mclaren-trim.js';

function lcd(wheel) {
  const {map,ctx}=canvas(512,288);
  const panel=part(wheel,new T.PlaneGeometry(122,68.6),new T.MeshBasicMaterial({map}),0,31,15);
  panel.name='McLaren instruments';
  function text(s,x,y,size,color='#f4fdff') {
    ctx.font='bold '+size+'px Arial';
    ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  let last;
  return (speed,rev,gear,actualRpm)=>{
    const km=Math.round(Math.abs(speed)*3.6);
    const rpm=actualRpm===undefined?rpmFor('mclaren',rev):Math.round(actualRpm);
    const lights=shiftLights(rev);
    const selected=(actualRpm===undefined?speed<-.5:gear<0)?'R':gear||'N';
    const state=km+' '+rpm+' '+selected+' '+lights;
    if(last===state)return;
    last=state;
    const glass=ctx.createLinearGradient(0,0,115,288);
    glass.addColorStop(0,'#222629');glass.addColorStop(.42,'#0b0c10');glass.addColorStop(1,'#13141a');
    ctx.fillStyle=glass;ctx.fillRect(0,0,512,288);
    for(let i=0;i<15;i++) {
      const lit=i<lights;
      ctx.fillStyle=lit?i<5?'#20ff61':i<10?'#ffc335':'#ff3123':'#222529';
      ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=lit?22:0;
      ctx.beginPath();ctx.arc(25+i*33,24,10,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=lit?'#fffce9':'#484949';
      ctx.beginPath();ctx.arc(24+i*33,lit?23:20,lit?6:2.5,0,2*Math.PI);ctx.fill();
    }
    ctx.shadowBlur=0;
    ctx.fillStyle='#38393e';ctx.fillRect(13,46,486,2);
    ctx.fillRect(136,73,2,189);ctx.fillRect(374,73,2,189);
    text(selected,256,172,193);
    text('KM/H',70,109,27,'#949da0');text(km,70,175,56,'#c7ccce');
    text('RPM',444,109,27,'#949da0');text(rpm,444,175,40,'#c7ccce');
    ctx.fillStyle=rev>.945?'#ff4132':'#9d531d';ctx.fillRect(220,270,72,4);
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

function controls(wheel,{weave,trim}) {
  const dark=surface(0x101217,.49);
  const alloy=surface(0x9ca5ae,.29,.72);
  const outline=[[0,76],[66,76],[99,69],[137,74],[147,60],[122,36],[114,7],[94,-15],[84,-47],[62,-67],[0,-74]];
  const shape=new T.Shape([...outline,...outline.slice(1,-1).reverse().map(([x,y])=>[-x,y])].map(([x,y])=>new T.Vector2(x,y)));
  const plate=new T.ExtrudeGeometry(shape,{depth:21,bevelSegments:4,bevelSize:3,bevelThickness:3});
  const {uv,position}=plate.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/300,.5+position.getY(i)/180);
  const face=surface(0xbebebe,.36,.31,faceTexture());
  face.normalMap=weave.normalMap.clone();face.normalMap.repeat.set(4,2.4);
  face.normalScale.setScalar(.27);
  part(wheel,plate,[face,dark],0,0,-11);
  const bezelMaterial=surface(0x18191b,.31,.52);
  for(const y of [-5,67])part(wheel,new T.BoxGeometry(129,3,6),bezelMaterial,0,y,15);
  for(const side of [-1,1]){
    part(wheel,new T.BoxGeometry(3,73,6),bezelMaterial,side*63,31,15);
    for(const y of [-1,63]){
      part(wheel,new T.CylinderGeometry(2.35,2.35,2,12).rotateX(Math.PI/2),alloy,side*69,y,14);
      part(wheel,new T.CircleGeometry(1.46,6),dark,side*69,y,15.07);
    }
  }
  const cylinder=(r,h,n=32)=>new T.CylinderGeometry(r,r,h,n).rotateX(Math.PI/2);
  const bezel=cylinder(10,5);
  const switchCap=new T.LatheGeometry([[0,3.2],[4.7,3.05],[6,2.76],[6.62,1.9],[6.91,.72],[7,-3]]
    .reverse().map(v=>new T.Vector2(...v)),32).rotateX(Math.PI/2);
  for(const [x,y,,color] of buttons) {
    part(wheel,bezel,bezelMaterial,x,y,15);
    const cap=new T.MeshPhysicalMaterial({color,roughness:.27,metalness:.17,clearcoat:.72,clearcoatRoughness:.14});
    cap.color.multiplyScalar(.42);
    part(wheel,switchCap,cap,x,y,19);
    part(wheel,new T.TorusGeometry(7.35,.43,6,24),alloy,x,y,18);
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
    paddle.name=side>0?'Upshift paddle':'Downshift paddle';
    paddle.rotation.y=side*.32;
    paddles.push(paddle);
    tube(wheel,[[122,61,0],[146,56,0],[149,-38,0],[122,-55,0],[72,-44,0]].map(([x,y,z])=>[x*side,y,z]),16,trim);
  }
  return paddles;
}

export function cockpit(car,gloves) {
  const root=new T.Group(),wheel=new T.Group();
  root.visible=false;
  root.scale.setScalar(.001);
  // Mount the close-up parts relative to the McLaren eye point, in metres.
  root.position.set(0,-.033,-.146);
  car.chassis.add(root);
  root.add(wheel);
  wheel.name='McLaren steering wheel';
  wheel.position.set(0,829,-664);
  wheel.rotation.x=-.55;
  const trim=mclarenTrim(car,root,gloves);
  const paddles=controls(wheel,trim);
  const update=lcd(wheel);
  const arms=[-1,1].map((side,i)=>({
    ...trim.hands(wheel,side),side,paddle:paddles[i],elbow:new T.Vector3(side*245,553,-95)
  }));
  const axis=new T.Vector3(0,1,0),delta=new T.Vector3();
  car.interior=[root,...sidewallBands(car)];
  const stats={kind:"yoke",wheelAngle:0,hands:[]},rimTarget=new T.Vector3();car.group.userData.steeringGrip=stats;
  car.turnWheel=(angle,shift=0)=>{
    wheel.rotation.z=angle;stats.wheelAngle=angle;
    wheel.updateMatrix();
    for(const {wrist,sleeve,elbow,grip,side,paddle,fingers} of arms){
      const pull=Math.max(0,side*shift);
      paddle.rotation.y=side*(.32-.23*pull);
      paddle.position.z=-32+9*pull;
      grip.rotation.set(-.115*pull,-side*.145*pull,side*.07*pull);
      grip.position.y=5*pull;
      fingers[0].rotation.y=-.23*pull;
      fingers[1].rotation.y=-.16*pull;
      rimTarget.set(151*side,0,0);stats.hands[side<0?0:1]={side,angle,release:0,rimError:grip.position.distanceTo(rimTarget)/1000};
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
  car.paintInstruments=(speed,rev,gear,mapPts,idx,note,actualRpm)=>{if(root.visible)update(speed,rev,gear,actualRpm);};
  return trim;
}
