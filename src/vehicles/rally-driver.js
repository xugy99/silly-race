import * as T from 'three';
import {canvas,glove} from './cockpit-parts.js';

const smooth=T.MathUtils.smoothstep;

function gloveBack(m,polo){
  const {ctx:c,map}=canvas(768,576);
  c.translate(384,256);c.scale(3,3);
  c.fillStyle='#29292f';c.fillRect(-128,-86,256,192);
  const panel=new Path2D('M-34 -74 Q-44 -28 -25 27 L-30 99 H33 Q19 47 35 -6 L41 -74Z');
  c.fillStyle=polo?'#0573ba':'#298c45';c.fill(panel);
  function line(path,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path));
  }
  line('M-44 -52 L-24 12 -22 24 -27 48 M42 -46 L28 5 27 21 34 54','#ede8df',3);
  line('M-17 -49 L-28 -13 -20 1 -3 -36 H24','#16242e',6);
  line('M-59 53 Q-12 46 45 51','#18191e',24);
  line('M-40 46 Q-12 40 34 45','#d2d1cb',1.6);
  for(const path of ['M-28 -65 Q-40 -26 -20 19 L-26 98','M36 -57 Q17 11 30 35 L34 94',
    'M-51 -42 Q-5 -29 46 -43','M-49 29 Q-9 35 48 28','M-51 65 Q-7 58 47 63']){
    line(path,'#14202a',2.2);c.setLineDash([1.7,1]);line(path,'#dadce2',.82);c.setLineDash([]);
  }
  const back=m.paint(0xffffff,.82,0);
  back.map=map;back.normalMap=m.nap.normalMap.clone();
  back.normalMap.repeat.set(3,2);back.normalScale.setScalar(.62);
  return back;
}

// Shape the inside of the glove around the cylinder. The knuckles and
// wrist keep their size while the palm closes from rim to lever diameter.
function fitPalm({skin,fingers,thumbParts},paddle){
  const g=skin.geometry,p=g.attributes.position;
  // Tuck the loose end under the wrist binding at full steering lock.
  for(let i=0;i<p.count;i++){
    const t=smooth(p.getY(i),-94,-76);
    if(t<1)p.setXYZ(i,39+(p.getX(i)-39)*t,-80+(p.getY(i)+80)*t,71+(p.getZ(i)-71)*t);
  }
  const closed=p.clone();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    const pad=smooth(p.getY(i),-48,-18)*(1-smooth(Math.abs(x),8,32));
    const inside=(1-smooth(z,10,42))*pad;
    p.setZ(i,z+inside*(18-z));
    const contact=Math.sqrt(Math.max(0,11.95**2-x*x));
    closed.setZ(i,Math.max(contact,z+inside*(12-z)));
  }
  g.computeVertexNormals();
  g.morphAttributes.position=[closed];skin.updateMorphTargets();
  thumbParts[0].name='Rally thumb';
  skin.name='Rally palm';
  for(const [i,finger] of fingers.entries()){
    finger.name='Rally finger '+i;
    const y=43-i*21;
    // First knuckle, outside edge, far side, then curled fingertip.
    const curve=new T.CatmullRomCurve3([[20,20],[28,6],[24,-15],[6,-28],[-16,-23],[-27,-7],[-28,1]]
      .map(([x,z],j)=>new T.Vector3(x,j?0:-5,z)));
    finger.geometry=new T.TubeGeometry(curve,24,10.5,12);
    const {position,uv}=finger.geometry.attributes;
    const center=new T.Vector3(),point=new T.Vector3(),shades=[];
    for(let j=0;j<position.count;j++){
      const t=uv.getX(j),v=uv.getY(j);
      curve.getPointAt(t,center);
      const tip=smooth(t,.87,1);
      point.fromBufferAttribute(position,j).sub(center).multiplyScalar(1-tip).add(center);
      position.setXYZ(j,point.x,point.y,point.z);
      const shade=.93-.32*Math.abs((point.y-center.y)/10.5)**3-.18*tip;
      shades.push(shade,shade,shade);
      uv.setXY(j,t*1.4,v);
    }
    finger.geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    finger.geometry.computeVertexNormals();
    finger.geometry.translate(-20,5,-20);
    finger.position.set(20,y-5,20);
    if(i===0&&paddle){
      // Rest the index finger on the back face of the blade. Curl it
      // with the pull, then use the normal closed grip on the lever.
      const shapes=[0,.2].map(angle=>{
        const path=new T.CatmullRomCurve3([[20,20],[28,5],[24,-23],[8,-50],[-16,-61],[-32,-61.5],[-47,-61.5]]
          .map(([x,z],j)=>new T.Vector3(x,j?0:-5,z)));
        const shape=new T.TubeGeometry(path,24,10.5,12);
        const {position:p,uv}=shape.attributes;
        for(let j=0;j<p.count;j++){
          const t=uv.getX(j);
          path.getPointAt(t,center);
          point.fromBufferAttribute(p,j).lerp(center,smooth(t,.87,1));
          point.z+=smooth(t,.22,.72)*((157+point.x-53)*Math.tan(angle)-7*(1/Math.cos(angle)-1));
          p.setXYZ(j,point.x,point.y,point.z);
        }
        shape.translate(-20,5,-20);
        shape.computeVertexNormals();
        return shape.attributes;
      });
      for(const key of ['position','normal'])finger.geometry.morphAttributes[key]=shapes.map(s=>s[key]);
      finger.updateMorphTargets();
    }
  }
  return (curl,open,rest=1)=>{
    if(paddle){
      const pull=Math.abs(paddle.rotation.y)/.2;
      fingers[0].morphTargetInfluences[0]=rest*(1-pull);
      fingers[0].morphTargetInfluences[1]=rest*pull;
    }
    skin.morphTargetInfluences[0]=curl;
    for(const finger of fingers){
      const scale=1-.315*curl;
      finger.scale.set(scale,1,scale);
      finger.position.x=20*scale;finger.position.z=20*scale;
      finger.rotation.y=-.95*open;
    }
    for(const part of thumbParts){
      part.position.x=6+curl*7-9*open;
      part.rotation.z=.15*open;
    }
  };
}

