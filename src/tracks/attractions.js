import * as T from 'three';
import { scatter, seeded, paintTexture } from '../shared/art.js';
import {bankHeight} from './event-detail.js';

const tau=2*Math.PI;
const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,18,13),stone=new T.DodecahedronGeometry(1,0);
const cylinder=new T.CylinderGeometry(1,1,1,16),cone=new T.ConeGeometry(1,1,12);
const paints=new Map();
function material(color,lit=false){
  const key=color+(lit?16777216:0);
  if(!paints.has(key))paints.set(key,lit?new T.MeshBasicMaterial({color,toneMapped:false}):new T.MeshStandardMaterial({color,roughness:.68}));
  return paints.get(key);
}
function place(parent,part,x,y,z){
  part.position.set(x,y,z);parent.add(part);return part;
}
const group=(p,x=0,y=0,z=0)=>place(p,new T.Group(),x,y,z);
function shape(parent,geo,color,x,y,z,w,h,d,lit=false){
  const m=place(parent,new T.Mesh(geo,material(color,lit)),x,y,z);
  m.scale.set(w,h,d);return m;
}
const oval=(root,...args)=>shape(root,sphere,...args);
const block=(root,...args)=>shape(root,cube,...args);
const post=(root,...args)=>shape(root,cylinder,...args);
function at(track,i,x,y,w,h,d,color,angle=0){
  const p=track.pos[i],r=track.right[i];
  return [p.x+x*r.x,p.y+y,p.z+x*r.z,w,h,d,track.yaw[i]+angle,color];
}

