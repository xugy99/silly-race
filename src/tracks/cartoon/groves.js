import * as T from 'three';
import { sculpt, tau, shift, tint } from './shapes.js';

// Build each whorl from its underside out. The curled lip overhangs a
// narrower collar, with a different pattern of drooping tips at each level.
function boughs(snow,small,broad=false,distant=false){
  const profile=[];
  const palette=snow?[0x29405c,0x284e5a,0x488183,0xd1e8ff,0xffffff,0xf3faff,0xabbfdc]:
    [0x496579,0x608182,0xafcd88,0xe0f68c,0xfffea1,0xf8ffbf,0x8ab18a];
  const folds=distant?[[0,.48,1],[.095,1,3],[1,.19,6]]:small?[[0,.38,0],[.05,1,2],[.32,.9,4],[1,.18,6]]:
    [[.02,.24,0],[0,.81,1],[.035,.97,2],[.115,1,3],[.24,.92,4],[.58,.54,5],[1,.21,6]];
  const layers=broad?[[.22,1,.39],[.441,.826,.374],[.652,.562,.334]]:
    [[.20,1,.30],[.369,.89,.31],[.54,.727,.30],[.704,.48,.276]];
  for(const [i,[base,width,height]] of layers.entries()){
    for(const [t,r,k] of folds){
      const color=tint(palette[k],.75+i*.115);
      profile.push([base+height*t,width*r,color]);
    }
  }
  profile.push([.995,.085,0xfffcc0],[1,.0,0xfffec4]);
  return sculpt(distant?8:small?12:32,profile,(v,row)=>{
    const j=Math.floor(row/folds.length),a=v.a;
    const lobe=Math.cos(a*(distant?3:broad?6:7)+.53*Math.sin(3*a)+j*2.08);
    const drape=.5+.5*lobe;
    const tip=drape**.42;
    const edge=v.r**1.6;
    v.y+=edge*(.046-.078*tip+.012*Math.sin(3*a+j));
    v.r*=.846+.197*tip+.054*Math.cos(a*3+j);
    v.x=(broad?-.283:.154)*v.y*v.y;
    v.z=.063*Math.sin(v.y*6);
    v.c.multiplyScalar(.82+.24*tip+.075*Math.cos(3*a+j));
  });
}

// One continuous fluted trunk with a flared foot and warm light on the bark.
function trunk(){
  return sculpt(12,[[-.2,1.36,0x735044],[.04,1.2,0x845038],[.1,.98,0xb87247],
    [.21,.82,0x995538],[.29,.75,0x55354a],[.68,.41,0x54374a]],v=>{
    v.r*=1+.095*Math.cos(v.a*5);
    v.x=.65*v.y*v.y;
    v.c.multiplyScalar(.92+.19*Math.sin(v.a*5));
  });
}

