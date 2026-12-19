import {packedSnow,snowfall} from './snow.js';
import {bankHeight} from './event-detail.js';
import {addLodges,addMetro} from './trackside.js';
import * as T from 'three';
import { seeded, paintTexture, scatter } from '../shared/art.js';
import { pineTexture } from './track-detail.js';

const cube=new T.BoxGeometry();
const solid=()=>new T.MeshStandardMaterial({roughness:.76});
const luminous=()=>new T.MeshBasicMaterial({toneMapped:false});
function at(track,i,x,y,w,h,d,color,angle=0){
  const p=track.pos[i].clone().addScaledVector(track.right[i],x);
  return [p.x,p.y+y,p.z,w,h,d,track.yaw[i]+angle,color];
}

// Each row shares the road's sampled elevation. Fade the earth banks back
// down to the surrounding ground, including at the two hill crests.
function ribbon(scene,track,cols,position,material){
  const vertices=[],uv=[],index=[],colors=[];
  for(let j=0;j<=track.N;j++){
    const i=j%track.N;
    for(let a=0;a<=cols;a++){
      const [x,y,u,shade=1]=position(i,a/cols);
      const p=track.pos[i].clone().addScaledVector(track.right[i],x);
      vertices.push(p.x,p.y+y,p.z);
      colors.push(shade,shade,shade);
      uv.push(u,j/track.N*Math.round(track.length/5));
      if(a<cols&&j<track.N){
        const k=j*(cols+1)+a;
        index.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(index);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.receiveShadow=true;scene.add(mesh);
  return mesh;
}
function texture(path,color=true){
  const t=new T.TextureLoader().load('./assets/'+path+'.jpg');
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
  if(color)t.colorSpace=T.SRGBColorSpace;
  return t;
}
export function buildGravel(scene,track,width,low,clear,key,rain){
  const desert=key==='mesa',alpine=key==='alpine';
  const random=seeded(324);
  const gravel=new T.MeshStandardMaterial({map:alpine?packedSnow():texture('gravel-diff'),normalMap:texture('gravel-normal',false),
    normalScale:new T.Vector2().setScalar(alpine?.16:.55),roughness:alpine?.53:1,vertexColors:true,color:desert?0xe89065:alpine?0xf8fbff:0xe4bd91});
  ribbon(scene,track,48,(i,u)=>{
    const x=(u*2-1)*width;
    const line=Math.sin(12*Math.PI*i/track.N)*.4 + Math.tanh(track.kSmooth[i]*75)*2;
    const wear=Math.exp(-((Math.abs(x-line)-.81)**2)/.16);
    const verge=T.MathUtils.smoothstep(Math.abs(x),width-1.1,width);
    if(alpine)return [x,verge*.065,u*1.73,.82-.28*wear+.21*verge+.04*Math.sin(i*.64+x)];
    return [x,0,u*2.35,(1-.39*wear-.3*verge)*(.92+.06*Math.sin(i*.47+x))];
  },gravel).name='racing-surface';
  const ground=desert?'gravel':alpine?'concrete':'grass';
  const verge=new T.MeshStandardMaterial({map:texture(ground+'-diff'),normalMap:texture((alpine?'gravel':ground)+'-normal',false),
    vertexColors:true,roughness:1,color:desert?0xe29e68:alpine?new T.Color(2.4,2.75,3):0xa2ad71});
  const posts=[],tape=[],rocks=[],bales=[],logs=[],ends=[],stakes=[];
  const bank=(i,d,sign)=>bankHeight(track,i,d,sign);
  const nearSign=i=>track.jumps.some(([crest])=>Math.abs(i-(crest-Math.round(65/track.ds)))<=1);
  const nearCabin=desert?null:addLodges(scene,track,bank,width,clear);
  for(const sign of [-1,1]){
    ribbon(scene,track,18,(i,u)=>{
      const d=sign>0?u:1-u;
      if(alpine){
        const drift=Math.exp(-((d-.067)**2)/.003)*(.38+.14*Math.sin(i*.38));
        return [sign*(width+d*16),bank(i,d,sign)+drift,u*3.5,.97+.08*Math.cos(i*.36+d*6)];
      }
      return [sign*(width+d*16),bank(i,d,sign),u*3.5,.48+.45*d+.11*Math.sin(i*1.7+d*5)];
    },verge);
    for(let i=0;i<track.N;i++){
      if(i%4===0){
        posts.push(at(track,i,sign*(width+.23),.53,.105,1.09,.11,0xf3eeda));
        posts.push(at(track,i,sign*(width+.23),.89,.12,.18,.116,0x331f18));
        posts.push(at(track,i,sign*(width+.23),.89,.077,.063,.122,0xff9717));
      }
      if(i%90<19){
        tape.push(at(track,i,sign*(width+.58),.81,.045,.122,track.ds*1.12,i%2?0xf54923:0xffebcd));
        stakes.push(at(track,i,sign*(width+.58),.5,.064,1,.064,0x633921));
      }
      if(i%3===0 && Math.abs(track.kSmooth[i])>.009 && Math.sign(track.kSmooth[i])===sign){
        bales.push(at(track,i,sign*(width+.62),.58,1.3,1.16,1.22,0xe4c38a));
      }
      if(!desert && i%79===42){
        const x=sign*(width+2.7);
        const base=bank(i,2.7/16,sign);
        for(let layer=0;layer<4;layer++)for(let n=0;n<5-layer;n++){
          const xx=x+(n-(4-layer)/2)*.4,y=base+layer*.339+.22;
          const log=at(track,i,xx,y,.205,.205,6.5,0x64412a);
          logs.push(log);
          for(const dz of [-3.26,3.26]){
            const cap=at(track,i,xx,y,.174,.174,.03,0xb99263);
            cap[0]+=track.tan[i].x*dz;cap[2]+=track.tan[i].z*dz;ends.push(cap);
          }
        }
      }
      if(random()<.69){
        const d=.09+random()*.6,scale=.26+random()*1.5;
        if(!nearSign(i)||d>.27)rocks.push(at(track,i,sign*(width+d*16),bank(i,d,sign),scale,scale*.72,scale*1.29,desert?0xb56138:alpine?0x626779:random()<.4?0x766c58:0x575248,random()*5));
      }
    }
  }
  scatter(scene,cube,solid(),[...stakes,...posts,...tape]);
  const rock=new T.DodecahedronGeometry(1,1);
  const rockPos=rock.attributes.position;
  for(let i=0;i<rockPos.count;i++){
    const x=rockPos.getX(i),y=rockPos.getY(i),z=rockPos.getZ(i);
    const stretch=1+.11*Math.cos(7*x+3*y)*Math.sin(z*8-y*6);
    rockPos.setXYZ(i,x*stretch,y*stretch,z*stretch);
  }
  rock.computeVertexNormals();
  const rockMap=texture('concrete-diff');rockMap.repeat.set(2,1);
  scatter(scene,rock,new T.MeshStandardMaterial({map:rockMap,roughness:1,color:new T.Color(1.6,1.6,1.6)}),rocks);
  scatter(scene,new T.CylinderGeometry(1,1,1,12).rotateX(Math.PI/2),solid(),[...logs,...ends]);
  const straw=paintTexture(256,(c,n)=>{
    c.fillStyle='#dfb56a';c.fillRect(0,0,n,n);
    for(let j=0;j<1500;j++){
      c.fillStyle=random()<.5?'#84583088':'#fff5a399';
      c.fillRect(random()*n,random()*n,random()*22,1.5);
    }
    c.fillStyle='#765037';for(const x of [55,188])c.fillRect(x,0,5,n);
  });
  scatter(scene,cube,new T.MeshStandardMaterial({map:straw,roughness:1}),bales);
  if(desert){sandstone(scene,track,width,bank,clear);return;}
  // Crossed cutouts follow each bank, with a solid trunk and a second
  // layer of brush at ground level. Shadows use the same alpha mask.
  const trunks=[],crowns=[],clumps=[];
  for(let i=0;i<track.N;i+=low?2:1)for(const side of [-1,1]){
    if(alpine && i%114<58)continue;
    const x=side*(10+random()*16);
    const p=at(track,i,x,0,1,1,1);
    if(!clear(p[0],p[2],9.75)||nearCabin(p[0],p[2]))continue;
    const h=7+random()*14,w=h*(.31+.21*random());
    const y=Math.max(-.15,track.pos[i].y+bank(i,Math.min(1,(Math.abs(x)-width)/16),side)-.65);
    trunks.push([p[0],y+h*.21,p[2],.158,h*.53,.158,0,0x4e3829]);
    const angle=random()*Math.PI;
    const color=alpine?0xa2bbd2:[0xd6dfa8,0xd3efec,0xfdf2c1,0xabcaad][i%4];
    for(let j=0;j<3;j++){
      crowns.push([p[0],y+h*.51,p[2],w,h,1,angle+j*Math.PI/3,color]);
    }
  }
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    if(alpine)continue;
    for(let j=0;j<(low?2:6);j++){
      const d=.01+random()*.18,h=.18+random()*.42;
      const item=at(track,i,side*(width+16*d),bank(i,d,side)+h*.27,.81,h,1,0x909f77,random()*Math.PI);
      const offset=(random()-.5)*track.ds;
      item[0]+=track.tan[i].x*offset;item[2]+=track.tan[i].z*offset;clumps.push(item);
    }
  }
  // Taller trees close the forest canopy behind the banks. Saplings break
  // up the outline along the verge. Both reuse the pine texture.
  const background=seeded(743);
  for(let i=0;i<track.N;i+=low?3:1)for(const side of [-1,1]){
    for(let layer=0;layer<3;layer++){
      if(alpine && (layer===0 || i%114<58 && i%3!==0))continue;
      const offset=layer?24+layer*11+background()*20:9+background()*8;
      const h=layer?10+background()*15:1.6+background()*4;
      const y=layer?-.45:bank(i,(offset-width)/16,side)+track.pos[i].y-.33;
      const p=at(track,i,side*offset,0,1,1,1);
      if(!clear(p[0],p[2],layer?20:9.7)||nearCabin(p[0],p[2]))continue;
      const color=layer?0xa3bcaa:0xc1da8d;
      const angle=background()*Math.PI;
      for(let a=0;a<2;a++)crowns.push([p[0],y+h*.5,p[2],h*.62,h,1,angle+a*Math.PI/2,color]);
    }
  }
  const grass=!alpine && paintTexture(128,(c,n)=>{
    for(let j=0;j<165;j++){
      const x=64+(random()+random()-1)*48,y=9+random()*91+Math.abs(x-64)*.65;
      c.fillStyle=['#6a8028','#526228','#b2b662','#847830'][j%4];
      c.beginPath();c.moveTo(x,n);c.lineTo(x+(x-64)*.36+random()*29-14,y);c.lineTo(x+1.8,n);c.fill();
    }
  });
  const cutout=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.4});
  scatter(scene,new T.CylinderGeometry(.6,1,1,7),solid(),trunks);
  scatter(scene,new T.PlaneGeometry(),cutout(pineTexture(random)),crowns,!low);
  if(alpine){
    const lift=cableCars(scene,track,width),fall=rain?null:snowfall(scene,low);
    return t=>{lift(t);fall?.(t);};
  }
  scatter(scene,new T.PlaneGeometry(),cutout(grass),clumps,false);

}