// A sparring match on the headland. Both fighters face local +X.
// Hinged shoulders, elbows, counterweight tails and torsos use one clock.
function headlandDuel(scene,x,z,scale){
  const stage=group(scene,x,0,z);
  stage.scale.setScalar(scale);
  shape(stage,new T.CylinderGeometry(36,47,9,23),0x454357,0,3,0,1,1,1);
  post(stage,0xcb6a3d,0,7.57,0,35,.35,35);
  post(stage,0x302d38,0,7.79,0,34,.22,34);
  stage.position.y-=1;
  const fighters=[];
  for(const dir of [-1,1]){
    const ape=dir<0,base=ape?0x41517c:0x76372d,plate=ape?0x7789af:0xad4928;
    const glow=ape?0x65eeff:0xffaa26;
    const root=group(stage,-dir*15,8,0);root.scale.x=dir;
    const torso=group(root,0,10,0);
    const rock=(p,c,x,y,z,w,h,d)=>shape(p,stone,c,x,y,z,w,h,d);
    for(const s of [-1,1]){
      rock(root,base,s*2,6.4,s*3.5,3.9,6.9,3.1).rotation.z=s*.22;
      rock(root,plate,s*2+1.7,1.8,s*3.5,5,2.15,3.3);
      for(let j=-1;j<=1;j++)rock(root,0xffdfac,s*2+5.4,1.35,s*3.5+j*1.65,1.5,.89,.85);
    }
    rock(torso,base,-1,4,0,6.8,8,7.3);
    rock(torso,base,0,11,0,7.9,8.6,ape?11:8.9);
    for(let j=0;j<4;j++)rock(torso,plate,5.7,4+j*2.95,0,2.5,2,4+j*.63);
    const head=group(torso,3.6,17.7,0);
    rock(head,base,0,1,0,6,6.35,6);
    rock(head,plate,ape?3.5:5.6,-.8,0,ape?3.2:5.9,2.65,4.45);
    rock(head,0x201827,ape?5.3:7.4,-1.84,0,ape?2.1:4.3,.81,4.04);
    rock(head,plate,ape?4:6,-2.84,0,ape?3.1:5.2,1.28,3.9);
    const arms=[];
    for(const s of [-1,1]){
      oval(head,glow,4,2,s*3.8,1.48,.68,1.04,true);
      rock(head,0x232137,3.49,3.11,s*3.5,2.81,1,1.96).rotation.z=-.21;
      oval(head,0x2c2035,ape?6.14:10,0,s*1.35,1.04,.69,.63);
      if(ape)rock(head,plate,-.58,.53,5.76*s,1.77,2.12,1.13);
      else{
        const horn=shape(head,cone,0xffdda5,-1.85,6.7,s*3,1.9,9,1.85);
        horn.rotation.z=.76;horn.rotation.x=s*.26;
        for(let i=0;i<4;i++)shape(head,cone,0xffedc4,5.2+1.57*i,-1.92,s*3.5,.5,1.69,.51).rotation.z=Math.PI;
      }
      const arm=group(torso,1,11.6,s*7.4);
      rock(arm,plate,.42,0,0,4.4,4.71,4.23);
      rock(arm,base,3.9,0,0,5.4,3.3,3.36);
      const fore=group(arm,7.1,0,0);
      rock(fore,plate,3.22,0,0,4,ape?4:3.1,3.37);
      post(fore,glow,4.57,0,0,3.66,.59,3.66,true).rotation.z=1.57;
      rock(fore,base,6.79,0,0,3.51,3.85,3.77);
      for(let j=-1;j<=1;j++)rock(fore,plate,9,j*1.9,0,1.78,1.37,2.81);
      arms.push({arm,fore,s});
    }
    const tail=group(torso,-4,1,0);
    if(!ape){
      for(let j=0;j<9;j++){
        const r=3.9-j*.34;
        rock(tail,base,-j*2.4,-Math.sin(.38*j)*4.8,0,r*1.19,r,r);
        rock(tail,0xff7a24,-j*2.4,r-Math.sin(.38*j)*4.8,0,r*.55,r*.73,r*.52);
      }
      for(let j=0;j<6;j++)rock(torso,0xff7625,-6.1,4+j*2.55,0,2.44,1.64,2.43);
    }else for(let j=-2;j<=2;j++)rock(head,plate,-1,6.29-Math.abs(j)*.62,j*1.53,1.7,1.72,1.19);
    fighters.push({torso,arms,head,tail,dir});
  }
  const burst=group(stage,0,23,0);
  for(let i=0;i<12;i++){
    const ray=group(burst);ray.rotation.z=i*tau/12;
    shape(ray,cone,i%2?0xffdd5b:0xfff6d5,0,6,0,1.1,i%2?9:6,1.2,true);
  }
  return t=>{
    const phase=t*3.26,hit=Math.sin(phase);
    for(const {torso,head,arms,tail,dir} of fighters){
      const strike=Math.max(0,dir*hit)**4,recoil=Math.max(0,-dir*Math.sin(phase-.42))**5;
      torso.rotation.z=.35*recoil-.2*strike+.043*Math.cos(phase*2);
      torso.position.y=10+.59*Math.cos(phase*2);head.rotation.z=-.36*recoil+.19*strike;
      torso.rotation.y=dir*.18*hit;
      tail.rotation.y=.52*Math.sin(phase*.58);
      for(const {arm,fore,s} of arms){
        const reach=s===1?strike:recoil*.53;
        arm.rotation.z=-1.19+reach*1.28;
        arm.rotation.y=s*reach*.39;
        fore.rotation.z=1.71-1.41*reach;
      }
    }
    burst.position.x=hit*5.7;burst.rotation.z=t*1.6;
    burst.scale.setScalar(Math.max(.001,(Math.abs(hit)-.917)*11));
  };
}