// Rosettes have arched blades with a darker midrib. One shared mesh
// keeps the near verge detailed without drawing each leaf separately.
function rosette(){
  const geo=new T.BufferGeometry(),positions=[],colors=[],indices=[];
  for(let leaf=0;leaf<8;leaf++){
    const a=leaf*2.4,c=Math.cos(a),s=Math.sin(a);
    for(let j=0;j<5;j++){
      const t=j/4,r=t*(.34+leaf*.074),h=t*(1.63-.061*leaf)-t*t*.81;
      for(let k=-1;k<=1;k++){
        const w=Math.sin(t*Math.PI)*.129*k;
        const v=positions.length/3;
        positions.push(c*r-s*w,h-.32*Math.abs(w),s*r+c*w);
        const color=new T.Color(0x326043).lerp(new T.Color(0xbcd949),t*t);
        color.multiplyScalar(k===0?.79:1);
        colors.push(color.r,color.g,color.b);
        if(j&&k<1)indices.push(v-3,v,v+1,v-3,v+1,v-2);
      }
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

export function plants(ctx){
  const {snow,batch,rand,theme,LOWFX}=ctx;
  const wood=batch('bark',trunk(),{shadow:true});
  const limb=batch('pine branches',sculpt(6,[[0,1,0x89543b],[.45,.72,0x77402d],[1,.26,0x54394b]],
    v=>{v.x=v.y*5;v.y=v.y*v.y;}),{range:56,shadow:true});
  // Keep the number of tiers and the lean as trees recede. The distant
  // mesh drops the rolled edges hidden below a pixel at road speed.
  function stand(name,broad){
    return batch(name,boughs(snow,LOWFX,broad),{
      shadow:true,range:82,distant:boughs(snow,true,broad,true)
    });
  }
  const spruce=stand('scalloped firs',false),firs=stand('broad firs',true);
  // Distant groves share a compact silhouette, including the trunk.
  const ridge=batch('island pines',sculpt(7,[[-.19,.14,0x806769],[.15,.16,0x9d8367],
    [.17,.98,0x839da1],[.27,1,0xd4e99a],[.47,.58,0x9aad91],[.43,.81,0xc6dc96],
    [.69,.41,0xcceca6],[.64,.59,0xd3eca4],[1,0,0xfff5bc]],
    v=>{v.y+=v.r*.023*Math.sin(3*v.a);v.x=.1*v.y;}));
  const leaves=sculpt(12,[[-.79,.18,0x646680],[-.42,.88,0x8d9c96],[.06,1,0xceeca7],
    [.6,.78,0xf4ffc8],[.91,.42,0xffffca],[1,0,0xfffacb]],
    v=>{v.r*=1+.12*Math.sin(4*v.a+v.y);v.y+=.11*v.r*Math.cos(3*v.a);});
  const bush=batch('billowing hedges',leaves,{range:146,shadow:true});
  const shrub=batch('leaf clusters',leaves,{range:215});
  const grass=batch('verge rosettes',rosette(),{range:82});
  const tuft=batch('flower beds',new T.SphereGeometry(1,6,4),{range:78});
  function fir(p,h,i,distant=false){
    const w=h*(distant?rand(.18,.28):rand(.27,.364)),yaw=rand(0,tau);
    const color=distant?[0x457559,0x438151,0x518c5d][i%3]:snow?0xffffff:theme.trees[i%3];
    if(!distant){
      wood(p,h*.047,h,h*.047,yaw);
      if(!LOWFX)for(let j=0;j<3;j++)limb(shift(p,0,h*.153,0),h*.021,h*.142,h*.021,yaw+j*2.1);
    }
    const crown=distant?ridge:i%3===1?firs:spruce;
    // Leave space for the tips to lean out on tighter bends.
    const width=!distant&&!ctx.track.farFromTrack(p.x,p.z,ctx.hw+w*1.2)?w*.83:w;
    crown(p,width,h,width*.94,yaw,color);
  }
  function bed(p,i){
    const s=rand(.55,1.12);
    for(let j=0;j<3;j++){
      const q=shift(p,Math.sin(j*2.1)*s,.18,Math.cos(j*2.1)*s);
      const h=s*rand(.38,.78);
      shrub(q,s*.86,h,s*.72,j,snow?0xe4f7ff:[0x59933b,0x8cb638,0x368756][j]);
      if(snow||LOWFX)continue;
      const petals=[0xffcd23,0xff7370,0xfff7dc,0xff9c31][(i+j)%4];
      const center=shift(q,0,h,0);
      for(let k=0;k<5;k++){
        const a=k*tau/5;
        tuft(shift(center,.129*Math.sin(a),.08*Math.cos(a),.08*Math.cos(a)),.09,.083,.084,a,petals);
      }
      tuft(shift(center,0,.044,-.04),.082,.075,.092,0,0xffaa12);
    }
  }
  function hedge(p,size,i){
    for(let k=-2;k<=2;k++){
      const a=i+k*2.4,h=size*(1-.24*Math.abs(k));
      const q=shift(p,size*.49*k*Math.sin(i),h*.58,size*.49*k*Math.cos(i));
      bush(q,h*.89,h*.87,h*.92,a,[0x93c322,0x4b9738,0x73b626,0x559526,0x90b925][k+2]);
    }
  }
  return {fir,bed,wood,leaves,grass,hedge};
}

export function verges(ctx,plants,rock,tree,stands){
  const {track,hw,place,rand,LOWFX,wet,courseKey,snow}=ctx;
  const {N,ds}=track;
  const wooded=courseKey==='lake'||courseKey==='forest';
  const nearStand=(i,side)=>stands.some(s=>s.side===side&&Math.min(Math.abs(s.i-i),N-Math.abs(s.i-i))*ds<15);
  // Frame the spectator bank at the inlet, keeping the view across
  // the outside of the corner clear between the little shoreline firs.
  if(courseKey==='lake'){
    for(const [i,d,h] of [[112,9,10],[121,7,13],[127,6,10],[130,13,16],[134,15,13],
      [136,12,16],[138,5,12],[140,8,15],[141,6,8],[143,5,10],[147,8,13],[151,7,9]]){
      const p=place(i,-(hw+d),-.45);
      tree(p,h,i);
      plants.hedge(place(i,-(hw+Math.min(d-1,8)),-.18),1.67,track.yaw[i]);
      ctx.groundShade(i,-1,p,6);
    }
    for(const i of [117,128,139,144,155,160,172]){
      const p=place(i,hw+4.7,-.28);
      tree(p,i===128?13.6:rand(3.4,5.8),i);
      plants.hedge(p,.86,track.yaw[i]);
    }
  }
  for(const side of [-1,1]){
    // Tree groups alternate with open viewpoints. Keep the lake-facing
    // verge low so the boats remain visible from a chase camera.
    for(let i=0;i<N;i+=Math.ceil(rand(15,36)/ds)){
      if(wet(i,side)||nearStand(i,side))continue;
      const n=LOWFX?2:Math.floor(rand(2,wooded?6:5));
      for(let j=0;j<n;j++){
        const k=(i+Math.round(rand(-8,8)/ds)+N)%N;
        const h=rand(6,15)*(j===0?1.14:.79),offset=j?rand(10,32):rand(5.9,10);
        if(wet(k,side)||nearStand(k,side))continue;
        const p=place(k,side*(hw+offset),offset>14?-1.1:-.45);
        if(track.farFromTrack(p.x,p.z,hw+5)){
          tree(p,h,i+j);
          if(wooded&&j===0){
            const foot=place(k,side*(hw+offset-1.8),-.15);
            plants.hedge(foot,rand(1.08,2.05),track.yaw[k]);
          }
          ctx.groundShade(k,side,p,Math.max(4,h*.49));
        }
      }
    }
    if(ctx.urban)continue;
    for(let i=1;i<N;i+=LOWFX?5:2){
      if(nearStand(i,side))continue;
      const lakeSide=wet(i,side);
      if(wooded&&!lakeSide&&i%8===1){
        const point=place(i,side*(hw+4.4),-.18);
        if(track.farFromTrack(point.x,point.z,hw+4))plants.hedge(point,rand(.75,1.56),track.yaw[i]);
      }
      // The last wet shoulder row slopes through the water. Tuck
      // clusters of arched reeds into the shallows below the rail.
      if(lakeSide&&!LOWFX&&i%8===1){
        const foot=place(i,side*(hw+6.2));
        if(track.farFromTrack(foot.x,foot.z,hw+5)){
          foot.y=-.44;
          for(let j=-2;j<=2;j++){
            const p=foot.clone().addScaledVector(track.tan[i],j*.59);
            p.addScaledVector(track.right[i],side*.54*Math.cos(j*2+i));
            plants.grass(p,.52,1.34+.31*Math.cos(i+j),.58,i+j,0xe8ff99);
          }
        }
      }
      if(lakeSide&&rand(0,1)<.66)continue;
      const p=place(i,side*(hw+rand(2.4,lakeSide?3.5:6)),-.15);
      if(!track.farFromTrack(p.x,p.z,hw+2.3))continue;
      ctx.groundShade(i,side,p,2.85);
      if(!LOWFX&&!snow){
        for(let k=0;k<4;k++){
          const q=p.clone().addScaledVector(track.tan[i],.93*k-1.4);
          q.addScaledVector(track.right[i],side*Math.sin(i+k)*.42);
          const scale=.68+.21*Math.cos(i+2*k);
          plants.grass(q,scale,scale*1.22,scale,i+k,courseKey==='mesa'?0xffc476:0xffffff);
        }
      }
      if(rand(0,1)<.48||courseKey==='mesa'){
        const w=rand(.45,1.63);
        rock(p,w,w*rand(.45,.93),w*.88,i,snow?0xecf6ff:courseKey==='mesa'?0xe48d55:0xe1c5aa);
      }else plants.bed(p,i);
    }
  }
}