function windows(random,style){
  return paintTexture(512,(c,n)=>{
    c.fillStyle=['#121628','#1c2138','#101827'][style];c.fillRect(0,0,n,n);
    for(let j=0;j<25;j++){
      c.fillStyle='#363751';c.fillRect(0,j*20,512,1);
      const occupied=random()>.24;
      for(let i=0;i<12;i++){
        const lit=occupied&&random()>.57;
        c.fillStyle=lit?['#ffe1a6','#8cc5ee','#d4ecff','#ffa35f'][Math.floor(random()*4)]:'#25304b';
        const x=i*42+3,y=j*20+4;
        c.globalAlpha=lit?.35+random()*.6:.74;c.fillRect(x,y,36,12);
        c.fillStyle='#0e1422';c.fillRect(x+17,y,2,12);
        c.globalAlpha=1;
      }
    }
  });
}
function shopFront(random,style){
  return paintTexture(256,(c,n)=>{
    const light=['#bee8ff','#f7cb89','#ff798d'][style];
    const inside=c.createLinearGradient(0,0,0,n);
    inside.addColorStop(0,'#101120');inside.addColorStop(.24,light);
    inside.addColorStop(.38,'#403749');inside.addColorStop(.9,'#0f1727');
    c.fillStyle=inside;c.fillRect(0,0,n,n);
    c.fillStyle='#292434';c.fillRect(0,0,n,32);
    for(let i=0;i<5;i++){
      c.fillStyle=light;c.fillRect(i*52+5,27,30,6);
    }
      for(let j=0;j<3;j++){
        c.fillStyle='#171927';c.fillRect(9,116+j*33,n-18,8);
        for(let x=0;x<20;x++){
          const h=10+random()*15;
          c.fillStyle=['#dda69b','#5e7390','#d3b78e','#3a4a66'][Math.floor(random()*4)];
          c.fillRect(11+x*12,116+j*33-h,7,h);
        }
      }
    c.fillStyle='#0c1124';c.fillRect(0,171,n,85);
    for(const x of [0,83,167,249])c.fillRect(x,0,7,n);
    c.fillRect(0,69,n,6);
    c.fillStyle='#7d97d829';c.fillRect(0,0,n,n);
    c.fillStyle='#edeaff12';
    for(let x=-90;x<300;x+=110){
      c.beginPath();c.moveTo(x,0);c.lineTo(x+38,0);c.lineTo(x-65,n);c.lineTo(x-103,n);c.fill();
    }
  });
}
function streetSigns(scene,track,neon){
  const names=['METRO','NORTH  07','RADIANT','ARCADE','NIGHT  OWL','CENTRAL'];
  names.forEach((name,j)=>{
    const map=paintTexture(512,(c,n)=>{
      c.fillStyle='#111526';c.fillRect(0,0,n,n);
      c.scale(1,4);c.strokeStyle=['#95f6ff','#ffba76','#fd5d9b'][j%3];
      c.lineWidth=6;c.strokeRect(6,6,500,116);
      c.fillStyle=c.strokeStyle;c.shadowColor=c.fillStyle;c.shadowBlur=12;
      c.font='italic 900 78px sans-serif';c.textAlign='center';c.fillText(name,256,93,466);
    });
    const items=[];
    for(let i=7+14*j;i<track.N;i+=84){
      const side=i%4===1?1:-1;
      if(Math.abs(track.kSmooth[i])<.009)items.push(at(track,i,side*12.57,5.29,6.1,1.46,1,0xffffff,-side*Math.PI/2));
      if(Math.abs(track.kSmooth[i])<.009)neon.push(at(track,i,side*12.74,5.16,.24,2.11,6.48,0x101224));
      if(Math.abs(track.kSmooth[i])>=.009)items.push(at(track,i,side*11.4,7.6,4.2,1.04,1,0xffffff,-side*.29));
      neon.push(at(track,i,side*12.8,4.83,.14,9.8,.21,0x303e55));
    }
    scatter(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map,toneMapped:false}),items,false);
  });
}

