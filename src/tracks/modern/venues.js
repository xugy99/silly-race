import {portal} from './portals.js';
import * as T from 'three';
import {canvasTexture} from '../../shared/textures.js';

import {landmarks} from './landmarks.js';
import {paddock} from './paddock.js';
import {texture,templeSites} from './relief.js';

const ink=0x19283e,steel=0x8294a9,alloy=0xd9e3ea,glass=0x315475;
const surface=map=>new T.MeshBasicMaterial({map});
function sign(label,red){
  return canvasTexture(1024,128,(c,w,h)=>{
    c.fillStyle=red==='cape'?'#133376':red?'#ce1835':'#101e38';c.fillRect(0,0,w,h);
    c.fillStyle='#fff';c.font='italic 1000 86px sans-serif';
    c.textAlign='center';c.fillText(label.toUpperCase(),512,96,702);
    for(let i=0;i<8;i++)for(let j=0;j<4;j++){
      if((i+j)%2)c.fillRect((i<4?i:i+24)*32,j*32,32,32);
    }
  });
}

export function facilities(ctx){
  const {key,hw,batch,course,random,track,place,urban}=ctx;
  const block=batch('grandstand structure',new T.BoxGeometry(),{shadow:true});
  const light=batch('paddock lighting',new T.BoxGeometry(),{material:new T.MeshBasicMaterial()});
  const people=batch('spectators',new T.PlaneGeometry(),{range:205,material:new T.MeshLambertMaterial({
    map:texture('alpine/spectators.webp'),alphaTest:.37,side:T.DoubleSide,emissive:0x191c23
  })});
  ctx.spectators=people;
  const banner=batch('race graphics',new T.PlaneGeometry(),{material:surface(sign('Silly Race',key==='cape'?'cape':true))});
  const face=batch('timing bridge',new T.PlaneGeometry(),{material:surface(sign(course.name))});
  if(ctx.livePreview)paddock(ctx,banner);
  const timber=key==='forest'||key==='blossom';
  const accent=({lake:0x42baf4,cape:0x38e4f2,blossom:0xff9cbc,forest:0xeeb85d,mesa:0xff8748,alpine:0x77b7ff,
    city:0x88caff,neon:0xff49c5,orbit:0xf03c47})[key];
  portal(ctx,block,light,face,accent);
  const awning=batch('cantilever beams',new T.BoxGeometry(1,.032,.034).rotateZ(-.24),{shadow:true});
  const bays=key==='neon'?2:timber||key==='alpine'||key==='mesa'?6:7;
  for(let section=0;section<bays;section++){
    const i=track.sToIdx((ctx.livePreview?44:key==='cape'?82:63)+section*14),angle=track.yaw[i];
    const pos=(x,y,z=0)=>place(i,-hw-x-(key==='cape'?6:4.8),y).addScaledVector(track.tan[i],z);
    const frame=timber?0x895435:steel;
    // A glazed concourse under the bleachers, with a deep upper fascia.
    for(let j=-6;j<=6;j+=2){
      block(pos(4.4,1.08,j),.34,2.1,1.85,angle,glass);
      block(pos(4.19,1,j+.97),.38,2.45,.14,angle,frame);
      light(pos(4.21,1.86,j),.12,.115,1.64,angle,0xffe4b5);
    }
    if(section%3!==0)banner(pos(4.08,2.8),12.8,1.35,1,angle+Math.PI/2);
    block(pos(8,8.83),11.5,.19,14.1,angle,key==='alpine'?0xffffff:alloy);
    block(pos(9,1),9,2.4,14.1,angle,frame);
    block(pos(13,4),.28,9.2,14,angle,ink);
    block(pos(8.2,8.45),11,.32,14.2,angle,frame);
    block(pos(2.7,8.43),.17,.46,14.22,angle,ink);
    light(pos(2.59,8.35),.07,.061,13.5,angle,accent);
    for(const y of [2.47,3.12])block(pos(4.5,y),.12,.09,14,angle,alloy);
    for(let j=0;j<3;j++){
      awning(pos(8.49,7,5*j-5),9.34,9.34,8,angle,frame);
      block(pos(12.8,4,5*j-5),.36,9,.4,angle,frame);
      block(pos(8,8.12,5*j-5),10.3,.29,.25,angle,ink);
      light(pos(7.5,7.96,5*j-5),6.1,.05,.21,angle,0xffeccb);
    }

    for(let j=-6;j<=6;j+=3)block(pos(4.51,2.68,j),.096,.99,.096,angle,steel);
    for(let row=0;row<7;row++){
      const x=5.2+row,y=2.24+row*.47;
      block(pos(x,y-.38),1.03,.75,14,angle,0x596479);
      for(let j=-1;j<=1;j++){
        if(random()<.09)continue;
        people(pos(x,y+.52,j*4.66),4.66,1.53,1,angle+Math.PI/2,
          new T.Color(1.7+random(),1.66+random(),1.8+random()));
      }
    }
    if(section%3===0){
      block(pos(3.8,6),.18,12,.18,angle,steel);
      block(pos(3.8,12),.46,1.36,3.21,angle,ink);
      for(let k=-2;k<=2;k++)light(pos(3.54,12,k*.6),.1,1.07,.48,angle,0xfffcdb);
    }
  }
  const tower=track.sToIdx(165);
  const towerFace=batch('timing suite',new T.PlaneGeometry(),{material:surface(sign(course.name))});
  const towardGrid=(x,y,z)=>place(tower,x-hw-11,y).addScaledVector(track.tan[tower],-z);
  const ta=track.yaw[tower];
  towerFace(towardGrid(0,4.75,7.24),9.13,1.62,1,ta);
  for(let j=0;j<3;j++){
    for(let n=-4;n<=4;n++)block(towardGrid(n,1.69+3.3*j,7.1),.088,3,.15,ta,steel);
    light(towardGrid(0,2.9+3.3*j,7.15),8.8,.12,.09,ta,0xffe6b0);
    for(const x of [-4.58,4.58])block(towardGrid(x,1.59+j*3.3,7.09),.36,3.4,.35,ta,ink);
  }
  for(let j=0;j<3;j++)block(towardGrid(j*.76,11.21,-2),.084,4+j*1.8,.084,ta,alloy);
  for(let deck=0;deck<3;deck++){
    const p=place(tower,-hw-11,deck*3.3);
    block(p,10,.49,16,track.yaw[tower],alloy);
    p.y+=1.57;block(p,9,2.98,14,track.yaw[tower],glass);
    for(let j=-7;j<=7;j+=2)block(place(tower,-hw-6.46,deck*3.3+1.6).addScaledVector(track.tan[tower],j),.13,2.94,.13,track.yaw[tower],steel);
    light(place(tower,-hw-6.01,deck*3.3+.31),.11,.07,15,track.yaw[tower],deck===2?accent:0xffdeb1);
  }
  block(place(tower,-hw-11,10),11.3,.6,17.2,track.yaw[tower],ink);
  if(key==='neon'){
    const artwork=canvasTexture(768,224,(c,w,h)=>{
      const red=c.createLinearGradient(0,0,w,h);
      red.addColorStop(0,'#9f0732');red.addColorStop(.6,'#ed133f');red.addColorStop(1,'#6b0525');
      c.fillStyle=red;c.fillRect(0,0,w,h);
      c.transform(1,0,-.4,1,0,0);
      c.fillStyle='#133279';c.fillRect(765,0,108,h);
      c.fillStyle='#4cdfff';c.fillRect(757,0,8,h);
      c.fillStyle='#fff';c.textAlign='center';c.font='italic 1000 96px sans-serif';
      c.fillText('SILLY RACE',400,129,600);
      c.font='bold 31px sans-serif';c.fillText('M O D E R N    E D I T I O N',419,185);
    });
    const panel=batch('arena screen',new T.PlaneGeometry(),{material:surface(artwork)});
    for(const s of [101,467,868,1550,2110,2610]){
      const i=track.sToIdx(s),a=track.yaw[i]+.98;
      const p=place(i,-hw-11,4.6);
      if(!track.farFromTrack(p.x,p.z,hw+9))continue;
      const axis=new T.Vector3(Math.cos(a),0,-Math.sin(a));
      for(const dx of [-6,6]){
        const foot=place(i,-hw-11,-.15).addScaledVector(axis,dx);
        block(foot,2.6,.82,2.7,a,steel);
        foot.y+=1.04;block(foot,.78,2.6,.88,a,ink);
      }
      block(p,17,5.8,1,a,ink);
      panel(p.clone().add(vPanel(a)),16.3,4.86,1,a);
      for(const y of [1.82,7.37])light(place(i,-hw-11,y),16.8,.11,1.2,a,0x6fecff);
    }
    function vPanel(a){return new T.Vector3(.52*Math.sin(a),0,.52*Math.cos(a));}
  }
  if(!urban){
    for(let i=18;i<track.N;i+=25){
      const side=i%2?1:-1;
      if(ctx.wet(i,side)||ctx.livePreview&&track.cum[i]<151)continue;
      const x=side*(hw+3.1);
      block(place(i,x,2.58),.083,6.37,.083,track.yaw[i],steel);
      block(place(i,x,4.35),.87,2.62,.085,track.yaw[i],key==='cape'?0x164291:0xd01c36);
      light(place(i,x,3.1),.88,.093,.092,track.yaw[i],accent);
      for(let j=0;j<3;j++)light(place(i,x,4.13+j*.24),.57,.09,.104,track.yaw[i],alloy);
    }
  }
  for(let i=48;i<track.N;i+=48){
    if(Math.abs(track.kSmooth[i])>.004)continue;
    const side=track.kSmooth[i]>0?1:-1;
    banner(place(i,side*(hw+1.44),1.54),6.5,.86,1,track.yaw[i]-side*1.41);
  }
}

