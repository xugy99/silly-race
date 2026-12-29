import * as T from 'three';
import { paintTexture, seeded } from '../../shared/art.js';
import { sculpt, shift, tau, solid } from './shapes.js';

function palms({batch,rand}){
  const stem=batch('curved palm trunks',sculpt(9,[[-.31,1.2,0x875452],[0,1,0xb47656],[.39,.68,0xe5af76],
    [.7,.52,0xc78450],[.94,.81,0xa26241]],v=>{v.x=3.4*v.y*v.y;}),{shadow:true});
  const blade=new T.PlaneGeometry(1,1,4,14);
  const a=blade.attributes.position,colors=[];
  for(let i=0;i<a.count;i++){
    const t=a.getY(i)+.5,w=a.getX(i);
    const rim=Math.abs(w)>.4;
    const width=Math.sin(Math.PI*t)**.68*(rim&&i%2?.77:1);
    a.setXYZ(i,w*width,t*(1-t)*.78-.14*t*t-Math.abs(w)*.21*width,t);
    const c=new T.Color(0x366e4c).lerp(new T.Color(0xade340),t);
    c.multiplyScalar(1.2-Math.abs(w)*.55);
    colors.push(c.r,c.g,c.b);
  }
  blade.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  blade.computeVertexNormals();
  const leaf=batch('palm fronds',blade,{shadow:true});
  const coconut=batch('coconuts',new T.SphereGeometry(1,7,5),{range:95});
  return (p,h)=>{
    const yaw=rand(0,tau),w=h*.04;
    stem(p,w,h,w,yaw);
    const q=shift(p,Math.cos(yaw)*w*3.0,h*.93,-Math.sin(yaw)*w*3.0);
    for(let j=0;j<9;j++){
      const r=h*rand(.28,.447);
      leaf(q,r*.45,r*(j%2?1.74:.86),r,yaw+j*2.4);
      if(j<3)coconut(shift(q,.29*Math.sin(j*2),-.23,.29*Math.cos(j*2)),.25,.33,.25,0,0xac6b32);
    }
  };
}

function cherryTrees({batch,theme,rand},grove){
  const petals=grove.leaves.clone();
  const color=petals.attributes.color;
  for(let j=0;j<color.count;j++){
    const y=petals.attributes.position.getY(j);
    const c=new T.Color(0xa595bb).lerp(new T.Color(0xfff3ff),T.MathUtils.smoothstep(y,-.8,.45));
    color.setXYZ(j,c.r,c.g,c.b);
  }
  const small=sculpt(7,[[-.8,0,0xa595bb],[-.24,.96,0xd798cc],[.52,.84,0xffddf7],[.99,0,0xfff3ff]]);
  const bloom=batch('blossom sprays',petals,{shadow:true,distant:small,range:103});
  const spray=batch('cherry blossom clusters',small,{range:85});
  const lantern=batch('festival lanterns',sculpt(12,[[-1,.44,0xe4b441],[-.83,.46,0x763744],
    [-.71,.73,0xff5346],[0,1,0xffb167],[.71,.73,0xff5346],[.83,.46,0x763744],[1,.42,0xffc55a]]),{range:120});
  const branch=batch('cherry branches',sculpt(7,[[0,1,0x66374b],[.49,.78,0x93444e],[1,.5,0x8e5755]],
    v=>{v.x=6.3*v.y**1.24;}),{range:204});
  return (p,h,i)=>{
    const a=rand(0,tau);
    grove.wood(p,h*.046,h,h*.046,a);
    for(let j=0;j<5;j++){
      const yaw=a+j*2.4,w=j===0?0:.2*h;
      const q=shift(p,w*Math.cos(yaw),h*(j===0?.87:rand(.61,.73)),-w*Math.sin(yaw));
      if(j)branch(shift(p,0,h*.29,0),h*.032,q.y-p.y-h*.29,h*.032,yaw);
      bloom(q,h*.221,h*.187,h*.233,yaw,theme.trees[(i+j)%3]);
      for(let k=0;k<4;k++){
        const angle=yaw+k*1.61;
        spray(shift(q,Math.sin(angle)*h*.16,-.07*h,Math.cos(angle)*h*.16),
          h*.112,h*.086,h*.105,angle,theme.trees[(j+k)%3]);
      }
      if(j===1&&i%3===0)lantern(shift(q,0,-.177*h,0),.31,.49,.31,0);
    }
  };
}