export function buildMidnight(scene,track,low,clear,neonLoop){
  const random=seeded(neonLoop?812:481);
  const buildings=[[],[],[]],base=[],neon=[],pools=[],panels=[[],[],[]];
  const colors=neonLoop?[0xff365a,0xff9e47,0xff48aa,0x42fcfb]:[0x21e6ff,0xfd467e,0xffad53,0xae82ff];
  for(const sign of [-1,1])for(let i=0;i<track.N;i++){
    const color=colors[(Math.floor(i/78)+(sign>0?1:0))%4];
    const pick=(x,y,w,h,d,c)=>at(track,i,sign*x,y,w,h,d,c);
    if(i%9===0){
      const h=18+random()**2*94;
      const tower=pick(32+random()*12,h/2-1,22,h,20,0xffffff);
      if(clear(tower[0],tower[2],21)){
        buildings[(i/9)%3].push(tower);
        const top=[...tower];top[1]=h;top[3]=19;top[4]=4;top[5]=16;top[7]=0x293147;base.push(top);
        const crown=[...tower];crown[1]=h-1;crown[3]+=.38;crown[4]=.45;crown[5]+=.38;crown[7]=color;neon.push(crown);
        if(i%27===0){
          const mast=[...tower];mast[1]=h+6;mast[3]=mast[5]=.37;mast[4]=11;mast[7]=0x687384;base.push(mast);
          const tip=[...mast];tip[1]=h+11.6;tip[4]=.86;tip[7]=0xff2437;neon.push(tip);
        }
      }
    }
    if(i%6===0){
      base.push(pick(9.63,4.42,.16,9.14,.16,0x34394d),pick(8.28,8.83,2.83,.12,.135,0x45485e));
      neon.push(pick(7.52,8.71,1.65,.135,.4,0xffedcf),pick(9.53,4.76,.064,6,.19,color));
      pools.push(pick(5.56,.021,7,1,22,color));
    }
    if(i%7===0 && Math.abs(track.kSmooth[i])<.009){
      base.push(pick(16,3,6,7.64,track.ds*6.7,0x121824));
      neon.push(pick(12.94,6.24,.18,.25,track.ds*6.75,color));
      for(let n=0;n<6;n++){
        const panel=pick(12.912,2.82,.12,3.71,track.ds*.99,0xffffff);
        panel[0]+=track.tan[i].x*(n-2.5)*track.ds;
        panel[2]+=track.tan[i].z*(n-2.5)*track.ds;
        panels[(n+Math.floor(i/7))%3].push(panel);
      }
    }
    if(i%3===0)base.push(pick(2.35,.016,.11,.012,3.65,0xb8bfcc));
  }
  // Each overpass announces the district as the road changes direction.
  for(const [n,start] of [20,177,314,518,652].entries()){
    const sign=paintTexture(512,(c,size)=>{
      c.fillStyle='#0a1929';c.fillRect(0,0,size,size);
      c.scale(1,4);c.fillStyle='#155577';c.fillRect(8,8,496,112);
      c.strokeStyle='#ddf6ff';c.lineWidth=3;c.strokeRect(12,12,488,104);
      c.fillStyle='#fcf9eb';c.font='bold 52px sans-serif';c.textAlign='center';
      c.fillText(['Central','North Point','Arts Quarter','South Market','West End'][n],253,67,420);
      c.font='bold 33px sans-serif';c.fillText('↓                ↓                ↓',256,103);
    });
    const i=start-3;
    base.push(at(track,i,0,8.46,11.2,2.9,.32,0x142336));
    for(const sign of [-1,1])base.push(at(track,i,sign*4.01,9.86,.14,1.9,.2,0x435066));
    const board=at(track,i,0,8.46,11,2.75,1,0xffffff);
    board[0]-=track.tan[i].x*.18;board[2]-=track.tan[i].z*.18;
    scatter(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:sign,toneMapped:false}),[board],false);
  }
  // Lane paint and suspended lights identify the closed intersections.
  const paint=[],signals=[];
  for(const i of [52,146,245,354,458,566,681]){
    for(let j=-7;j<=7;j++)paint.push(at(track,i,j*.85,.022,.48,.009,3.25,0x9ba6b5));
    paint.push(at(track,i-1,0,.022,12.7,.01,.28,0xbcc9d0));
    for(const side of [-1,1]){
      base.push(at(track,i,side*8.77,3.58,.19,7.2,.19,0x263247));
      const x=side*4.56;
      base.push(at(track,i,x,6.04,.68,1.65,.45,0x10111a));
      for(let j=0;j<3;j++){
        const face=at(track,i,x,5.56+j*.49,.18,.18,.09,j?0x312833:0x4affac);
        face[0]-=track.tan[i].x*.25;
        face[2]-=track.tan[i].z*.25;
        signals.push(face);
      }
    }
    base.push(at(track,i,0,7.12,17.65,.21,.24,0x283243));
  }
  scatter(scene,cube,solid(),paint,false);
  scatter(scene,new T.CylinderGeometry(1,1,1,14).rotateX(Math.PI/2),luminous(),signals,false);
  // Elevated rail spans, concrete columns, steel fascias and downlights.
  for(const start of [20,177,314,518,652])for(let j=0;j<3;j++){
    const i=start+j*5;
    for(const side of [-1,1]){
      base.push(at(track,i,side*10.7,5.6,1.3,11.5,1.6,0x576070));
      neon.push(at(track,i,side*6.2,10.09,.24,.12,track.ds*5.1,0x67cfff));
    }
    base.push(at(track,i,0,11.05,26,1.75,track.ds*5.2,0x293345));
    for(let k=0;k<5;k++)base.push(at(track,i+k,0,9.94,24,.29,.24,0x535467));
  }
  buildings.forEach((list,i)=>scatter(scene,cube,new T.MeshBasicMaterial({map:windows(random,i)}),list,false));
  scatter(scene,cube,solid(),base,!low);
  streetSigns(scene,track,neon);
  scatter(scene,cube,luminous(),neon,false);
  panels.forEach((items,i)=>scatter(scene,cube,new T.MeshBasicMaterial({map:shopFront(random,i)}),items,false));
  const sheen=paintTexture(256,(c,n)=>{
    for(let y=0;y<n;y++){
      const fade=Math.sin(y*Math.PI/n)**2;
      for(let j=0;j<42;j++){
        const dx=(random()+random()-1);
        c.fillStyle='rgba(255,255,255,'+(.18*fade*(1-Math.abs(dx)))+')';
        c.fillRect((.5+dx*.45)*n,y,random()*14,1);
      }
    }
  });
  scatter(scene,new T.PlaneGeometry().rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    map:sheen,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.54
  }),pools,false);
  const beam=new T.SpotLight(0xffefd8,236,78,.68,.92,1.38);
  scene.add(beam,beam.target);
  if(neonLoop)lightTunnels(scene,track);
  const trains=addMetro(scene,track);
  return (p,yaw,slope,time)=>{
    trains(time);
    const x=-Math.sin(yaw),z=-Math.cos(yaw);
    beam.position.set(p.x+x*2.3,p.y+.91,p.z+z*2.3);
    beam.target.position.set(p.x+x*22,p.y+22*slope,p.z+z*22);
  };
}

