import { tireEffect } from './simcade-tire-effects.mjs';
import * as T from 'three';
import { paintTexture, seeded } from '../shared/art.js';

// Each quad has its own UVs and opacity. Tire strips share exact edge
// positions, while dust cards face the camera and turn as they expand.
function quads(scene,map,count){
  const geo=new T.BufferGeometry(),indices=[];
  function attribute(name,n){
    const attr=new T.BufferAttribute(new Float32Array(count*4*n),n);
    geo.setAttribute(name,attr.setUsage(T.DynamicDrawUsage));
    return attr;
  }
  const position=attribute('position',3),uv=attribute('uv',2),color=attribute('color',4);
  for(let i=0;i<count*4;i+=4){
    indices.push(i,i+1,i+2,i,i+2,i+3);
    uv.setXY(i,0,0);uv.setXY(i+1,1,0);uv.setXY(i+2,1,1);uv.setXY(i+3,0,1);
  }
  geo.setIndex(indices);
  geo.setDrawRange(0,0);
  const material=new T.MeshBasicMaterial({map,transparent:true,vertexColors:true,
    side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  scene.add(mesh);
  return {position,uv,color,mesh,draw(n){
    position.needsUpdate=color.needsUpdate=true;
    geo.setDrawRange(0,6*n);
  }};
}

function grooves(random,snow){
  const map=paintTexture(128,(c,n)=>{
    const edge=c.createLinearGradient(0,0,n,0);
    for(const [x,color] of [[0,'#a7612600'],[.13,'#edc48b77'],[.22,'#57321cdc'],
        [.44,'#44241296'],[.68,'#422617ac'],[.83,'#31190ee5'],[.9,'#cc975984'],[1,'#b4813400']]){
      edge.addColorStop(x,snow?'#486c94'+color.slice(-2):color);
    }
    c.fillStyle=edge;c.fillRect(0,0,n,n);
    c.globalCompositeOperation='destination-out';
    for(let j=0;j<750;j++){
      c.fillStyle='rgba(0,0,0,'+random()*.59+')';
      c.fillRect(random()*n,random()*n,1+random()*5,1+random()*12);
    }
    c.strokeStyle='#0004';c.lineWidth=4;
    for(let y=-16;y<n;y+=16){
      c.beginPath();c.moveTo(26,y);c.lineTo(63,y+10);c.lineTo(101,y);c.stroke();
    }
  });
  map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}

function dustTexture(random){
  return paintTexture(128,(c,n)=>{
    // Cluster soft lobes at different scales for a ragged outer edge.
    for(let i=0;i<250;i++){
      const a=random()*Math.PI*2,d=Math.sqrt(random())*46;
      const x=64+Math.sin(a)*d,y=64+Math.cos(a)*d;
      const radius=(61-d)*(.18+.68*random());
      const grad=c.createRadialGradient(x,y,0,x,y,radius);
      grad.addColorStop(0,'rgba(255,255,255,'+(.1+.28*random())+')');
      grad.addColorStop(1,'#ffffff00');
      c.fillStyle=grad;c.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
  });
}

export function gravelMarks(scene,track,mesa,asphalt=false,snow=false,rain=false,nearFade=false){
  const random=seeded(86),capacity=960;
  const strip=quads(scene,grooves(random,snow),capacity);
  if(asphalt)strip.mesh.material.color.setHex(0x242733);
  strip.mesh.material.polygonOffset=true;
  strip.mesh.material.polygonOffsetFactor=-1;
  const history=Array.from({length:capacity},()=>({}));
  const tires=[-1,1].map(side=>({side,point:new T.Vector3(),v:0,active:false,carry:0}));
  const sdkTires=new Map();
  const sdkStats={smoke:0,snow:0,gravel:0,spray:0,marks:0};
  const effectColors={smoke:new T.Color(0xd1d8e1),snow:new T.Color(0xe8f6ff),
    gravel:new T.Color(0xc29b72),spray:new T.Color(0xc5dafa)};
  const maxDust=360;
  const clouds=quads(scene,dustTexture(random),maxDust);
  // Soften the bottom of each plume where it intersects the road.
  const height=new T.BufferAttribute(new Float32Array(maxDust*4),1);
  clouds.mesh.geometry.setAttribute('heightAboveRoad',height);
  clouds.mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float heightAboveRoad; varying float altitude;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n altitude=heightAboveRoad;');
    shader.fragmentShader='varying float altitude;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n diffuseColor.a*=smoothstep(0.,.32,altitude);');
  };
  if(nearFade){
    const setup=clouds.mesh.material.onBeforeCompile;
    clouds.mesh.material.onBeforeCompile=shader=>{
      setup(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        'diffuseColor.a*=smoothstep(2.46,5.95,1.0/gl_FragCoord.w);\n#include <opaque_fragment>');
    };
  }
  clouds.mesh.layers.set(1);
  clouds.mesh.renderOrder=2;
  const gravel=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshLambertMaterial(),190);
  gravel.count=0;gravel.frustumCulled=false;gravel.layers.set(1);scene.add(gravel);
  const stoneColor=new T.Color();
  const dust=[],stones=[],stamp=new T.Object3D(),point=new T.Vector3();
  const right=new T.Vector3(),up=new T.Vector3();
  const tint=new T.Color(rain?0xc5dafa:snow?0xe8f6ff:asphalt?0xd1d8e1:mesa?0xd78b5d:0xc29b72);
  let head=0,size=0,time=0,dirty=false;

  function lay(tire,length,width,opacity){
    const {point:last,v}=tire;
    const rx=(last.z-point.z)*width/length,rz=(point.x-last.x)*width/length;
    const end=v+length/.65;
    if(tire.active){
      const k=head*4,{position,uv}=strip;
      position.setXYZ(k,last.x-tire.rx,last.y,last.z-tire.rz);
      position.setXYZ(k+1,last.x+tire.rx,last.y,last.z+tire.rz);
      position.setXYZ(k+2,point.x+rx,point.y,point.z+rz);
      position.setXYZ(k+3,point.x-rx,point.y,point.z-rz);
      uv.setXY(k,0,v);uv.setXY(k+1,1,v);uv.setXY(k+2,1,end);uv.setXY(k+3,0,end);
      Object.assign(history[head],{born:time,start:tire.opacity,end:opacity});
      head=(head+1)%capacity;size=Math.min(size+1,capacity);dirty=true;
    }
    tire.active=true;tire.rx=rx;tire.rz=rz;tire.opacity=opacity;tire.v=end;
    last.copy(point);
  }

  function spray(p,tire,dt,force,sin,cos){
    tire.carry+=dt*force*(58+3.4*p.speed);
    while(tire.carry>=1){
      tire.carry--;
      const rock=!rain && !asphalt && random()<.55;
      const lateral=-p.speed*Math.sin(p.drift)-p.skid.rate*p.car.v.wheelRZ;
      const vx=lateral*(.12+random()*.29)+tire.side*(random()*3+.7);
      const vz=1.3+random()*p.speed*(rock?.28:.10);
      const particle={x:point.x,z:point.z,y:point.y+.07,floor:point.y,
        dx:cos*vx+sin*vz,dz:cos*vz-sin*vx,dy:rock?1+random()*3:.77+random()*1.25,
        life:rock?.48+random()*.32:.76+random()*.66,age:0,angle:random()*6.28,
        radius:rock?.01+random()*.029:.25+random()*.31,shade:.55+random()*.85,force};
      if(rock && stones.length<190)stones.push(particle);
      if(!rock && dust.length<maxDust)dust.push(particle);
    }
  }

  // A light plume behind rolling tires blends into the heavier spray
  // when the player slides. Avoid spending particles on distant rivals.
  function rolling(p,dt,intensity,rival=false){
    if((asphalt&&!rain) || p.motion.air || p.speed<3 || intensity<=0)return;
    const {wheelX,wheelRZ}=p.car.v;
    const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
    if(rain){
      // Lay down mist along the distance travelled since the previous step.
      // The two tires should leave continuous trails even at racing speed.
      const gap=rival?1.6:.32;
      const travel=Math.min(3,p.speed*dt);
      p.mist=(p.mist||0)+travel;
      while(p.mist>=gap){
        p.mist-=gap;
        if(dust.length+2>maxDust)continue;
        for(const side of [-1,1]){
          const x=wheelX*side+(random()-.5)*.13,z=wheelRZ+.29+p.mist;
          const floor=p.pos.y-z*track.tan[p.idx].y;
          dust.push({x:p.pos.x+cos*x+sin*z,z:p.pos.z-sin*x+cos*z,y:floor+.1,floor,
            dx:cos*side*.79+sin*3,dz:cos*3-sin*side*.79,dy:1.6+random()*1.8,
            age:0,life:.43+random()*.16,angle:random()*6.28,radius:.23+random()*.17,
            shade:.66+random()*.34,force:rival?.15:.07});
        }
      }
      return;
    }
    p.dust=(p.dust||0)+dt*Math.min(31,p.speed*.94)*intensity;
    while(p.dust>=1){
      p.dust--;
      if(dust.length>=maxDust)continue;
      const x=(random()>.5?1:-1)*wheelX,z=wheelRZ+.19;
      const floor=p.pos.y-z*track.tan[p.idx].y;
      dust.push({x:p.pos.x+cos*x+sin*z,z:p.pos.z-sin*x+cos*z,y:floor+.17,floor,
        dx:(random()-.5)*2+(nearFade?cos*x*2:0),dz:(random()-.5)*2-(nearFade?sin*x*2:0),
        dy:(.76+random()*.92)*(nearFade?.49:1),age:0,
        life:(.68+random()*.48)*(nearFade?.77:1),angle:random()*6.28,radius:(.31+random()*.17)*(nearFade?.71:1),
        shade:.8+random()*.44,force:.05});
    }
  }

  function advance(list,dt,rock){
    for(let i=list.length-1;i>=0;i--){
      const a=list[i];
      a.age+=dt;
      if(a.age>=a.life){list.splice(i,1);continue;}
      a.x+=a.dx*dt;a.z+=a.dz*dt;a.y+=a.dy*dt;
      if(rock){
        a.dy-=12*dt;
        if(a.y<a.floor){a.y=a.floor;a.dy*=-.35;a.dx*=.68;a.dz*=.68;}
      }else{
        a.dx*=Math.exp(-2*dt);a.dz*=Math.exp(-2*dt);
      }
    }
  }

  function updateSdk(telemetry,p,dt,rivals){
    time+=dt;
    advance(dust,dt,false);advance(stones,dt,true);
    for(const rival of rivals){
      if(rival.pos.distanceToSquared(p.pos)<145**2)rolling(rival,dt,1,true);
    }
    const speed=telemetry?.chassis.speedMps??0;
    const velocity=telemetry?.chassis.linearVelocity;
    if(!telemetry){for(const tire of sdkTires.values()){tire.active=false;tire.carry=0;}return;}
    for(const wheel of telemetry.wheels){
      if(!sdkTires.has(wheel.id))sdkTires.set(wheel.id,{point:new T.Vector3(),v:0,active:false,carry:0});
      const tire=sdkTires.get(wheel.id),effect=tireEffect(wheel,speed);
      if(!effect){tire.active=false;tire.carry=0;continue;}
      point.copy(wheel.contactPoint);point.y+=.022;
      if(tire.kind!==effect.kind){tire.active=false;tire.carry=0;tire.kind=effect.kind;}
      tire.carry+=dt*effect.intensity*(24+Math.min(90,speed*2.4));
      while(tire.carry>=1){
        tire.carry--;
        const rock=(effect.kind==='gravel'||effect.kind==='snow')&&random()<.35;
        const list=rock?stones:dust;
        if(list.length>=(rock?190:maxDust))continue;
        list.push({x:point.x,y:point.y+.09,z:point.z,floor:point.y,
          dx:-velocity.x*.16+(random()-.5)*2,dz:-velocity.z*.16+(random()-.5)*2,
          dy:rock?1+random()*3:.7+random()*1.5,age:0,life:rock?.55:.9+random()*.35,
          angle:random()*6.28,radius:rock?.02+random()*.03:.25+random()*.25,
          shade:.6+random()*.6,force:effect.intensity,kind:effect.kind});
        sdkStats[effect.kind]++;
      }
      if(!effect.mark){tire.active=false;continue;}
      const distance=point.distanceTo(tire.point);
      if(distance<.22)continue;
      if(distance>4)tire.active=false;
      if(tire.active)sdkStats.marks++;
      lay(tire,distance,.12+effect.slip*.08,.15+effect.slip*.65);
    }
  }

  return {
    updateSdk,
    landSdk(telemetry,force){
      for(const wheel of telemetry.wheels){
        const effect=tireEffect(wheel,telemetry.chassis.speedMps);
        if(!effect)continue;
        const point=wheel.contactPoint;
        const count=Math.min(8,Math.ceil(force));
        for(let i=0;i<count&&dust.length<maxDust;i++){
          dust.push({x:point.x,z:point.z,y:point.y+.08,floor:point.y,
            dx:(random()-.5)*force,dz:(random()-.5)*force,dy:.6+random()*1.4,
            age:0,life:.45+random()*.35,angle:random()*6.28,radius:.2+random()*.2,
            shade:.7+random()*.35,force:Math.min(1,force*.15),kind:effect.kind});
          sdkStats[effect.kind]++;
        }
      }
    },
    get sdkStats(){return {...sdkStats};},
    clear(){
      time=head=size=dust.length=stones.length=gravel.count=0;
      strip.draw(0);clouds.draw(0);
      for(const tire of tires){tire.active=false;tire.carry=tire.v=0;}
      sdkTires.clear();for(const key of Object.keys(sdkStats))sdkStats[key]=0;
    },
    land(p,force){
      if(force>1)rolling(p,.34,Math.min(2,force*.24));
    },
    update(p,dt,rivals){
      time+=dt;
      advance(dust,dt,false);advance(stones,dt,true);
      const slip=Math.abs(p.drift);
      rolling(p,dt,1-Math.min(1,slip*5));
      for(const rival of rivals){
        if(rival.pos.distanceToSquared(p.pos)<145**2)rolling(rival,dt,1,true);
      }
      if(p.motion.air || slip<.035 || p.scraping){
        for(const tire of tires)tire.active=false;
        return;
      }
      const {wheelX,wheelRZ}=p.car.v;
      const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
      const tangent=track.tan[p.idx],center=track.pos[p.idx];
      for(const tire of tires){
        const x=tire.side*wheelX;
        point.set(p.pos.x+cos*x+sin*wheelRZ,0,p.pos.z-sin*x+cos*wheelRZ);
        const along=(point.x-center.x)*tangent.x+(point.z-center.z)*tangent.z;
        point.y=center.y+along*tangent.y+.022;
        const load=1-.18*tire.side*Math.sign(p.drift);
        const force=Math.min(1,(slip*1.48+p.skid.lock*.28)*load);
        spray(p,tire,dt,force,sin,cos);
        const distance=point.distanceTo(tire.point);
        if(distance<.22)continue;
        if(distance>4)tire.active=false;
        lay(tire,distance,.145+force*.104,force*.8);
      }
    },
    render(camera){
      if(size){
        for(let i=0;i<size;i++){
          const segment=history[i];
          const fade=T.MathUtils.clamp((8-time+segment.born)/3,0,1);
          for(let j=0;j<4;j++)strip.color.setXYZW(i*4+j,1,1,1,fade*(j<2?segment.start:segment.end));
        }
        if(dirty){strip.uv.needsUpdate=true;strip.draw(size);dirty=false;}
        else strip.color.needsUpdate=true;
        if(time-history[(head+capacity-1)%capacity].born>8){size=head=0;strip.draw(0);}
      }
      right.set(1,0,0).applyQuaternion(camera.quaternion);
      up.set(0,1,0).applyQuaternion(camera.quaternion);
      dust.forEach((a,i)=>{
        const t=a.age/a.life,r=a.radius+(a.kind ? .82 : nearFade ? 1.09 : 1.52)*Math.sqrt(t);
        const angle=a.angle+t*Math.sin(a.angle)*1.9;
        const c=Math.cos(angle)*r,s=Math.sin(angle)*r;
        const alpha=(1-t)**2*(a.kind ? (a.kind==='spray' ? a.force*.28 : .055+.13*a.force) : rain ? a.force*.81 : .17+.22*a.force);
        for(let j=0;j<4;j++){
          const u=j===0||j===3?-1:1,v=j<2?-1:1;
          point.set(a.x,a.y,a.z).addScaledVector(right,c*u-s*v).addScaledVector(up,s*u+c*v);
          height.setX(i*4+j,point.y-a.floor);
          clouds.position.setXYZ(i*4+j,point.x,point.y,point.z);
          const color=effectColors[a.kind]??tint;
          clouds.color.setXYZW(i*4+j,color.r*a.shade,color.g*a.shade,color.b*a.shade,alpha);
        }
      });
      height.needsUpdate=true;
      clouds.draw(dust.length);
      gravel.count=stones.length;
      stones.forEach((a,i)=>{
        const r=a.radius*Math.min(1,(a.life-a.age)*7);
        stamp.position.set(a.x,a.y,a.z);stamp.scale.set(r,.59*r,.86*r);
        stamp.rotation.set(a.angle+a.age*16,0,a.age*24);
        stamp.updateMatrix();gravel.setMatrixAt(i,stamp.matrix);
        gravel.setColorAt(i,stoneColor.setHex(a.kind?(a.kind==='snow'?0xf6fdff:0x795231):snow?0xf6fdff:0x795231).multiplyScalar(a.shade));
      });
      if(gravel.count)gravel.instanceMatrix.needsUpdate=gravel.instanceColor.needsUpdate=true;
    }
  };
}