function coastline(scene,track,clear,animations){
  const random=seeded(261);
  // The main straight follows the western sea wall.
  const water=new T.Mesh(new T.PlaneGeometry(1300,2000),new T.MeshStandardMaterial({color:0x2388a1,metalness:.3,roughness:.31}));
  water.rotation.x=-Math.PI/2;place(scene,water,-668,.11,-120);
  const foam=[],ripples=[];
  for(let j=0;j<1000;j++)ripples.push([-17-random()*370,.14,-800+random()*1310,random()*2+.2,.023,random()*10+1,random()*.35,random()<.67?0x3b99ac:0x80cecf]);
  for(let j=0;j<340;j++){
    const x=-19-random()*4,z=-530+j*2;
    if(clear(x,z,12))foam.push([x,.2,z,1.15+random()*2,1+random()*1.4,2.9,random()*6,0x596675]);
  }
  scatter(scene,stone,material(0xffffff),foam);
  scatter(scene,cube,material(0xffffff,true),ripples,false);
  for(const i of [15,31,52,97,136,174,214,248,302,375,408,446,527,583,612,645,692]){
    const [x,,z]=at(track,i,-43,0);
    if(!clear(x,z,26))continue;
    const base=group(scene,x,0,z);base.rotation.y=track.yaw[i]+.45;
    shape(base,new T.CylinderGeometry(.63,1.7,49,16),0xf5ece2,0,24,0,1,1,1);
    oval(base,0xfffefa,0,47.9,0,1.62,1.63,3.7);
    const hub=group(base,0,48,3.36);
    for(let j=0;j<3;j++){
      const blade=group(hub);blade.rotation.z=j*tau/3;
      shape(blade,new T.CylinderGeometry(.25,1.16,20,8),0xfffbf0,0,10,0,1,1,.36);
      block(blade,0xfe4914,0,19.7,0,.56,1.98,.37);
    }
    animations.push(t=>hub.rotation.z=t*.98+i);
  }
  for(const [x,z] of [[-92,-227],[-105,113]]){
    const tower=group(scene,x,0,z);
    post(tower,0x685961,0,1,0,13,3,13);
    for(let j=0;j<6;j++)shape(tower,new T.CylinderGeometry(5-j*.45,5.45-j*.45,5,24),j%2?0xca3927:0xfff4d4,0,4+j*5,0,1,1,1);
    post(tower,0x1d2633,0,31,0,4,.9,4);
    post(tower,0xffde8d,0,33,0,2.34,3.42,2.34,true);
    shape(tower,cone,0xc2352e,0,36,0,4,3.14,4);
  }
  animations.push(headlandDuel(scene,6,-506,1.65));
}

export function attractions(scene,track,key,width,clear,low){
  const animations=[];
  if(key==='cape'){coastline(scene,track,clear,animations);palms(scene,track,clear);}
  if(key==='blossom')festival(scene,track,width,clear,animations,low);
  if(key==='orbit')launchSite(scene,track,clear,animations);
  if(key==='lake'||key==='forest'||key==='alpine'||key==='blossom')balloons(scene,track,animations);
  if(key==='city'||key==='neon'||key==='orbit'||key==='mesa')saucer(scene,track,animations);
  return time=>{for(const animate of animations)animate(time)};
}

function balloons(scene,track,animations){
  const fabric=paintTexture(256,(c,n)=>{
    for(let j=0;j<16;j++){
      c.fillStyle=['#ff5a31','#ffce48','#fff5cb','#237fa2'][j%4];
      c.fillRect(j*16,0,16,n);
      c.fillStyle='#35121a40';c.fillRect(j*16,0,2,n);
    }
    c.fillStyle='#fff3cb';c.fillRect(0,99,n,9);c.fillRect(0,141,n,9);
  });
  const mat=new T.MeshStandardMaterial({map:fabric});
  for(const i of [27,40,75,189,210,338,481,609,645]){
    const [x,,z]=at(track,i,Math.sin(i)*85,0);
    const balloon=group(scene,x,46,z);
    const bag=place(balloon,new T.Mesh(sphere,mat),0,0,0);bag.scale.set(9.3,11.5,9.3);
    shape(balloon,new T.CylinderGeometry(7.72,1.7,8,24),0xda4932,0,-10.5,0,1,1,1);
    block(balloon,0x89532b,0,-18,0,3.6,2.3,3.6);
    for(const a of [-1,1])for(const b of [-1,1])post(balloon,0x3e291d,a*1.31,-15,b*1.31,.078,5,.078);
    const flame=oval(balloon,0xffb626,0,-15.5,0,.55,1,.55,true);
    animations.push(t=>{
      balloon.position.x=x+17*Math.sin(i+t*.19);
      balloon.position.y=52+20*Math.sin(t*.32+i);
      balloon.rotation.y=t*.13+i;flame.scale.y=.8+.5*Math.sin(t*9+i);
    });
  }
}