export function addRoadFurniture(scene,track,width,night){
  const mounts=[];
  for(const side of [-1,1]){
    const signs=[];
    const map=paintTexture(128,(c,n)=>{
      c.fillStyle='#10131b';c.fillRect(0,0,n,n);
      c.fillStyle=night?'#72edff':'#ffbd37';
      c.translate(64,64);c.scale(side,1);
      c.beginPath();c.moveTo(-50,-54);c.lineTo(-7,-54);c.lineTo(49,0);
      c.lineTo(-7,54);c.lineTo(-50,54);c.lineTo(5,0);c.fill();
    });
    for(const note of track.notes){
      if((note.side==='LEFT'?-1:1)!==side)continue;
      for(const delta of [-5,-2,1,4]){
        const i=(note.i+delta+track.N)%track.N;
        const x=-side*(width+1.5);
        signs.push(at(track,i,x,2.33,1.39,1.34,.1,0xffffff,-side*.29));
        mounts.push(at(track,i,x,1.09,.088,2.19,.088,0x55565a));
      }
    }
    scatter(scene,cube,new T.MeshBasicMaterial({map}),signs,false);
  }
  scatter(scene,cube,solid(),mounts);
}

// Narrow ledges and alternating sandstone beds run all the way around
// each erosion column. Keep the widest foot away from other road sections.
function sandstone(scene,track,width,bank,clear){
  const random=seeded(511);
  const rock=paintTexture(512,(c,n)=>{
    for(let y=0;y<n;y++){
      const tone=.78+random()*.18+.08*Math.sin(y*.091);
      c.fillStyle='rgb('+[239,173,122].map(v=>v*tone).join(',')+')';
      c.fillRect(0,y,n,1);
    }
    for(let i=0;i<5300;i++){
      c.fillStyle=random()<.5?'#703e201c':'#ffefcb17';
      c.fillRect(random()*n,random()*n,1+random()*8,random()*18);
    }
  });
  const geo=new T.CylinderGeometry(1,1,1,40,36);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)+.5;
    const angle=Math.atan2(z,x);
    const r=(1-.29*Math.min(1,y*3)+.018*Math.sin(y*28)+.023*Math.sin(y*71)+.05*Math.max(0,y-.85)*6)*
      (1+.089*Math.sin(angle*5+y)+.052*Math.cos(angle*9)+.065*Math.sin(17*angle+y*1.2));
    pos.setXYZ(i,x*r,y-.5+y*.024*Math.sin(5*angle)*Math.hypot(x,z),z*r);
  }
  geo.computeVertexNormals();
  const cliffs=[],arms=[],stems=[],caps=[],rubble=[];
  for(const side of [-1,1])for(let i=0;i<track.N;i+=3){
    if(i%9===0){
      const size=9+random()*22,h=12+random()*49;
      const p=at(track,i,side*(size*1.3+16+random()*52),0,1,1,1);
      if(clear(p[0],p[2],size*1.28+10)){
        for(let j=0;j<18;j++){
          const phase=j*2.4,r=size*(.74+random()*.31);
          const x=p[0]+Math.sin(phase)*r,z=p[2]+Math.cos(phase)*r,w=size*(.11+.3*random());
          if(clear(x,z,10+w))rubble.push([x,0,z,w,w*(.51+random()),w,phase,0xc5794f]);
        }
        cliffs.push([p[0],h*.5-2,p[2],size,h,size*.78,random()*6,random()<.45?0xdb8754:0xc06c43]);
      }
    }
    if(random()>.56||track.jumps.some(([crest])=>Math.abs(crest-i-65/track.ds)<2))continue;
    const d=random()*.54+.1,h=1.2+random()*3.4,x=side*(width+16*d);
    const base=bank(i,d,side);
    const color=random()>.5?0x557342:0x617446;
    const cactus=(a,y,r,t)=>at(track,i,x+a,base+y,r,t,r,color);
    stems.push(cactus(0,.45*h,.064*h,1.1*h));
    caps.push(cactus(0,h,.064*h,.074*h));
    for(const sign of [-1,1]){
      const y=h*(.34+random()*.33),len=h*(.16+random()*.11);
      arms.push(at(track,i,x+sign*h*.09,base+y,h*.22,h*.071,h*.073,color));
      stems.push(cactus(sign*h*.18,y+len*.5,.045*h,len+.041*h));
      caps.push(cactus(sign*h*.18,y+len,.045*h,.06*h));
    }
  }
  // Smaller scree slopes break up the open flats between large outcrops.
  for(let i=0;i<track.N;i+=4)for(const sign of [-1,1]){
    const p=at(track,i,sign*(24+random()*40),0,1,1,1);
    if(!clear(p[0],p[2],26))continue;
    for(let k=0;k<13;k++){
      const w=.3+random()**3*5.3;
      rubble.push([p[0]+random()*19-9,-.1,p[2]+random()*19-9,w,w*(.43+random()*.4),w*1.42,random()*6,0xe88d56]);
    }
  }
  const sandstoneMat=new T.MeshStandardMaterial({map:rock,roughness:1});
  scatter(scene,geo,sandstoneMat,cliffs);
  scatter(scene,new T.DodecahedronGeometry(1,0),sandstoneMat,rubble);
  scatter(scene,new T.CylinderGeometry(.88,1,1,9),solid(),stems);
  scatter(scene,new T.SphereGeometry(1,8,6),solid(),caps);
  scatter(scene,cube,solid(),arms);
}

