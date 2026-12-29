import * as T from 'three';
import { seeded, paintTexture } from '../../shared/art.js';
import { buildRoadGeometry, ribbon } from '../road-geometry.js';
import { alpineRoadHeight, alpineShoulderProfile } from '../road-profile.mjs';
import { solid, shift } from './shapes.js';

export function terrain(ctx){
  const {scene,snow,urban,theme,track,hw,span,box,wet}=ctx;
  const spacing=theme.water?8:12,margin=165;
  const cols=Math.ceil((span.x+margin*2)/spacing)+1,rows=Math.ceil((span.y+margin*2)/spacing)+1;
  const minX=box.min.x-margin,minZ=box.min.y-margin;
  const g=new T.PlaneGeometry((cols-1)*spacing,(rows-1)*spacing,cols-1,rows-1).rotateX(-Math.PI/2)
    .translate(minX+(cols-1)*spacing/2,0,minZ+(rows-1)*spacing/2);
  const pos=g.attributes.position,nearest=new Float32Array(pos.count).fill(Infinity),index=new Uint16Array(pos.count);
  const radius=Math.ceil(132/spacing);
  for(let i=0;i<track.N;i+=2){
    const p=track.pos[i],cx=Math.round((p.x-minX)/spacing),cz=Math.round((p.z-minZ)/spacing);
    for(let z=Math.max(0,cz-radius);z<=Math.min(rows-1,cz+radius);z++){
      for(let x=Math.max(0,cx-radius);x<=Math.min(cols-1,cx+radius);x++){
        const k=z*cols+x,d=Math.hypot(pos.getX(k)-p.x,pos.getZ(k)-p.z);
        if(d<nearest[k]){nearest[k]=d;index[k]=i;}
      }
    }
  }
  const colors=[],grass=new T.Color(theme.ground);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),d=nearest[i],j=index[i],p=track.pos[j],r=track.right[j];
    const side=Math.sign((x-p.x)*r.x+(z-p.z)*r.z);
    const inlet=ctx.courseKey==='lake'&&x<-100&&((x+162)/181)**2+((z-98)/152)**2<1;
    const water=inlet||wet(j,side)&&Number.isFinite(d)||
      !Number.isFinite(d)&&(ctx.courseKey==='lake'&&box.containsPoint(new T.Vector2(x,z))||ctx.courseKey==='cape'&&x<box.min.x);
    const fold=Math.sin(x*.031+Math.sin(z*.03))*Math.cos(z*.025);
    const base=snow?34+22*Math.sin(z*.002):urban?0:Math.max(0,fold+.4)*12;
    const f=T.MathUtils.smoothstep(d,hw+2,water?hw+10:103);
    pos.setY(i,T.MathUtils.lerp(p.y-.76,water?-5:base,f));
    const c=grass.clone().multiplyScalar(.95+.14*fold+.055*Math.sin(x*.29+z*.1));
    c.lerp(new T.Color(0x305576),.22*(1-f));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const land=new T.Mesh(g,solid());
  land.material.vertexColors=true;
  land.name='cartoon-terrain';
  land.receiveShadow=true;
  scene.add(land);
  return {positions:pos.array,columns:cols,rows,spacing,minX,minZ};
}

function surfacePaint(gravel){
  const map=paintTexture(gravel?512:1024,(c,n)=>{
    const r=seeded(792);
    const g=c.createLinearGradient(0,0,n,0);
    for(const [x,col] of [[0,'#a9a2ba'],[.045,'#ddd9e9'],[.25,'#fff9fa'],[.5,'#f4f4ff'],
      [.75,'#fff9fa'],[.955,'#ddd9e9'],[1,'#a9a2ba']])g.addColorStop(x,col);
    c.fillStyle=g;c.fillRect(0,0,n,n);
    for(let k=0;k<(gravel?42000:94000);k++){
      c.fillStyle=k%3?'rgba(75,63,95,.063)':'rgba(255,255,255,.22)';
      c.fillRect(r()*n,r()*n,.6+r()*(gravel?2:1),.7+r()*(gravel?2:15));
    }
    if(gravel){
      c.fillStyle='rgba(118,84,81,.1)';
      for(let k=0;k<910;k++){
        c.beginPath();c.ellipse(r()*n,r()*n,1+r()*4,1+r()*2,r()*3.14,0,Math.PI*2);c.fill();
      }
    }
  });
  map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}