function saucer(scene,track,animations){
  const ship=group(scene);
  oval(ship,0x525471,0,0,0,15,2.78,15);
  oval(ship,0x5dcdd5,0,2.3,0,7,4.8,7);
  oval(ship,0x9affed,0,-2.4,0,6,.58,6,true);
  for(let i=0;i<24;i++)oval(ship,i%2?0xff3aa2:0x6effff,14.43*Math.cos(i*tau/24),0,14.43*Math.sin(i*tau/24),.79,.74,.79,true);
  const beam=shape(ship,cone,0x59efeb,0,-16,0,9,33,9);
  beam.material=new T.MeshBasicMaterial({color:0x63fff8,transparent:true,opacity:.13,depthWrite:false,blending:T.AdditiveBlending});
  const origin=track.pos[50];
  animations.push(t=>{
    ship.position.set(origin.x+75*Math.sin(t*.58),47+8*Math.cos(t*1.1),origin.z+43*Math.cos(t*.58));
    ship.rotation.set(.094*Math.sin(t),t*.89,.147*Math.cos(.58*t));
    beam.material.opacity=.09+.06*Math.sin(t*5);
  });
}

function festival(scene,track,width,clear,animations,low){
  const random=seeded(428),posts=[],gates=[],lights=[],trees=[],trunks=[];
  for(let i=0;i<track.N;i++){
    for(const side of [-1,1]){
      if(i%5===0){
        const x=side*(width+.93);
        const y=bankHeight(track,i,.93/16,side);
        posts.push(at(track,i,x,y+1.45,.115,2.95,.115,0x523931));
        for(const h of [2.4,2.94])posts.push(at(track,i,x,y+h,.28,.11,.28,0x392439));
        lights.push(at(track,i,x,y+2.66,.289,.338,.289,i%10?0xff5a32:0xffcf63));
      }
      if(i%(low?4:2)!==0)continue;
      const offset=5+random()*8;
      const p=at(track,i,side*(width+offset),bankHeight(track,i,offset/16,side),1,1,1);
      if(!clear(p[0],p[2],10))continue;
      const h=5+random()*7;
      trunks.push([p[0],p[1]+h*.35,p[2],.36,h,.38,0,0x523334]);
      for(let j=0;j<8;j++){
        const a=tau*j/7,w=1.89+random()*2.1;
        trees.push([p[0]+Math.cos(a)*2.63,p[1]+h+random()*3,p[2]+Math.sin(a)*2.63,w,w*.84,w,a,
          [0xf396a1,0xff9fbe,0xffdae2,0xffb8c5,0xe488a4][j%5]]);
      }
    }
  }
  for(const i of [24,61,107,175,229,303,350,432,534,620,666]){
    for(const side of [-1,1]){
      posts.push(at(track,i,side*8.2,4.4,.49,10,.48,0xc3341f),at(track,i,side*8.2,.79,.62,2,.62,0x261e24));
      gates.push(at(track,i,side*8.2,8.92,1.34,.61,1.69,0x1c2733));
    }
    gates.push(at(track,i,0,7.23,19,.48,.47,0xc22d20),at(track,i,0,9.54,22,.72,1.07,0xbf3318),
      at(track,i,0,10,23,.44,1.41,0x242134),at(track,i,0,8.34,1.93,2.05,.68,0xfcb636));
    for(let j=-3;j<=3;j++)lights.push(at(track,i,j*2.12,6.68,.35,.49,.35,0xff6332));
  }
  scatter(scene,cylinder,material(0xffffff),[...posts,...trunks]);
  scatter(scene,cube,material(0xffffff),gates);
  scatter(scene,new T.SphereGeometry(1,10,7),material(0xffffff,true),lights,false);
  scatter(scene,stone,material(0xffffff),trees,!low);
  // A windblown shower of petals above each gate.
  const petals=[];
  for(let i=0;i<track.N;i+=2)for(let j=0;j<8;j++)
    petals.push(at(track,i,(random()-.5)*17,1+random()*7,.06,.09,.027,random()<.5?0xffa2b8:0xffdee6,random()*6));
  const breeze=group(scene);
  scatter(breeze,new T.OctahedronGeometry(),material(0xffffff,true),petals,false);
  animations.push(t=>breeze.position.set(Math.sin(t*.89)*2,.85*Math.cos(t*1.3),Math.sin(t)*1.6));
}