function cableCars(scene,track,width){
  const steel=[],poles=[],cars=[];
  for(let i=0;i<track.N;i+=4)for(const side of [-1,1]){
    const x=(width+.46)*side;
    poles.push(at(track,i,x,1.14,.066,2.26,.066,0xf13d0c),at(track,i,x,2.17,.08,.16,.08,0xffffff));
  }
  for(const i of [27,143,261,374,492,604]){
    const center=track.pos[i],axis=track.right[i];
    for(const side of [-1,1]){
      steel.push(at(track,i,side*15,5.7,.64,16,.72,0x46505e),
        at(track,i,side*15,13.54,1,.54,6.6,0x363e48),
        at(track,i,side*15,.6,1.44,5.4,1.41,0x888886));
      const line=at(track,i,0,13.82,340,.07,.07,0x313744);
      const height=center.y+14;
      const station=at(track,i,side*166,height/2-center.y-.2,9,height,10,0x44434c);
      if(track.pos.every(p=>Math.hypot(p.x-station[0],p.z-station[2])>17)){
        steel.push(station,at(track,i,side*166,14.4,11,1.2,11,0xb32a1b),
          at(track,i,side*166,15.07,11.2,.22,11.2,0xe5eaf2),
          at(track,i,side*166,11.32,9.1,2.45,10.1,0x172d46));
        for(let j=-4;j<=4;j+=2){
          const beam=at(track,i,side*166,11.32,9.25,2.63,.12,0xd2d6e2);
          beam[0]+=track.tan[i].x*j;beam[2]+=track.tan[i].z*j;
          steel.push(beam);
        }
      }
      line[0]+=track.tan[i].x*side*2.6;line[2]+=track.tan[i].z*side*2.6;
      steel.push(line);
      const group=new T.Group();
      const panel=(x,y,z,w,h,d,color)=>{
        const m=new T.Mesh(cube,new T.MeshStandardMaterial({color,roughness:.42}));
        m.scale.set(w,h,d);m.position.set(x,y,z);group.add(m);
      };
      panel(0,-.88,0,.12,1.77,.14,0x333f49);
      panel(0,-1.65,0,3.13,.24,2.18,0xdf3a1b);
      panel(0,-2.43,0,2.91,1.42,1.95,0x203747);
      panel(0,-3.4,0,3,.59,2,0xc72519);
      panel(0,-3.09,0,3.02,.11,2.02,0xf9f3e5);
      for(const x of [-1.42,-.48,.48,1.42])panel(x,-2.41,0,.069,1.43,2,0xd9e5e8);
      group.rotation.y=track.yaw[i];scene.add(group);
      const origin=center.clone().addScaledVector(track.tan[i],side*2.6);origin.y+=13.82;
      cars.push({group,origin,axis,side,i});
    }
  }
  scatter(scene,cube,solid(),[...steel,...poles]);
  return t=>{
    for(const car of cars){
      const x=((t*4.7+car.i*7+174+car.side*11)%332)-166;
      car.group.position.copy(car.origin).addScaledVector(car.axis,x*car.side);
    }
  };
}

function lightTunnels(scene,track){
  const vault=[],lights=[];
  // The covered sections sit between crossings on the three straights.
  for(const [start,end,color] of [[57,94,0x32eaff],[364,407,0xff4c9d],[530,561,0xff8421]]){
    for(let i=start;i<=end;i++){
      const depth=track.ds*1.19;
      vault.push(at(track,i,0,8.1,18,.72,depth,0x1e2333));
      for(const side of [-1,1]){
        vault.push(at(track,i,side*8.44,3.8,.57,8.4,depth,0x273242));
        lights.push(at(track,i,side*8.1,1.66,.14,.16,depth,color),
          at(track,i,side*5.74,7.64,.25,.14,depth,0xd0f9ff));
        if((i-start)%2===0){
          vault.push(at(track,i,side*8,4.18,.46,7.8,.64,0x4c5361));
          lights.push(at(track,i,side*7.76,4.37,.15,6.33,.26,color));
        }
      }
      if((i-start)%2===0)lights.push(at(track,i,0,7.51,15.7,.16,.26,color));
    }
  }
  scatter(scene,cube,solid(),vault);
  scatter(scene,cube,luminous(),lights,false);
}
