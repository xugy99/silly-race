import * as T from 'three';
import { paintTexture, scatter, seeded } from '../shared/art.js';

const cube=new T.BoxGeometry();
const matte=()=>new T.MeshStandardMaterial({roughness:.77});
const lit=()=>new T.MeshBasicMaterial({toneMapped:false});

function at(track,i,x,y,z,w,h,d,c,angle=0){
  const p=track.pos[i],r=track.right[i],f=track.tan[i];
  return [p.x+r.x*x+f.x*z,p.y+y+f.y*z,p.z+r.z*x+f.z*z,w,h,d,track.yaw[i]+angle,c];
}
export function bankHeight(track,i,d,sign){
  return Math.sin(d*Math.PI)*(.8+1.3*(1+Math.sin(i*.056+sign*3)))-
      (track.pos[i].y+.25)*d*d-.018;
}

// Timing tents, folding tables, radio boxes, safety fencing and crews.
// Site coordinates follow the bank height and the local direction of travel.
export function raceCrews(scene,track,width,key,low,spectators){
  const random=seeded(827);
  const bodies=[],heads=[],tents=[],metal=[],signals=[],flags=[],legs=[],hands=[],crowds=[];
  const alpine=key==='alpine',gravel=track.jumps.length>0,night=key==='city'||key==='neon';
  const sites=alpine?[4,13,32,110,233,323,415,590,681,811,974,1117,1244,1411,1526,1674,1733,1870,1916]:gravel?[11,29,64,129,205,273,370,446,518,607,666]:
    night?[12,39,136,228,332,481,601,703]:[14,42,90,142,304,362,431,523,584,682];
  const shirts=[0xe63422,0x2395ca,0xffae31,0x385487,0xf4f3ef,0x0c967a,0x343544];
  for(const [site,i] of sites.entries()){
    const side=site%2?1:-1;
    const paint=night?0x1c5994:alpine?[0x832922,0x263852,0x9f501f,0x384751][site%4]:shirts[site%4];
    const base=width+(gravel?3.15:night?4.6:5);
    const floor=alpine?.51:gravel?bankHeight(track,i,(base-width)/16,side):.14;
    function add(list,x,y,z,w,h,d,c,angle=0){
      const item=at(track,i,(base+x)*side,y+floor,z,w,h,d,c,angle);
      item[1]-=track.tan[i].y*z;
      list.push(item);
    }
    // Level wooden deck with silver crash rails and marker lamps.
    add(bodies,0,-.53,0,4.6,1.04,14,0x484139);
    for(let k=-7;k<=7;k+=2)add(metal,-2.25,.58,k,.081,1.22,.081,0xcbd0d0);
    for(const y of [.26,.69,1.12])add(metal,-2.25,y,0,.068,.063,14.1,0xd4d4d2);
    if(!night){
      add(tents,.38,3.25,-3.6,2.72,1.02,3.45,paint);
      add(bodies,.38,2.74,-3.6,3.84,.28,4.88,paint);
      add(bodies,.38,2.58,-3.6,3.85,.07,4.89,0xfff9ec);
      for(const x of [-1.44,2.18])for(const z of [-5.88,-1.32]){
        add(metal,x,1.34,z,.064,2.75,.064,0xf5efe3);
        add(bodies,x,.105,z,.31,.21,.31,0x151515);
      }
      add(bodies,.41,.91,-3.6,1.14,.095,3.49,0xdfd8bd);
      for(const z of [-5,-2.15]){
        add(metal,.4,.44,z,.08,.9,.89,0x737e87);
        add(bodies,.31,1.16,z,.15,.45,.67,0x101822);
        add(signals,.225,1.17,z,.02,.37,.58,0x6fadb4);
      }
      for(const z of [-6.1,-5.32]){
        add(bodies,-.85,.39,z,.66,.78,.68,0x222a31);
        for(const y of [.16,.64])add(metal,-.85,y,z,.68,.06,.71,0xc1c5bf);
      }
    }
    if(spectators){
      const height=1.84+.13*(site%3);
      add(crowds,-1.05,height*.5,3.05,height*3.03,height,1,0xffffff,1.33+(side===1?.47:0));
    }
    const count=spectators?0:low?6:13;
    for(let j=0;j<count;j++){
      const z=night?random()*12-6:.12+(j%7)*.98+random()*.21;
      const x=(j<7?-1.65:-.65)+random()*.4;
      const size=.86+.19*random(),shirt=j===0?0xff6815:shirts[Math.floor(random()*shirts.length)];
      const face=[0x975b37,0xeab583,0xbd8052,0x754834][j%4];
      for(const dir of [-1,1]){
        add(legs,x,.43*size,z+dir*.112,.105,.83*size,.092,j%2?0x182d46:0x292a2c);
        add(bodies,x-.047,.051,z+dir*.112,.28,.109,.16,0x1f2023);
        const cheering=j%4===1 || j%5===2;
        add(legs,x-.085,(cheering?1.53:1.13)*size,z+dir*.265,.075,.55*size,.07,shirt);
        add(hands,x-.1,(cheering?1.84:.84)*size,z+dir*.267,.069,.1,.074,face);
      }
      add(bodies,x,1.126*size,z,.31,.669*size,.445,shirt);
      if(j===0)for(const y of [.98,1.27])add(bodies,x,y*size,z,.325,.082,.46,0xffef91);
      add(heads,x,1.622*size,z,.142,.192,.149,face);
      add(heads,x,1.745*size,z,.156,.103,.16,j%3?0x30221a:shirt);
      if(j%3===0)add(bodies,x-.14,1.735*size,z,.176,.024,.25,shirt);
    }
    add(metal,-2,2.48,6.8,.085,5,.085,0xededeb);
    const a=at(track,i,(base-2)*side,4.39+floor-track.tan[i].y*6.8,6.8,1,1,1,paint);
    flags.push(a);
  }
  if(spectators){
    spectators.wrapS=spectators.wrapT=T.ClampToEdgeWrapping;
    const crowd=new T.MeshLambertMaterial({map:spectators,side:T.DoubleSide,alphaTest:.43,shadowSide:T.DoubleSide});
    scatter(scene,new T.PlaneGeometry(),crowd,crowds,!low);
  }
  scatter(scene,new T.CylinderGeometry(.17,1,1,4).rotateY(Math.PI/4),matte(),tents,!low);
  scatter(scene,cube,matte(),bodies,!low);
  scatter(scene,new T.CylinderGeometry(.89,1,1,6),matte(),legs,!low);
  scatter(scene,new T.SphereGeometry(1,7,5),matte(),heads.concat(hands),false);
  scatter(scene,cube,new T.MeshStandardMaterial({metalness:.54,roughness:.43}),metal,false);
  scatter(scene,cube,lit(),signals,false);
  const cloth=new T.PlaneGeometry(2.1,1.12,14,3).translate(1.05,0,0);
  const texture=paintTexture(128,(ctx,n)=>{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,n,n);
    ctx.fillStyle='#23262f';
    for(let y=0;y<4;y++)for(let x=y%2;x<8;x+=2)ctx.fillRect(16*x,y*32,16,32);
  });
  scatter(scene,cloth,new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}),flags,false);
  return time=>{
    const p=cloth.attributes.position;
    for(let j=0;j<p.count;j++){
      const x=p.getX(j);
      p.setZ(j,x*(.11*Math.sin(4*x-time*6+p.getY(j))+.055*Math.sin(8*x-time*8)));
    }
    p.needsUpdate=true;
  };
}