export function rallyDriver(root,wheel,{brake,shifter,paddles},materials,car){
  const hands=new T.Group();
  hands.visible=false;
  root.add(hands);car.interior.push(hands);
  const m={...materials,cloth:materials.paint(0x383940,.85,0,materials.nap,.5),
    trim:materials.paint(0x202127,.8,0,materials.nap,.42)};
  const back=gloveBack(m,!!paddles),thumb=m.paint(paddles?0x16548d:0x216134,.82,0,m.nap,.53);
  const pad=m.paint(0x39363b,.79,0,m.nap,.42);
  pad.vertexColors=true;
  const arms=[-1,1].map(side=>{
    const arm=glove(hands,side,m,back,thumb);
    for(const finger of arm.fingers)finger.material=pad;
    const pose=fitPalm(arm,paddles?.[side<0?0:1]);pose(0,0);
    return {...arm,pose,side,elbow:new T.Vector3(car.v.seatX*1000+side*240,610,240)};
  });
  const up=new T.Vector3(0,1,0),target=new T.Vector3(),delta=new T.Vector3(),orientation=new T.Quaternion();
  // Grip centres are local to the two lever pivots in millimetres.
  function handle(pivot,yaw){
    return {pivot,center:new T.Vector3(0,pivot.userData.gripHeight,0),
      rotation:new T.Quaternion().setFromAxisAngle(up,yaw)};
  }
  const handbrake=handle(brake,.89),gearstick=shifter&&handle(shifter,.6);
  let reach=0,tension=0,shifting=0,shiftTime=0,previousShift=false,active=null;
  let brakeRequested=false;
  const stats={kind:"yoke",wheelAngle:0,hands:[]},rimTarget=new T.Vector3();car.group.userData.steeringGrip=stats;
  return (angle,shift=0,held=false,dt=0)=>{
    wheel.rotation.z=angle*.86;wheel.updateMatrix();stats.wheelAngle=wheel.rotation.z;
    if(!dt){
      reach=tension=shifting=shiftTime=0;previousShift=false;active=null;brakeRequested=false;
    }
    // A gear change may only be signalled for a few frames. Finish its
    // stroke, unless a brake request takes priority.
    // Keep a short tap visible, even during the return from a shift.
    if(held)brakeRequested=true;
    if(shifter&&shift&&!previousShift&&!brakeRequested&&!active){shifting=Math.sign(shift);shiftTime=.32;}
    previousShift=!!shift;
    if(brakeRequested)shiftTime=0;
    if(!active)active=brakeRequested?handbrake:shiftTime>0?gearstick:null;
    if(active){
      const braking=active===handbrake;
      if(braking&&tension===1&&!held)brakeRequested=false;
      const requested=braking?brakeRequested:shiftTime>0;
      if(requested){
        if(reach<1)reach=Math.min(1,reach+dt/(braking?.135:.1));
        else tension=Math.min(1,tension+dt/(braking?.115:.065));
      }else if(tension>0)tension=Math.max(0,tension-dt/.085);
      else{
        reach=Math.max(0,reach-dt/(braking?.15:.105));
        if(!reach)active=null;
      }
      shiftTime=Math.max(0,shiftTime-dt);
    }
    const weight=smooth(reach,0,1),stroke=smooth(tension,0,1);
    // An automatic upshift can happen while the right glove is moving
    // to or from the brake. Only squeeze a paddle with a hand on the rim.
    if(paddles)for(const paddle of paddles){
      const side=paddle.userData.side;
      const squeeze=side>0&&reach>0?0:Math.max(0,shift*side);
      paddle.rotation.y=-side*.2*squeeze;
    }
    brake.rotation.x=active===handbrake?.185*stroke:0;
    if(shifter)shifter.rotation.x=active===gearstick?.094*shifting*stroke:0;
    if(active){
      active.pivot.updateMatrix();
      target.copy(active.center).applyMatrix4(active.pivot.matrix);
      orientation.multiplyQuaternions(active.pivot.quaternion,active.rotation);
    }
    for(const {side,grip,sleeve,wrist,pose,elbow} of arms){
      rimTarget.set(side*157,0,0).applyMatrix4(wheel.matrix);grip.position.copy(rimTarget);
      grip.quaternion.copy(wheel.quaternion);
      if(side>0){
        const lift=4*weight*(1-weight);
        if(active){
          grip.position.lerp(target,weight);
          grip.position.y+=lift*63;
          grip.position.z+=lift*85;
          grip.quaternion.slerp(orientation,weight);
        }
        pose(smooth(reach,.65,1),lift,1-smooth(reach,0,.24));
      }else if(paddles)pose(0,0);
      stats.hands[side<0?0:1]={side,angle:wheel.rotation.z,release:side>0?weight:0,rimError:grip.position.distanceTo(rimTarget)/1000};
      grip.updateMatrix();
      sleeve.position.copy(wrist).applyMatrix4(grip.matrix);
      delta.subVectors(elbow,sleeve.position);
      sleeve.position.addScaledVector(delta,.5);
      sleeve.scale.y=delta.length();
      sleeve.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  };
}