function saguaros({batch,theme,rand}){
  const stem=batch('ribbed cacti',sculpt(16,[[-.42,.82,0x678698],[.07,1,0xaae5ad],[.67,.95,0xd8ffbb],
    [.934,.88,0xf8ffd1],[.984,.6,0xfaffdb],[1,0,0xffffea]],
    v=>{v.r*=1+.073*Math.sin(4*v.a);}),{shadow:true});
  const arm=batch('cactus arms',sculpt(10,[[0,.46,0x719998],[.08,1,0xcef290],[.28,.97,0xe3ffad],
    [.91,.92,0xfffabc],[1,0,0xfffccc]],v=>{v.x=Math.sin(Math.min(1,v.y*2.6)*Math.PI*.5)*3.55;}));
  const flower=batch('cactus blossoms',new T.SphereGeometry(1,7,5),{range:112});
  return (p,height,i)=>{
    const h=height*.51,w=h*.078,c=theme.trees[i%3],yaw=rand(0,tau);
    stem(p,w,h,w,yaw,c);
    for(const side of [-1,1]){
      const y=rand(.28,.51),length=h*rand(.23,.48);
      arm(shift(p,0,h*y,0),w*.72,length,w*.72,yaw+(side===1?Math.PI:0),c);
    }
    flower(shift(p,0,h,0),w*.58,.127,w*.59,0,0xfe4562);
  };
}

function windows(neon){
  const map=paintTexture(128,(c,n)=>{
    const r=seeded(947);
    const gradient=c.createLinearGradient(0,0,0,n);
    gradient.addColorStop(0,neon?'#635bb8':'#769ed4');
    gradient.addColorStop(1,neon?'#b47fde':'#c2e7fa');
    c.fillStyle=gradient;c.fillRect(0,0,n,n);
    for(let i=0;i<6;i++)for(let j=0;j<6;j++){
      c.fillStyle=r()<.09?neon?'#ff91d8':'#fff1bd':'rgba(42,62,132,.42)';
      c.fillRect(i*21+4,j*21+3,15,12);
      c.fillStyle='#ffffff73';c.fillRect(i*21+4,j*21+3,15,2);
    }
  });
  map.wrapT=T.RepeatWrapping;
  map.repeat.y=3;
  return map;
}

function towers(ctx,grove){
  const {track,batch,courseKey,rand,theme,hw,place}=ctx;
  const neon=courseKey==='neon',orbit=courseKey==='orbit';
  const glass=solid();
  glass.map=windows(neon);
  const core=neon?new T.CylinderGeometry(.78,1,1,22):new T.BoxGeometry();
  const tower=batch('glazed towers',core,{material:glass,shadow:true});
  const ledge=batch('terrace trim',neon?new T.CylinderGeometry(1,1,1,22):new T.BoxGeometry());
  const dome=batch('observatories',new T.SphereGeometry(1,16,10),{shadow:true});
  const spire=batch('spires',new T.CylinderGeometry(.2,1,1,8));
  const ring=batch('light rings',new T.TorusGeometry(1,.049,6,36).rotateX(Math.PI/2),
    {material:new T.MeshBasicMaterial()});
  const rocket=batch('launch vehicles',sculpt(16,[[0,1,0x343b67],[.1,.87,0x96a5d0],[.13,.97,0xef6c33],
    [.15,.97,0xffffff],[.52,.97,0xfdfdff],[.53,.97,0x188ad7],[.61,.97,0x188ad7],[.62,.97,0xffffff],
    [.78,.97,0xf6fbff],[.86,.83,0xff5247],[.97,.39,0xef3642],[1,0,0xf6563b]]),{shadow:true});
  for(let i=0;i<track.N;i+=5)for(const side of [-1,1]){
    if(rand(0,1)<.21)continue;
    const p=place(i,side*rand(34,74),-2),h=rand(15,74),w=rand(9,17),yaw=track.yaw[i];
    if(!track.farFromTrack(p.x,p.z,hw+w+4))continue;
    if(orbit){
      if(i%20===0){
        rocket(p,3.25,48,3.25,0);
        for(const s of [-1,1])rocket(shift(p,s*4.51,0,0),1.69,30,1.69,0);
      }else{
        dome(p,w,w*.78,w,yaw,0x88cddf);
        ring(shift(p,0,w*.52,0),w*.78,3,w*.78,yaw,0xfef4ca);
        spire(shift(p,0,w*.96,0),.57,w*.76,.57,0,theme.accent);
      }
      continue;
    }
    const width=w*(neon?.59:1);
    const glassTint=[0xbce9fa,0xffebd1,0xe0ceff,0xbaffe8][i%4];
    tower(shift(p,0,h*.5,0),width,h,width,yaw,glassTint);
    const accent=neon?(i%2?0x6af8ff:0xff68d5):0xfff2df;
    for(let j=1;j<=4;j++){
      const r=width*(neon?1.045-.055*j:1.055);
      ledge(shift(p,0,h*j/4,0),r,.64,r,yaw,j%2?accent:0xc4e1ff);
    }
    // Recessed entrances, an arcade awning and a pale roof garden.
    ledge(shift(p,0,3.25,0),width*1.08,6.5,width*1.08,yaw,0x47538a);
    ledge(shift(p,0,6.26,0),width*1.23,.79,width*1.23,yaw,i%2?accent:0xff996d);
    if(!neon&&i%2){
      tower(shift(p,0,h+4,0),w*.66,8,w*.66,yaw,glassTint);
      ledge(shift(p,0,h+8,0),w*.72,.64,w*.72,yaw,accent);
    }
    if(neon)ring(shift(p,0,h+1.33,0),width*.83,6,width*.83,yaw,accent);
    else ledge(shift(p,0,h+1,0),w*.73,2,w*.73,yaw,theme.accent);
    if(i%3===0)spire(shift(p,0,h+4,0),.38,8,.38,0,0xfdf6e3);
  }
  const crown=batch('avenue trees',grove.leaves,{shadow:true});
  const lamp=batch('street lamps',sculpt(10,[[-.24,1,0x263465],[.11,1,0x394587],[.16,.45,0x92bafc],
    [.78,.32,0xe0e3ff],[.91,.35,0x9aafff],[1,.34,0x6d79c2]],
    v=>{v.x=4.6*T.MathUtils.smoothstep(v.y,.72,1);}),{range:220});
  const light=batch('porcelain shades',sculpt(12,[[-1,0,0xffca62],[-.42,.83,0xfff6c5],[0,1,0xffffff],
    [.13,1.08,0x385284],[.94,.58,0x687b9f],[1,0,0x66719a]]),{range:220});
  const planter=batch('promenade',new T.BoxGeometry(),{range:255});
  for(let i=0;i<track.N;i+=4)for(const side of [-1,1]){
    if(ctx.stands.some(s=>s.side===side&&Math.abs(i-s.i)*track.ds<16))continue;
    const p=place(i,side*(hw+4.9),0),yaw=track.yaw[i];
    if(!track.farFromTrack(p.x,p.z,hw+4.4))continue;
    planter(p,2.1,1.12,6.6,yaw,theme.accent);
    planter(shift(p,0,.57,0),2.24,.2,6.78,yaw,0xf8f3ff);
    for(const j of [-2,0,2]){
      const q=shift(p,0,.88,0).addScaledVector(track.tan[i],j);
      crown(q,1.06,.73,1.63,yaw,theme.trees[(i+4+j)%3]);
    }
    if(i%8===0){
      lamp(p,.31,6,.31,yaw+(side===1?Math.PI:0));
      light(place(i,side*(hw+3.47),6),.54,.34,.54,yaw);
    }
    ctx.groundShade(i,side,p,5.3);
  }
  return (p,h,i)=>{
    if(i%3)return;
    grove.wood(p,.38,h*.57,.38,0);
    crown(shift(p,0,h*.41,0),2.39,2.04,2.22,i,theme.trees[Math.floor(i/3)%3]);
  };
}