function towers({key,batch,random,track,hw,place,spectators}){
  const neon=key==='neon';
  const windows=canvasTexture(512,1024,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,neon?'#453963':'#5f82bb');
    sky.addColorStop(.55,neon?'#251b50':'#2a4b89');
    sky.addColorStop(1,'#0a1534');c.fillStyle=sky;c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=24){
      c.fillStyle=y%96?'#0b163d8c':'#06112d';c.fillRect(0,y,w,5);
      const lit=random()<.34;
      for(let x=0;x<w;x+=16){
        const glow=random();
        c.fillStyle=glow<(lit?.51:.07)?neon?glow<.044?'#ffd0a1':'#b18cdc62':random()<.5?'#ffe4b3':'#d2edff':glow<.52?'#14265465':'#e3efff15';
        c.fillRect(x,y+5,15,14);
        if(glow<.14){c.fillStyle='#09112e7a';c.fillRect(x,y+13,15,6);}
      }
      c.fillStyle='#ddefff55';c.fillRect(0,y+4,w,1);
    }
    for(let i=0;i<8;i++){
      c.fillStyle='#b5d3ff32';c.fillRect(i*64,0,2,h);
      c.fillStyle='#030d2369';c.fillRect(i*64+2,0,4,h);
    }
  },neon?4:1,1);
  const shape=neon?new T.CylinderGeometry(.5,.5,1,28):new T.BoxGeometry();
  const tower=batch('glass towers',shape,{material:surface(windows)});
  const rim=batch('tower crowns',shape,{material:new T.MeshBasicMaterial()});
  const band=canvasTexture(16,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    for(const t of [0,.39,.49,.51,.61,1])g.addColorStop(t,'rgba(255,255,255,'+(1-Math.abs(.5-t)*2)**4+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const glow=batch('halo bands',new T.CylinderGeometry(.5,.5,1,28,1,true),{material:new T.MeshBasicMaterial({
    map:band,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.55
  })});
  function building(p,w,h,yaw){
    if(!track.farFromTrack(p.x,p.z,hw+w*.8+10))return;
    const variation=Math.sin(p.x*.21+p.z*.12);
    const depth=w*(.81+variation*.28);
    p.y=h*.5-3;tower(p,w,h,depth,yaw,new T.Color().setScalar(.61+random()*.4));
    if(neon&&variation>.15){
      // Low oval concourses tie the towers to street level. A partial
      // step in the roofline keeps the long boulevard open above them.
      const lobby=Math.min(h*.26,16);
      p.y=lobby*.5-3;tower(p,w*1.42,lobby,depth*1.24,yaw,0xc4c5f4);
      p.y=lobby-3;rim(p,w*1.43,.32,depth*1.25,yaw,0xffc6ef);
      if(variation>.72){
        p.y=h*1.08-3;tower(p,w*.74,h*.17,depth*.74,yaw,0xbba8cf);
        p.y=h*1.16-3;rim(p,w*.75,.68,depth*.75,yaw,0xff6eca);
      }
    }
    const floors=variation<-.35?[.48,.51,.94]:variation>.3?[.73,.93]:[.29,.79,.827,.94];
    for(const level of neon?floors:[.97]){
      const tone=neon?(random()<.49?0x14e9ff:0xff33dd):0xb8cefb;
      p.y=h*level-3;rim(p,w+.39,neon?.49:.25,depth+.39,yaw,tone);
      if(neon)glow(p,w+.55,5.2,depth+.55,yaw,tone);
    }
    if(!neon){
      if(h>73&&variation>0){
        const top=p.clone();
        for(let j=0;j<3;j++){
          top.y=h+4+j*6;
          tower(top,w*(.64-.17*j),10,depth*(.64-.17*j),yaw,0xceecff);
          top.y+=4.77;rim(top,w*(.66-.17*j),.66,depth*(.66-.17*j),yaw,0xfff3db);
        }
        top.y=h+26;rim(top,.46,17,.46,0,0xdae9ff);
      }
      p.y=h-1;tower(p,w*.77,5,depth*.77,yaw,0x7ca6dd);
      if(variation<-.36)for(let j=0;j<2;j++){
        p.x+=j*2.8;p.y=h+5;rim(p,.22,9+j*6,.22,yaw,0x94b7f3);
        p.y=h+9.5+j*3;rim(p,.4,.55,.4,yaw,0xff5554);
      }
    }
  }
  for(let i=0;i<track.N;i+=neon?13:10)for(const side of [-1,1]){
    building(place(i,side*(79+random()*177)),14+random()*17,20+random()*69,track.yaw[i]);
  }
  // A second skyline closes the long avenue, with space for the skybridges.
  for(let i=-5;i<=5;i++)building(place(track.sToIdx(320),i*46).addScaledVector(track.tan[0],235+random()*95),
    28+8*Math.sin(2*i),62+random()*91,.2);
  if(neon){
    // Smaller, more distant silhouettes remain visible between the
    // larger stadium towers through both long bends.
    for(const s of [392,1520]){
      const i=track.sToIdx(s);
      for(let j=-6;j<=6;j++){
        const p=place(i,j*48).addScaledVector(track.tan[i],398+62*Math.cos(2*j+s));
        building(p,25+7*Math.sin(j*4),67+32*Math.sin(5*j+s),track.yaw[i]);
      }
    }
  }else{
    // Fill the view under the bridges with a lower, receding office
    // district. Reserve a gap between the two taller groups at dusk.
    for(const s of [92,562,1050,1830]){
      const i=track.sToIdx(s);
      for(let j=-5;j<=5;j++){
        if(j===-2)continue;
        const p=place(i,j*36).addScaledVector(track.tan[i],356+59*Math.cos(j*7.4+s));
        building(p,21+7*Math.cos(j*4),53+28*Math.sin(j*5.3+s),track.yaw[i]+.32);
      }
    }
  }
  const steelwork=batch('skybridge',new T.BoxGeometry(),{shadow:true});
  const strip=batch('bridge fascia',new T.BoxGeometry(),{material:new T.MeshBasicMaterial()});
  const timing=batch('bridge graphics',new T.PlaneGeometry(),{material:surface(sign(neon?'Neon Loop':'Midnight Heights',neon))});
  const diagonal=batch('bridge truss',new T.BoxGeometry(.06,1,.09).rotateZ(.71),{shadow:true});
  const glassWall=batch('concourse glass',new T.BoxGeometry(),{material:surface(canvasTexture(768,96,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#102644');g.addColorStop(.42,'#6183ae');g.addColorStop(1,'#27354d');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let j=0;j<28;j++){
      c.fillStyle='#203e5d';c.fillRect(j*28,0,3,h);
      c.fillStyle='#ffedbd';c.fillRect(j*28+6,10,17,4);
      c.fillStyle='#23344b4d';c.fillRect(j*28+11,24+random()*12,8,72);
    }
  }))});
  for(const s of neon?[312,482,785,1590,2440]:[226,562,1050,1830]){
    const i=track.sToIdx(s),a=track.yaw[i],w=hw+(neon?3.5:8);
    const beam=(x,y,z,width,h,d,tint)=>steelwork(place(i,x,y).addScaledVector(track.tan[i],-z),width,h,d,a,tint);
    const led=(x,y,z,width,h,d,tint)=>strip(place(i,x,y).addScaledVector(track.tan[i],-z),width,h,d,a,tint);
    if(neon){
      // Open concert-style lighting truss. Keep the space above it clear.
      for(const side of [-1,1]){
        for(const x of [-.62,.62])beam(side*w+x,3.6,0,.22,8.4,1.26,ink);
        for(let j=0;j<6;j++)diagonal(place(i,side*w,j*1.26+.65),1.83,1.83,2.4,a+(j%2?Math.PI:0),steel);
        led(side*(w-.77),3.8,0,.09,6.1,.38,0xfa42cf);
        for(let j=0;j<4;j++)led(side*(w-1-j*.37),8.26,.52,.29,.47,.38,0xfff5ee);
      }
      for(let x=-w;x<w;x+=1.15)diagonal(place(i,x+.57,7.26),1.78,1.78,3,a,steel);
      for(const y of [6.51,8])beam(0,y,0,2*w+1.7,.22,1.35,ink);
      led(0,6.35,0,2*w,.071,.5,0x32eaff);
    }else{
      // Glazed pedestrian gallery, splayed piers and cantilevered canopy.
      for(const side of [-1,1]){
        beam(side*w,4,0,2.35,9.5,6.4,ink);
        diagonal(place(i,side*(w-1.1),6.83),4.4,4.4,66,a+(side>0?0:Math.PI),steel);
        led(side*(w-1.21),4,0,.11,6.9,.27,0xffecca);
      }
      beam(0,8,0,w*2,.7,6.2,ink);
      glassWall(place(i,0,9.97),w*2,3.37,4.74,a);
      // Recess people behind the projecting mullions and handrail.
      for(let x=-w+2;x<w-2;x+=4.1){
        const row=place(i,x,9.17).addScaledVector(track.tan[i],-2.51);
        spectators(row,4,1.64,1,a,0x7298be);
      }
      beam(0,9.08,2.91,w*2,.08,.11,alloy);
      for(let x=-w+3;x<w-2;x+=3.1){
        diagonal(place(i,x,10).addScaledVector(track.tan[i],-2.91),4.14,4.14,2.4,
          a+(Math.round(x/3.1)%2?Math.PI:0),ink);
      }
      for(let x=-w;x<=w;x+=3){
        beam(x,9.97,0,.14,3.56,6.1,alloy);
        led(x+1.2,11.23,0,1.41,.12,6.15,0xfff3c9);
      }
      for(const side of [-1,1]){
        diagonal(place(i,side*(w-1.5),10),4.75,4.75,70,a+(side>0?0:Math.PI),steel);
        beam(side*(w+4),8,0,10,.67,6.1,steel);
      }
      for(const y of [8.4,11.56])led(0,y,0,w*2,.084,6.2,0xc1eeff);
      beam(0,11.85,0,w*2+2,.39,6.88,steel);
    }
    const width=neon?12:14,height=neon?1.98:2.22,depth=neon?1.58:6.44;
    beam(0,7.24,0,width,height,depth,ink);
    timing(place(i,0,7.24).addScaledVector(track.tan[i],-depth*.5-.02),width-.2,height*.84,1,a);
  }
  // A lit street below the office blocks. Keep breaks at the cross streets.
  const base=batch('street galleries',new T.BoxGeometry(),{material:surface(canvasTexture(512,128,(c,w,h)=>{
    c.fillStyle='#162747';c.fillRect(0,0,w,h);
    for(let i=0;i<24;i++){
      const x=i*22;
      c.fillStyle=neon?i%6?'#225883':'#dc379d':i%7?'#749aca':'#e8af78';
      c.fillRect(x,9,19,92);
      c.fillStyle=neon?'#69eeff':'#fff1cd';c.fillRect(x,16,18,5);
      c.fillStyle='#19224591';c.fillRect(x+2,50+(i%3)*8,14,55);
    }
  }))});
  for(const side of [-1,1])for(let i=56;i<track.N;i+=9){
    if(i%5===0||Math.abs(track.kSmooth[i])>.014)continue;
    const a=track.yaw[i],d=side*(hw+32),p=place(i,d);
    if(!track.farFromTrack(p.x,p.z,hw+20))continue;
    const h=neon?3.5:4.4+(i%4)*1.54;
    base(place(i,d,h*.5-1),12,h+2,28,a,new T.Color().setScalar(.42+.52*Math.abs(Math.cos(i*.64))));
    steelwork(place(i,d,h),14,.54,29,a,0x293448);
    if(!neon){
      steelwork(place(i,d-side*6,h*.48),1.4,.34,28,a,ink);
      for(const z of [-11,-5,1,7,13])
        steelwork(place(i,d-side*6,h*.5).addScaledVector(track.tan[i],z),1.34,h,.52,a,0x36425c);
    }
    strip(place(i,d-side*7,h-.36),.26,.21,29,a,neon?i%2?0xff40b4:0x49e8ff:0xffddb3);
  }
  // Pedestrian scale below the skyline. Retain a clear buffer at the rail.
  for(let i=0;i<track.N;i+=5){
    const side=i%10?1:-1,a=track.yaw[i],x=side*(hw+3.9);
    if(track.cum[i]<170)continue;
    steelwork(place(i,x,2.44),.14,5.85,.14,a,steel);
    strip(place(i,x,5.42),1.21,.19,1.21,a,neon?0x70f8ff:0xffeab2);
    if(neon)strip(place(i,x,3.6),.21,3.24,.21,a,i%3?0x30ebff:0xff44c4);
  }

}