export function rallyEdges(scene,track,width,key,low){
  const random=seeded(914),desert=key==='mesa',snow=key==='alpine';
  const chips=[],tufts=[],poles=[],markers=[],boards=[],flowers=[];
  const brush=paintTexture(128,(c,n)=>{
    for(let i=0;i<83;i++){
      const x=random()*n,y=12+random()*74+Math.abs(x-64)*.42;
      c.fillStyle=desert?['#e5bf76','#835228','#dbc384','#beb358'][i%4]:
        snow?['#e9f6f9','#46555e','#94b095'][i%3]:['#f1d580','#9ea33b','#596e31'][i%3];
      c.beginPath();c.moveTo(48+random()*32,128);c.lineTo(x,y);
      c.lineTo(55+random()*38,128);c.fill();
    }
  });
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    for(let k=0;k<(low?2:6);k++){
      const sideOffset=random()**2*1.66-.76;
      const y=sideOffset>0?bankHeight(track,i,sideOffset/16,side):0;
      const r=.022+random()**2*.113;
      const c=desert?[0x883623,0xc97338,0xf49353]:[0x514636,0xb79a7c,0x8b725c];
      chips.push(at(track,i,side*(width+sideOffset),y,(random()-.5)*track.ds,r,.53*r,1.3*r,c[k%3],random()*6));
    }
    if(random()<.62){
      const d=.04+random()*.26,h=.25+random()*.76;
      const y=bankHeight(track,i,d,side);
      const x=side*(width+16*d);
      const angle=random()*Math.PI;
      for(let j=0;j<3;j++)tufts.push(at(track,i,x,y+h*.4,0,h*1.64,h,1,0xffffff,angle+j*Math.PI/3));
      if(!snow && random()<.36)for(let j=0;j<8;j++){
        flowers.push(at(track,i,x+random()*.53-.27,y+random()*.25+h*.35,random()*.72,.045,.04,.045,j%2?0xffc033:0xfff6d1));
      }
    }
  }
  const jump=paintTexture(256,(c,n)=>{
    c.fillStyle='#1a1c20';c.fillRect(0,0,n,n);
    c.fillStyle='#ffba17';c.fillRect(7,7,n-14,n-14);
    c.fillStyle='#16171a';c.font='1000 70px sans-serif';c.textAlign='center';
    c.fillText('JUMP',128,227,220);
    c.beginPath();c.moveTo(29,144);c.lineTo(99,98);c.lineTo(148,98);
    c.lineTo(223,144);c.closePath();c.fill();
    c.save();c.translate(123,67);c.rotate(-.24);
    c.fillRect(-51,-7,102,18);c.fillRect(-29,-21,48,15);
    for(const x of [-32,32]){c.beginPath();c.arc(x,13,10,0,Math.PI*2);c.fill();}
    c.restore();
  });
  for(const [index] of track.jumps)for(const side of [-1,1]){
    const i=index-Math.round(65/track.ds),x=(width+1.18)*side;
    poles.push(at(track,i,x,1,0,.093,2.6,.1,0x7c817f));
    boards.push(at(track,i,x,2.32,-.08,1.91,1.91,1,0xffffff));
    for(let j=-5;j<=3;j++){
      const color=j%2?0xff5122:0xffeec3;
      const edge=side*(width+.16);
      poles.push(at(track,index+j,edge,.85,0,.12,1.82,.13,0x201e20));
      markers.push(at(track,index+j,edge,1.6,0,.23,.48,.22,color));
    }
  }
  scatter(scene,new T.DodecahedronGeometry(1),matte(),chips,false);
  scatter(scene,new T.OctahedronGeometry(1),matte(),flowers,false);
  scatter(scene,new T.PlaneGeometry(),new T.MeshStandardMaterial({side:T.DoubleSide,map:brush,alphaTest:.42}),tufts,false);
  scatter(scene,cube,matte(),poles);
  scatter(scene,cube,lit(),markers,false);
  scatter(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:jump,toneMapped:false}),boards,false);
}