function cabins({batch,place,track,hw,snow,rand}){
  const timber=batch('chalets',new T.BoxGeometry(),{shadow:true});
  const roof=batch('gable roofs',new T.CylinderGeometry(1,1,1,3).rotateZ(Math.PI/2).rotateX(-Math.PI/2),{shadow:true});
  for(let i=23;i<track.N;i+=53){
    const side=rand(0,1)>.5?1:-1,yaw=track.yaw[i];
    const p=place(i,side*(hw+19),0);
    if(!track.farFromTrack(p.x,p.z,hw+10))continue;
    timber(p,8,8,9,yaw,0xa65138);
    roof(shift(p,0,5.24,0),10,3.1,6.83,yaw,snow?0xf0fbff:0x2c6783);
    const chimney=p.clone().addScaledVector(track.right[i],2.6*side).addScaledVector(track.tan[i],1.7);
    timber(shift(chimney,0,7.05,0),.91,3.3,.97,yaw,0x914537);
    timber(shift(chimney,0,8.68,0),1.18,.28,1.19,yaw,snow?0xf3faff:0x404b65);
    for(const x of [-2.5,0,2.5]){
      const q=p.clone().addScaledVector(track.tan[i],x).addScaledVector(track.right[i],-4.03*side);
      timber(shift(q,0,2,0),.16,1.65,1.41,yaw,0xffda72);
      timber(shift(q,0,2,0),.21,1.74,.12,yaw,0xfff5e2);
      timber(shift(q,0,2,0),.24,.1,1.51,yaw,0xfff5e2);
      timber(shift(q,0,1.11,0),.49,.17,1.84,yaw,0xfff5e2);
    }
  }
}

export function district(ctx,grove){
  if(ctx.urban)return towers(ctx,grove);
  switch(ctx.courseKey){
    case 'cape':return palms(ctx);
    case 'blossom':return cherryTrees(ctx,grove);
    case 'mesa':return saguaros(ctx);
    case 'forest':
    case 'alpine':cabins(ctx);break;
  }
  return grove.fir;
}