export function skyline(ctx){
  const {key,batch,track,place,hw,urban}=ctx;
  if(urban)return towers(ctx);
  landmarks(ctx);
  const block=batch('venue architecture',new T.BoxGeometry(),{shadow:true});
  const cylinder=batch('observation decks',new T.CylinderGeometry(1,1,1,24));
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  if(key==='lake'){
    const shape=new T.Shape();
    shape.moveTo(-17,-3);shape.lineTo(-17,16);shape.lineTo(17,16);shape.lineTo(17,-3);
    shape.lineTo(15,-3);shape.lineTo(15,0);shape.absarc(0,0,15,0,Math.PI,false);shape.lineTo(-15,-3);
    const arch=batch('lake viaduct',new T.ExtrudeGeometry(shape,{depth:6,bevelEnabled:false,curveSegments:10}));
    for(let i=0;i<15;i++){
      const z=-330+i*34;
      arch(v(-218,0,z),1,1,1,Math.PI/2,0xddd4c9);
      block(v(-215,16.4,z),7.34,.67,34,0,alloy);
      for(const x of [-212,-218]){
        block(v(x,17.49,z),.09,.1,34,0,steel);
        for(let j=-16;j<17;j+=4)block(v(x,17.06,z+j),.11,.93,.11,0,steel);
      }
      for(const y of [0,.6,15.75])block(v(-215,y,z+17),6.75,.34,4.8,0,steel);
      cylinder(v(-215,20,z),.11,7,.11,0,steel);
      block(v(-215,23.55,z),3,.18,.44,0,alloy);
    }
  }else if(key==='cape'||key==='forest'){
    const coast=key==='cape';
    const strut=coast?batch('gallery struts',new T.BoxGeometry(1.15,14,1.15).rotateZ(-.53).translate(3.45,0,0),{shadow:true}):null;
    const ring=batch('observation rim',new T.TorusGeometry(1,.018,6,44).rotateX(Math.PI/2),{material:new T.MeshBasicMaterial()});
    const flare=batch('deck braces',new T.CylinderGeometry(1,.21,1,12));
    const sites=coast?[[39,32,-583,15],[-50,19,-262,15]]:[[-32,0,-176,5],[200,0,-336,4]];
    const dish=coast?batch('receiver',new T.SphereGeometry(1,14,8,0,Math.PI*2,Math.PI/2)
      .scale(1,.43,1).rotateZ(-.82),{material:new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.59})}):null;
    for(const [x,y,z,r] of sites){
      const pos=(dy,dx=0,dz=0)=>v(x+dx,y+dy,z+dz);
      cylinder(pos((10-y)/2),r*.22,y+22,r*.22,0,steel);
      flare(pos(15),r*.82,7,r*.82,0,alloy);
      cylinder(pos(21),r,5,r,0,0x25608d);
      cylinder(pos(24),r*1.12,.68,r*1.12,0,alloy);
      cylinder(pos(18.66),r*1.06,.77,r*1.06,0,alloy);
      cylinder(pos(27),.25,14,.25,0,steel);
      cylinder(pos(24.8),r*.71,1.48,r*.71,0,glass);
      if(coast){
        // The glazed drum cantilevers past its central core. Carry its
        // outside edge into the cliff on six splayed steel legs.
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3;
          strut(pos(12.36,Math.cos(a)*2.95,-Math.sin(a)*2.95),1,1,1,a,alloy);
        }
        cylinder(pos(5),r*.39,3.1,r*.39,0,steel);
        // Walkway from the cliff to the projecting observation gallery.
        // Its outer edge continues around the deck as a sunlit balcony.
        block(pos(18.5,-32),45,1.27,5.3,0,alloy);
        block(pos(17.7,-32),45,.53,4.6,0,steel);
        for(const side of [-1,1]){
          block(pos(20.34,-32,side*2.4),45,.13,.16,0,alloy);
          for(let i=15;i<55;i+=3)block(pos(19.7,-i,side*2.4),.15,1.19,.16,0,steel);
        }
        cylinder(pos(18.24),r*1.16,1.19,r*1.16,0,0xf3f7ff);
        cylinder(pos(23.84),r*1.22,.91,r*1.22,0,0xfff8ea);
        cylinder(pos(25.51),r*.77,.42,r*.77,0,alloy);
        cylinder(pos(27.33,6),.27,4,.27,0,steel);
        dish(pos(29.5,6),2.7,2.7,2.7,-.62,0xfaf7e8);
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3;
          block(pos((16-y)*.5,-38+Math.cos(a)*3,Math.sin(a)*1.7),1.7,y+21,1.7,0,steel);
        }
      }
      for(const h of [18.77,23.59])ring(pos(h),r*1.04,r*1.04,r*1.04,0,0x91e3ff);
      for(let j=0;j<23;j++){
        const a=j*2*Math.PI/23;
        block(pos(21,Math.sin(a)*r,Math.cos(a)*r),.2,5,.3,a,alloy);
      }
    }
  }else if(key==='blossom'){
    // Curved hip roofs, ridge caps and a timber gallery above the orchard.
    const roofGeo=new T.PlaneGeometry(2,2,12,12).rotateX(-Math.PI/2);
    const p=roofGeo.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      p.setY(i,(1-Math.max(Math.abs(x),Math.abs(z)))**2+.21*(x*z)**4);
    }
    roofGeo.computeVertexNormals();
    const roof=batch('temple eaves',roofGeo);
    for(const [x,z] of templeSites){
      block(v(x,19,z),14.5,6,13.7,0,0x5c5f66);
      block(v(x,22,z),16,.56,15,0,0x3c343b);
      for(const side of [-1,1]){
        block(v(x,23.21,z+side*7.29),15.6,.14,.23,0,0xb92e1e);
        block(v(x+side*7.74,23.21,z),.23,.14,14.63,0,0xb92e1e);
        for(let j=-4;j<=4;j++){
          block(v(x+j*1.9,22.67,z+side*7.29),.17,1.12,.17,0,0x81261f);
          block(v(x+side*7.74,22.67,z+j*1.8),.17,1.12,.17,0,0x81261f);
        }
      }
      for(let j=0;j<3;j++){
        const w=12-j*2.3,y=22+j*3.4;
        block(v(x,y+1.04,z),w*.82,2.65,w*.82,0,0x71322c);
        block(v(x,y+1.43,z),w*.83,1.49,w*.83,0,0xc69871);
        for(let k=-2;k<=2;k++)for(const side of [-1,1]){
          block(v(x+k*w*.2,y+1.22,z+side*w*.43),.33,2.55,.31,0,0xc62a15);
          block(v(x+side*w*.43,y+1.22,z+k*w*.2),.31,2.55,.33,0,0xc62a15);
        }
        block(v(x,y+2.59,z),w*1.15,.19,w*1.15,0,0xe03b17);
        roof(v(x,y+2.72,z),w*.68,3.25,w*.68,0,0x1b3355);
      }
      cylinder(v(x,35,z),.21,5,.21,0,0xe1b165);
    }
  }else if(key==='orbit'){
    const lattice=batch('launch truss',new T.BoxGeometry(.052,1,.052).rotateZ(.69));
    const tip=batch('launch fairings',new T.CylinderGeometry(.05,1,1,20));
    const radome=batch('radomes',new T.IcosahedronGeometry(1,2));
    for(const [x,z,h] of [[-41,-235,71],[45,-410,55],[395,-329,74],[636,15,61],[-12,-644,57],[108,-726,71],[899,-220,53],[829,-91,64],[286,441,58],[-172,71,63]]){
      if(!track.farFromTrack(x,z,33))continue;
      cylinder(v(x,h/2,z),5,h,5,0,0xf9fafb);
      cylinder(v(x,h*.74,z),5.05,6,5.05,0,0xdf252e);
      tip(v(x,h+6,z),5,12,5,0,0xe22534);
      for(const side of [-1,1]){
        cylinder(v(x+side*5.8,h*.265,z),1.58,h*.53,1.58,0,alloy);
        tip(v(x+side*5.8,h*.53+2.5,z),1.58,5,1.58,0,0xfb4c37);
      }
      for(let j=0;j<h-6;j+=6){
        lattice(v(x+10.5,j+3,z+2.31),7.75,7.75,7.75,j%12?0:Math.PI,steel);
        cylinder(v(x,j,z),5.07,.28,5.07,0,steel);
      }
      for(const dx of [8,13])for(const dz of [-2,2])block(v(x+dx,h/2,z+dz),.69,h,.69,0,ink);
      for(let y=0;y<h;y+=6)block(v(x+10,y,z),8,.73,5.55,0,steel);
      // Give the launch pad a wide, low base against the mountain.
      // Leave the apron and the route clear beside the service wing.
      cylinder(v(x,1,z),13,4,13,0,steel);
      for(const side of [-1,1]){
        const wing=x+side*34;
        if(!track.farFromTrack(wing,z,hw+26))continue;
        block(v(wing,2.4,z),39,7,17,0,0x9baec3);
        block(v(wing,4,z),39.3,1.8,17.3,0,glass);
        block(v(wing,6,z),40,.58,18,0,alloy);
        for(const offset of [6,14]){
          const tx=wing+offset*side;
          cylinder(v(tx,8,z),3.1,10,3.1,0,alloy);
          cylinder(v(tx,11,z),3.14,.56,3.14,0,0xc33442);
          radome(v(tx,13,z),3.13,1.4,3.13,0,steel);
        }
      }
      block(v(x,7,z+26),33,16,20,0,alloy);
      block(v(x,11,z+26),33.2,3,20.2,0,glass);
      radome(v(x,17,z+26),7,7,7,0,0xe1ebff);
    }
  }
}
