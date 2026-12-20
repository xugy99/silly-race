import {cyclePose,pedalStep} from './bike-motion.mjs';
import * as T from 'three';

// Local -Z points forward. The fork turns independently of the crank.
export function pelicanBike(v,color,contactMap,preview=false){
  const group=new T.Group(),chassis=new T.Group(),rider=new T.Group(),fork=new T.Group();
  const leanRoot=new T.Group(),pose=cyclePose();
  group.add(leanRoot);leanRoot.add(chassis,fork);chassis.add(rider);
  const mat=(color,metalness=.08,roughness=.38)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const paint=mat(color,.35,.22),white=mat(0xfff9e9),wing=mat(0xdce4ed),black=mat(0x151c2a);
  const carbon=mat(0x232838),steel=mat(0xcad7eb,.77,.23),orange=mat(0xff8214),gold=mat(0xffbb36);
  const red=mat(0xf33724),blue=mat(0x07cee8,.47,.15),ink=mat(0x070e24,.2,.15);
  const lamp=new T.MeshBasicMaterial({color:0xdb1135});
  const up=new T.Vector3(0,1,0),vec=new T.Vector3();
  const sphere=preview?new T.SphereGeometry(1,20,14):new T.SphereGeometry(1,32,22),cylinder=new T.CylinderGeometry(1,1,1,12);
  function add(g,geo,m,x=0,y=0,z=0){
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);o.castShadow=true;return o;
  }
  function oval(g,m,x,y,z,w,h,d){
    const o=add(g,sphere,m,x,y,z);o.scale.set(w,h,d);return o;
  }
  function line(o,a,b,r){
    vec.subVectors(b,a);o.position.lerpVectors(a,b,.5);o.scale.set(r,vec.length(),r);
    o.quaternion.setFromUnitVectors(up,vec.normalize());return o;
  }
  const rod=(g,m,a,b,r)=>line(add(g,cylinder,m),new T.Vector3(...a),new T.Vector3(...b),r);
  function ring(g,m,r,w,x,y,z){
    return add(g,new T.TorusGeometry(r,w,preview?6:10,preview?40:56).rotateY(Math.PI/2),m,x,y,z);
  }
  function curve(g,m,points,r){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(g,new T.TubeGeometry(path,28,r,9),m);
  }
  const spinners=[],pads=[];
  fork.position.set(0,.41,-.79);
  for(const front of [false,true]){
    const pivot=front?fork:new T.Group();
    if(!front){leanRoot.add(pivot);pivot.position.set(0,.41,.79);}
    const wheel=new T.Group();pivot.add(wheel);spinners.push(wheel);
    wheel.userData={radius:.41,front};
    ring(wheel,black,.363,.047,0,0,0);
    ring(wheel,carbon,.306,.037,0,0,0);
    for(const side of [-1,1]){
      ring(wheel,paint,.322,.009,side*.034,0,0);
      ring(wheel,white,.362,.004,side*.047,0,0);
    }
    for(let j=0;j<22;j++){
      const a=j*Math.PI/11;
      rod(wheel,steel,[j%2?.04:-.04,0,0],[0,.29*Math.cos(a),.29*Math.sin(a)],.0045);
    }
    rod(wheel,steel,[-.104,0,0],[.104,0,0],.044);
    ring(wheel,steel,.095,.012,-.052,0,0);
    oval(pivot,red,-.064,.074,.05,.024,.051,.037);
    const pad=add(group,new T.PlaneGeometry(.31,.58),new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}),0,.012,pivot.position.z);
    pad.rotation.x=-Math.PI/2;pad.castShadow=false;pads.push(pad);
  }
  const crank=[0,.43,.08],seat=[0,1.07,.265],neck=[0,1.02,-.59];
  rod(chassis,paint,seat,neck,.051);rod(chassis,paint,crank,[0,.82,-.66],.069);
  rod(chassis,paint,crank,seat,.048);rod(chassis,black,seat,[0,1.24,.31],.032);
  oval(chassis,black,0,1.23,.32,.123,.058,.239);
  oval(chassis,lamp,0,1.205,.525,.075,.034,.029);
  rod(chassis,white,[0,.595,-.023],[0,.863,.049],.059);
  rod(chassis,black,[0,.862,.049],[0,.898,.059],.046);
  for(const side of [-1,1]){
    const axle=[side*.09,.41,.79];
    rod(chassis,paint,seat,axle,.027);rod(chassis,carbon,crank,axle,.028);
    rod(fork,paint,[side*.087,0,0],[side*.046,.414,.122],.034);
    curve(fork,carbon,[[0,.83,.057],[side*.34,.83,.057],[side*.395,.826,-.075],[side*.405,.66,-.102],[side*.4,.61,.075]],.029);
    curve(fork,black,[[side*.33,.84,0],[side*.33,.6,-.074],[side*.083,.55,.185],[side*.062,.081,.06]],.007);
    oval(fork,black,side*.341,.84,.022,.066,.047,.092);
    rod(fork,steel,[side*.37,.81,-.025],[side*.38,.687,-.14],.012);
  }
  rod(fork,carbon,[0,.396,.126],[0,.82,.222],.047);
  rod(fork,steel,[0,.814,.222],[0,.83,.05],.034);
  ring(chassis,steel,.148,.014,.118,.43,.08);
  for(const h of [-1,1])rod(chassis,black,[.119,.43+.145*h,.08],[.119,.41+.078*h,.79],.009);
  ring(chassis,steel,.076,.01,.119,.41,.79);
  // A long, curved pouch, separate upper bill and curled tip.
  oval(rider,white,0,1.565,.197,.342,.391,.531).rotation.x=-.29;
  oval(rider,paint,0,1.584,.193,.354,.382,.505).rotation.x=-.29;
  oval(rider,white,0,1.82,-.077,.245,.385,.244).rotation.x=-.48;
  oval(rider,red,0,1.92,-.144,.262,.089,.25).rotation.x=-.25;
  for(let j=0;j<4;j++)oval(rider,j===3?black:white,0,1.59+j*.047,.67,.18-j*.022,.076,.339-j*.03).rotation.x=-.19-j*.09;
  const head=new T.Group();head.position.set(0,2.19,-.269);rider.add(head);
  oval(head,white,0,0,0,.316,.315,.327);
  const pouch=new T.Shape();
  pouch.moveTo(-.17,-.034);pouch.lineTo(-1.105,-.078);
  pouch.bezierCurveTo(-.87,-.325,-.58,-.426,-.36,-.372);
  pouch.quadraticCurveTo(-.14,-.315,-.17,-.034);
  const bag=new T.ExtrudeGeometry(pouch,{depth:.162,bevelSize:.061,bevelThickness:.074,bevelSegments:6});
  bag.translate(0,0,-.081);bag.rotateY(-Math.PI/2);add(head,bag,orange);
  oval(head,gold,0,.009,-.617,.189,.08,.605).rotation.x=-.064;
  oval(head,red,0,-.055,-1.178,.071,.093,.063).rotation.x=.6;
  oval(head,paint,0,.218,.035,.335,.162,.383);
  oval(head,black,0,.147,.029,.335,.045,.36);
  for(let j=-2;j<=2;j++)oval(head,j?black:white,j*.091,.376-j*j*.009,.04,.026,.012,.172);
  const arms=[];
  for(const s of [-1,1]){
    oval(head,white,.216*s,.05,-.206,.104,.116,.103);
    oval(head,ink,.259*s,.055,-.269,.062,.074,.061);
    oval(head,white,.292*s,.079,-.305,.021,.024,.018);
    oval(head,red,.285*s,-.063,-.137,.018,.039,.055);
    oval(head,steel,s*.281,.157,-.114,.041,.047,.049);
    curve(head,orange,[[s*.18,-.057,-.228],[s*.16,-.073,-.645],[s*.058,-.085,-1.144]],.013);
    oval(rider,wing,s*.318,1.61,.24,.114,.204,.381).rotation.x=-.38;
    for(let i=0;i<4;i++){
      oval(rider,i===3?black:white,s*(.394-i*.012),1.635-i*.052,.354+i*.046,.055,.09,.263).rotation.x=-.38;
    }
    const glove=oval(fork,paint,s*.359,.868,.041,.092,.082,.124);
    arms.push({s,glove,elbow:oval(chassis,white,0,0,0,.081,.081,.081),
      upper:add(chassis,cylinder,white),lower:add(chassis,cylinder,white)});
  }
  const legs=[-1,1].map(s=>{
    const foot=new T.Group();chassis.add(foot);
    oval(foot,black,0,-.035,0,.092,.027,.139);
    oval(foot,gold,0,.011,-.016,.098,.044,.163);
    for(let i=-1;i<=1;i++)oval(foot,orange,i*.05,.005,-.114,.037,.029,.09);
    return {s,foot,upper:add(chassis,cylinder,black),lower:add(chassis,cylinder,orange),
      knee:oval(chassis,paint,0,0,0,.08,.08,.08),arm:add(chassis,cylinder,steel)};
  });
  const hip=new T.Vector3(),centre=new T.Vector3(...crank);
  const hand=new T.Vector3(),shoulder=new T.Vector3();
  function pedal(speed,dt,turn,yaw=0,air=false,shift=0){
    pedalStep(pose,speed,dt,yaw,air);
    const {angle,lean}=pose;
    leanRoot.rotation.z=lean;
    leanRoot.position.y=.047*(1-Math.cos(lean));
    const cadence=Math.min(1,Math.abs(speed)*.22);
    rider.position.y=.021*Math.sin(2*angle)*cadence;
    rider.rotation.z=.046*lean+.018*Math.cos(angle)*cadence;
    head.rotation.z=-.43*lean;
    head.rotation.y=-turn*.25;head.rotation.x=.027*Math.sin(2*angle)*cadence;
    rider.updateMatrix();fork.updateMatrix();
    for(const {s,glove,elbow,upper,lower} of arms){
      glove.position.y=.868-.017*Math.max(0,s*shift);
      hand.copy(glove.position).applyMatrix4(fork.matrix);
      shoulder.set(s*.316,1.619,.118).applyMatrix4(rider.matrix);
      elbow.position.lerpVectors(shoulder,hand,.44);
      elbow.position.x+=s*.114;elbow.position.y-=.078;
      line(upper,shoulder,elbow.position,.078);line(lower,elbow.position,hand,.075);
    }
    for(const {s,foot,knee,upper,lower,arm} of legs){
      const end=foot.position.set(s*.187,.43+s*.182*Math.cos(angle),.08+s*.182*Math.sin(angle));
      hip.set(s*.187,1.369+rider.position.y,.252);
      const dy=hip.y-end.y,dz=hip.z-end.z,d=Math.hypot(dy,dz);
      const bend=Math.sqrt(Math.max(0,.583**2-d*d*.25))/d;
      knee.position.lerpVectors(hip,end,.5);knee.position.y+=dz*bend;knee.position.z-=dy*bend;
      line(upper,hip,knee.position,.076);line(lower,knee.position,end,.044);
      centre.x=s*.136;line(arm,centre,end,.019);
    }
  }
  pedal(0,0,0);
  const computer=add(fork,new T.BoxGeometry(.154,.049,.126),black,0,.862,.152);
  computer.rotation.x=.62;
  add(computer,new T.BoxGeometry(.127,.009,.091),blue,0,.028,0);
  const screen=document.createElement('canvas');screen.width=192;screen.height=128;
  const ctx=screen.getContext('2d'),map=new T.CanvasTexture(screen);
  map.colorSpace=T.SRGBColorSpace;
  const face=add(computer,new T.PlaneGeometry(.12,.084),new T.MeshBasicMaterial({map,toneMapped:false}),0,.034,0);
  face.rotation.x=-Math.PI/2;
  let last=-1;
  function paintInstruments(speed){
    const value=Math.round(Math.abs(speed)*3.6);
    if(value===last)return;
    ctx.fillStyle='#03182b';ctx.fillRect(0,0,192,128);
    ctx.fillStyle='#8bfff6';ctx.textAlign='center';ctx.font='900 91px Arial';ctx.fillText(value,96,86);
    ctx.font='bold 24px Arial';ctx.fillText('KM/H',96,117);map.needsUpdate=true;last=value;
  }
  paintInstruments(0);
  return {kind:'pelican',v,group,chassis,color,spinners,steerPivots:[fork],pads,
    pedal,paintInstruments,pose,resetPose(){Object.assign(pose,cyclePose());pedal(0,0,0);},
    driverParts:[rider,...arms.flatMap(a=>[a.upper,a.elbow])],interior:[],helmet:new T.Group(),smokeAcc:0,
    exhaustV3:new T.Vector3(...v.exhaust),turnWheel(){},
    repaint(value){paint.color.setHex(value);this.color=value;},
    setBrakeLights(on){lamp.color.setHex(on?0xff5765:0xc9132a);}};
}