function launchSite(scene,track,clear,animations){
  const white=0xf2eff6,red=0xe64126,navy=0x283453;
  const random=seeded(88),beacons=[],hangars=[],stars=[];
  for(let i=0;i<track.N;i++){
    for(const sign of [-1,1]){
      beacons.push(at(track,i,sign*7.84,1.46,.16,.15,track.ds*1.08,i%6===0?0xffffff:i%120<60?0x39fff1:0xf059ff));
      if(i%9===0){
        hangars.push(at(track,i,sign*10.4,4,.42,8,.45,0x343f69));
        beacons.push(at(track,i,sign*10.11,5,.18,6,.25,0x76dffa));
      }
      if(i%4===0){
        for(const offset of [12,16,21]){
          beacons.push(at(track,i,sign*offset,.45,.24,.74,.24,offset===16?0x15a0ff:0xff7821));
        }
      }
      if(i%15===0 && i>109){
        const h=6+random()*21;
        const b=at(track,i,sign*51,h/2,37,h,47,navy);
        if(!clear(b[0],b[2],32))continue;
        hangars.push(b);
        for(const dy of [1.3,3.8,6.3]){
          for(let j=-4;j<=4;j++){
            const p=at(track,i,sign*32.24,dy,.24,1.42,3.5,random()>.45?0x80ccff:0xffd996);
            p[0]+=track.tan[i].x*4.8*j;p[2]+=track.tan[i].z*4.8*j;
            beacons.push(p);
          }
        }
        for(let j=0;j<4;j++)beacons.push(at(track,i,sign*32.4,h-j*1.43,.45,.38,42,j?0x70caff:0xff7a32));
      }
    }
    if(i%13===0&&i>93){
      hangars.push(at(track,i,0,8.84,21.3,1.7,.63,0x4d5687));
      beacons.push(at(track,i,0,7.9,20.8,.24,.69,0x7effeb));
    }
  }
  for(let i=0;i<1500;i++)stars.push([(random()-.5)*3200,80+random()*980,(random()-.5)*3100,.91,.91,.91,0,0xcbe7ff]);
  scatter(scene,cube,material(0xffffff),hangars,false);
  scatter(scene,cube,material(0xffffff,true),beacons,false);
  const cosmos=new T.MeshBasicMaterial({fog:false});
  scatter(scene,stone,cosmos,stars,false);
  const planet=group(scene,205,166,-1000);planet.rotation.z=-.31;
  const stripes=paintTexture(256,(c,n)=>{
    for(let y=0;y<n;y++){
      c.fillStyle='hsl('+(256+Math.sin(y*.063)*20)+' 55% '+(50+Math.sin(y*.125)*13+random()*7)+'%)';
      c.fillRect(0,y,n,1);
    }
  });
  place(planet,new T.Mesh(new T.SphereGeometry(91,48,36),new T.MeshStandardMaterial({map:stripes,fog:false})),0,0,0);
  for(const [a,b,color] of [[112,140,0xecc4ff],[145,151,0xffe4c8],[153,155,0xfffbd9]]){
    const band=new T.Mesh(new T.RingGeometry(a,b,96),new T.MeshBasicMaterial({side:T.DoubleSide,color,fog:false}));
    band.rotation.x=-1.31;planet.add(band);
  }
  for(const i of [29,66,114,203,303,427,526,611]){
    const [x,,z]=at(track,i,(i%2?-1:1)*42,0);
    if(!clear(x,z,24))continue;
    const pad=group(scene,x,0,z);
    post(pad,navy,0,1,0,17,2,17);post(pad,0x8afcfd,0,2,0,17,.35,17,true);
    for(const s of [-1,1])block(pad,navy,10,21,s*2,.97,42,1.1);
    for(let j=0;j<9;j++){
      block(pad,red,10,4+j*4.6,0,2,.67,5);
      block(pad,white,10,2+j*4.6,0,.6,.45,6.4).rotation.x=j%2?.78:-.78;
    }
    const rocket=group(pad);
    post(rocket,white,0,22,0,3.83,36,3.83);
    for(const y of [7,28,37])post(rocket,navy,0,y,0,3.91,1.7,3.91);
    shape(rocket,cone,red,0,46,0,3.83,12,3.83);
    for(const s of [-1,1]){
      post(rocket,red,s*4.48,12,0,1.77,19,1.77);
      shape(rocket,cone,white,s*4.48,24,0,1.8,5,1.8);
    }
    const fire=shape(rocket,cone,0xff8030,0,-5,0,3.7,16,3.7,true);fire.rotation.z=Math.PI;
    const core=oval(rocket,0xffed84,0,1,0,2.77,6,2.77,true);
    animations.push(t=>{
      const phase=(t+i*.69)%22;
      rocket.position.y=phase<14?Math.max(0,phase-4)**2*4.5:0;
      rocket.visible=phase<14||phase>17;
      fire.visible=core.visible=phase>=3&&phase<14;
      fire.scale.y=15+Math.sin(t*42)*3;
    });
  }

}
function palms(scene,track,clear){
  const random=seeded(426),fronds=[],trunks=[],fruit=[],grass=[];
  for(let i=0;i<track.N;i+=3){
    for(const side of [-1,1]){
      const base=at(track,i,side*(15+random()*18),0);
      const [x,,z]=base;
      if(x<-10||!clear(x,z,15))continue;
      for(let j=0;j<6;j++){
        const size=.3+random()*1.7;
        grass.push([x+random()*7-3,0,z+random()*7-3,size,size*.8,size,random()*6,random()>.5?0xa89c49:0x57632b]);
      }
      if(random()>.38)continue;
      const height=6+random()*11;
      trunks.push([x,height*.5,z,.33,height,.34,0,0x98613a]);
      for(let j=0;j<10;j++){
        const a=j*tau/10+i,len=2.2+random()*3;
        fronds.push([x,height,z,len,1.2+random()*.95,.78,a,[0x387245,0x53863b,0x98a246][j%3]]);
      }
      for(let j=0;j<3;j++)fruit.push([x+Math.cos(j*2.1)*.4,height-.35,z+Math.sin(j*2.1)*.4,.37,.51,.37,0,0x795023]);
    }
  }
  const leaf=new T.PlaneGeometry(1,1,10,2);
  const p=leaf.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+.5,v=p.getY(i);
    p.setXYZ(i,u,1.12*u-1.58*u*u-.18*Math.abs(v),v*Math.sin(u*Math.PI)*2);
  }
  leaf.computeVertexNormals();
  scatter(scene,leaf,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.7}),fronds);
  scatter(scene,new T.CylinderGeometry(.67,1,1,7),material(0xffffff),trunks);
  scatter(scene,stone,material(0xffffff),[...fruit,...grass]);
}