// A mottled wash and small blades break up the flat shoulder between
// the painted curb and the guardrail. The canvas repeats every five metres.
function turf(){
  const map=paintTexture(256,(c,n)=>{
    const dice=seeded(457);
    c.fillStyle='#f9ffef';c.fillRect(0,0,n,n);
    for(let i=0;i<4900;i++){
      const x=dice()*n,y=dice()*n,s=i<310?10:1;
      c.fillStyle=i%3?'rgba(91,125,40,.07)':'rgba(255,254,153,.22)';
      c.beginPath();c.ellipse(x,y,s*(1+dice()),s*(1+dice()*3),dice()*3,0,Math.PI*2);c.fill();
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.x=4;map.anisotropy=4;
  return map;
}

export function circuit(ctx){
  const {scene,snow,track,hw,theme,gravel,batch,place,wet,gridSlot,GRID_SIZE}=ctx;
  const {ds,N}=track;
  function strip(geometry,color,map=null){
    const m=new T.Mesh(geometry,solid(color));
    m.material.map=map;m.receiveShadow=true;scene.add(m);
    return m;
  }
  const road=snow?ribbon(scene,track,8,(i,u)=>{
    const x=(u*2-1)*hw;return [x,alpineRoadHeight(x,hw),u];
  },solid(theme.road)):strip(buildRoadGeometry(track,hw*2,0,12),theme.road);
  road.name='racing-surface';
  road.material.map=surfacePaint(gravel);
  const curb=paintTexture(128,(c,n)=>{
    c.fillStyle='#fffbf4';c.fillRect(0,0,n,n);c.fillStyle=snow?'#368cff':'#fd374f';c.fillRect(0,0,n,n/2);
    const g=c.createLinearGradient(0,0,n,0);
    for(const [x,col] of [[0,'#4d295b88'],[.16,'#ffeaff44'],[.73,'#fff0'],[1,'#47396866']])g.addColorStop(x,col);
    c.fillStyle=g;c.fillRect(0,0,n,n);
  });
  curb.wrapT=T.RepeatWrapping;curb.anisotropy=4;
  const banks=new Map(),grass=snow||ctx.urban?null:turf();
  const {stands}=ctx;
  const timber=[[.121,.47,.53],[-.088,.47,.62],[-.136,.508,.77],[-.136,.747,1],
    [-.095,.797,1.42],[.107,.797,1.28],[.14,.755,.93],[.14,.49,.7],[.121,.47,.53]];
  const posts=batch('rail posts',new T.BoxGeometry(),{shadow:true});
  const marks=batch('track paint',new T.BoxGeometry());
  for(const side of [-1,1]){
    const bank=solid(theme.shoulder);
    bank.vertexColors=true;bank.map=grass;
    // Tint under the rail and along the tree roots, even with shadows off.
    const shoulder=ribbon(scene,track,12,(i,t)=>{
      if(snow){const p=alpineShoulderProfile(i,t,side,hw);return [p.lateral,p.height,t];}
      const shore=wet(i,side),d=t*18;
      const y=shore?-.048-T.MathUtils.smoothstep(d,3.4,18)*(track.pos[i].y+2.8):-.05-.87*t*t;
      const shade=1-.32*Math.exp(-((d-1.36)**2))-.32*t+.09*Math.sin(i*.37+t*6)+.07*Math.cos(i*1.87-t*5);
      return [side*(hw+d),y,t,shade];
    },bank);
    banks.set(side,shoulder.geometry.attributes);
    if(snow){
      // Follow the rise of the snowbank, including at the bridge.
      const paint=solid();
      paint.map=curb;
      ribbon(scene,track,2,(i,u)=>{
        const x=hw-.36+u*.34;
        return [side*x,alpineRoadHeight(x,hw)+.018,u];
      },paint);
    }else{
      strip(buildRoadGeometry(track,.194,.018,2,side*(hw-.27)),gravel?0xfff4cb:0xffcc46);
      const m=solid();
      m.map=curb;
      const lip=[[0,.01],[.038,.089],[.11,.138],[.22,.153],[.72,.153],[.88,.132],[.96,.078],[.99,.01]];
      ribbon(scene,track,7,(i,u)=>{
        const [d,h]=lip[Math.round(u*7)];
        return [side*(hw-.17+d),h,d];
      },m);
    }
    // Omit timber in front of the spectator walls and put a capped
    // support at the end of every run, even between regular posts.
    const gaps=new Set();
    if(!gravel){
      const finish=solid(0xe59250);
      finish.vertexColors=true;
      const rail=ribbon(scene,track,8,(i,u)=>{
        const [x,y,value]=timber[u*8];
        return [side*(hw+1.43+x),y,u,value];
      },finish);
      const geo=rail.geometry,indices=geo.index.array,span=indices.length/N;
      const kept=[];
      for(let i=0;i<N;i++){
        const covered=stands.some(s=>{
          const gap=Math.abs(i+.5-s.i);
          return s.side===side&&Math.min(gap,N-gap)*ds<10;
        });
        if(covered)gaps.add(i);
        else kept.push(...indices.subarray(i*span,(i+1)*span));
      }
      geo.setIndex(kept);
    }
    for(let i=0;i<N;i++){
      const before=gaps.has((i+N-1)%N),after=gaps.has(i);
      const end=before!==after;
      if(!end&&(i%2||after))continue;
      const p=place(i,side*(hw+(end?1.43:1.59)),snow?.69:.38);
      posts(p,end?.38:.28,snow?1.47:.91,.32,track.yaw[i],gravel?0xfff6ce:0x3660b7);
      posts(shift(p,0,snow?.72:.43,0),end?.42:.308,.075,.36,track.yaw[i],gravel?theme.accent:0x638ee4);
    }
  }
  if(!gravel)for(let i=0;i<N;i+=4)marks(place(i,0,.016),.158,.012,4.4,track.yaw[i],0xfdf1ef);
  for(let x=0;x<16;x++)for(let z=0;z<3;z++){
    const p=place(0,(x+.5)/16*hw*2-hw,.031).addScaledVector(track.tan[0],(z-1)*.6);
    marks(p,hw*2/16,.018,.6,track.yaw[0],(x+z)%2?0x202333:0xffffff);
  }
  for(let i=0;gridSlot&&i<GRID_SIZE;i++){
    const {s,lat}=gridSlot(i),j=track.sToIdx(s);
    marks(place(j,lat,.028),1.6,.018,.35,track.yaw[j],0xe6e7e5);
  }

  // Bake cool contact shading into the verge vertices. No extra render
  // targets, decals or per-frame work. The ribbon has a shared finish seam.
  function groundShade(i,side,point,radius){
    const {position,color}=banks.get(side);
    const reach=Math.ceil(radius/ds)+1;
    for(let n=i-reach;n<=i+reach;n++){
      const j=(n+N)%N;
      for(let col=0;col<=12;col++){
        const k=j*13+col;
        const d2=(position.getX(k)-point.x)**2+(position.getZ(k)-point.z)**2;
        if(d2>=radius**2)continue;
        const ao=(1-d2/radius**2)**2;
        color.setXYZ(k,Math.max(.28,color.getX(k)*(1-.56*ao)),Math.max(.31,color.getY(k)*(1-.48*ao)),
          Math.max(.36,color.getZ(k)*(1-.2*ao)));
        if(!j)color.copyAt(N*13+col,color,k);
      }
    }
  }
  for(const {i,side,center} of stands){
    for(const x of [-7,0,7]){
      const p=center.clone().addScaledVector(track.tan[i],x);
      groundShade(i,side,p,8);
    }
  }
  return groundShade;
}