// Keep signs and lit faces in the same group as the reflected city.
export function nightDetails(city,track,key,low){
  const tunnel=key==='neon',frames=[],lamps=[],exits=[],stations=[];
  const spans=[[57,94],[364,407],[530,561]];
  const label=(bg,title,subtitle)=>paintTexture(512,(c,n)=>{
    c.fillStyle=bg;c.fillRect(0,0,n,n);
    c.scale(1,2);
    c.fillStyle='#eaffff';c.font='900 94px sans-serif';
    c.fillText(title,25,116,455);
    c.fillRect(25,142,462,4);c.font='bold 44px sans-serif';
    c.fillText(subtitle,25,209,450);
  });
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    const box=(x,y,z,w,h,d,c)=>at(track,i,side*x,y,z,w,h,d,c);
    const inside=tunnel&&spans.some(([a,b])=>i>=a&&i<=b);
    if(inside){
      for(const y of [2.1,6.4])frames.push(box(7.89,y,0,.16,.11,track.ds*1.06,0x101622));
      if(i%4===1){
        for(let k=0;k<7;k++)frames.push(box(7.96,5+k*.137,0,.25,.077,2.55,0x151927));
        lamps.push(box(7.79,2.38,0,.14,.12,1.51,0xffe2ac));
      }
      if(i%10===2){
        frames.push(box(7.78,3.58,0,.33,2.71,1.71,0x192030),box(7.55,3.38,0,.18,2.16,1.27,0x943636));
        lamps.push(box(7.43,3.5,.41,.12,.51,.07,0xfefeee));
        exits.push(at(track,i,side*7.4,5.13,0,2.1,1.05,1,0xffffff,-side*1.15));
      }
    }else if(i%29===9&&Math.abs(track.kSmooth[i])<.013){
      const color=tunnel?0xff8d4e:0x38e7ee;
      frames.push(box(10.76,3.57,0,4.39,.26,8.37,0x253952),box(12,.82,0,.54,1.7,7.92,0x333546));
      for(const z of [-3.8,0,3.8]){
        frames.push(box(9.06,1.78,z,.2,3.56,.2,0x354157));
        lamps.push(box(8.89,2.01,z,.05,2.64,.066,color));
      }
      for(const z of [-2,2])lamps.push(box(10.77,3.42,z,2.41,.06,.21,0xfff2cb));
      lamps.push(box(8.54,3.58,0,.11,.14,8.39,color));
      stations.push(at(track,i,side*9.94,4.46,-4,3,1.51,1,0xffffff,-side*.42));
      for(let j=0;j<6;j++)frames.push(box(10.8,1.41,j*.7-2.1,.87,.14,.59,0xe38b29));
    }
    if(i%(low?13:6)===1){
      frames.push(box(6.24,.026,0,.38,.034,.93,0x0d1420));
      for(let k=-3;k<=3;k++)frames.push(box(6.24,.052,k*.12,.36,.02,.045,0x78818a));
      lamps.push(box(6.53,.68,.54,.09,.15,.18,side===1?0xff6523:0xffedc5));
    }
  }
  scatter(city,cube,matte(),frames,false);
  scatter(city,cube,lit(),lamps,false);
  for(const [items,map] of [[exits,label('#008860','EXIT','EMERGENCY')],[stations,label(tunnel?'#993e36':'#1159a5','METRO',tunnel?'LOOP EXPRESS':'MIDNIGHT LINE')]]){
    if(items.length)scatter(city,new T.PlaneGeometry(),new T.MeshBasicMaterial({map,toneMapped:false}),items,false);
  }
}
