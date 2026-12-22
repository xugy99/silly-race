import * as T from 'three';
import { COURSES } from '../courses.mjs';
import { ribbon } from '../road-geometry.js';
import { alpineRoadEdgeFactor, ALPINE_ROAD_EDGE_HEIGHT, alpineShoulderProfile } from '../road-profile.mjs';
import { packedSnow, snowfall } from '../snow.js';
import { alpineRoadSurface } from '../physical-surfaces.mjs';
import { structures } from '../structures.js';
import { raceCrews } from '../event-detail.js';
import { addRoadFurniture } from '../landscapes.js';
import { bridge, gallery, at } from './sites.js';
import { valley } from './land.js';
import { roadside } from './roadside.js';
import { resort } from './resort.js';

const width=COURSES.alpine.width;
const steel=0x637482,red=0xd53f25,white=0xe4f3ff,dark=0x263442;

// Parallel grooves wander across the lane, following the apexes. Uneven
// plough banks fall away to the land mesh, or stop at the bridge kerb.
function snowRoad(scene,track,texture,parts){
  const normalMap=texture('gravel-normal.jpg',true);
  const powder=texture('alpine/powder.webp');
  const road=packedSnow(texture,powder,normalMap);
  const snow=new T.MeshStandardMaterial({map:powder,normalMap,normalScale:new T.Vector2(.48,.48),
    roughness:.91,vertexColors:true,envMapIntensity:.28});
  const {bank,parapet,flush}=roadside(scene,texture,track,width,snow);
  const roadMesh=ribbon(scene,track,48,(i,u)=>{
    const x=(u*2-1)*width;
    const line=.55*Math.sin(i*.023)+1.9*Math.tanh(track.kSmooth[i]*96);
    const tracks=(o)=>Math.exp(-((Math.abs(x-o)-.81)**2)/.19);
    const ruts=tracks(line)+.53*tracks(-line-1.2);
    const edge=alpineRoadEdgeFactor(x,width);
    const shade=.91-.20*ruts+.09*edge+.038*Math.sin(x*3+i*.62);
    return [x,ALPINE_ROAD_EDGE_HEIGHT*edge,x/width,shade];
  },road);
  roadMesh.name='racing-surface';
  const iceMask=new Float32Array((track.N+1)*49);
  for(let j=0;j<=track.N;j++)for(let a=0;a<=48;a++){
    const x=(a/48*2-1)*width;
    iceMask[j*49+a]=alpineRoadSurface(j%track.N,x,width)==='ice'?1:0;
  }
  roadMesh.geometry.setAttribute('iceMask',new T.BufferAttribute(iceMask,1));
  for(const side of [-1,1]){
    ribbon(scene,track,12,(i,u)=>{
      const t=side===1?u:1-u;
      const {lateral,height,distance}=alpineShoulderProfile(i,t,side,width);
      return [lateral,height,t*3.7,.87+.11*Math.cos(distance*.7+i*.35)];
    },snow);
    for(let i=0;i<track.N;i++){
      if(i>=bridge[0]&&i<=bridge[1]||i>=gallery[0]&&i<=gallery[1])continue;
      const point=(x,y)=>at(track,i,side*x,y);
      bank(i,side);
      if(i%4===0){
        parts.block(point(width+.16,.92),.06,2.04,.06,0xb62619);
        for(const h of [.89,1.55])parts.block(point(width+.16,h),.065,.31,.065,white);
      }
      const exposed=i>=370&&i<=1215&&track.right[i].z*side>0;
      const bend=track.kAbs[i]>.009&&Math.sign(track.kSmooth[i])===side;
      if(exposed){
        parapet(i,side);
      }else if(bend){
        for(const h of [.67,.96]){
          parts.beam(point(width+.44,h),at(track,i+1,side*(width+.44),h),.115,.23,steel);
        }
        parts.block(point(width+.55,.44),.14,1.38,.14,dark);
        parts.block(point(width+.41,1.09),.13,.08,.08,0xe07a36,track.yaw[i]);
      }else if(i<54||i>1868||i%91<16&&(i<370||i>1215)){
        const metal=i<54||i>1868;
        const x=width+1.65;
        parts.block(point(x,.65),.11,2,.11,metal?steel:0x593a23);
        for(const h of [.96,1.38]){
          parts.beam(point(x,h),at(track,i+1,x*side,h),.065,.12,metal?dark:i%2?red:white);
        }
      }
    }
  }
  flush();
}

function crossings(track,{block,beam,lamp}){
  const [first,last]=bridge;
  const rust=0xa92c18;
  for(let i=first;i<last;i++){
    const p=(x,y,j=0)=>at(track,i+j,x,y);
    beam(p(0,-.42),p(0,-.42,1),width*2+2,.78,0x545d66);
    for(const side of [-1,1]){
      const x=side*(width+.66);
      for(const h of [.32,.62,.94])beam(p(x,h),p(x,h,1),.14,.115,steel);
      block(p(x,.54),.115,1.18,.12,steel,track.yaw[i]);
      if((i-first)%4)continue;
      const top=8.6;
      beam(p(x,-.9),p(x,top),.43,.42,rust);
      beam(p(x,top),p(x,top,4),.57,.51,rust);
      beam(p(x,top+.29),p(x,top+.29,4),.61,.11,white);
      beam(p(x,0),p(x,top,2),.29,.31,rust);
      beam(p(x,top,2),p(x,0,4),.29,.31,rust);
      beam(p(x,top),p(-x,top,4),.16,.22,red);
      beam(p(x,top-2.02),p(x*.68,top),.19,.19,rust);
      lamp(p(x*.73,top-.42),1.7,.07,.18,track.yaw[i],1.7,0xffdeb0);
      if((i-first)%12===0)block(p(x*.67,-22),2.4,43,2.8,0x596169,track.yaw[i]);
    }
    if((i-first)%4===0)beam(p(-6.9,8.4),p(6.9,8.4),.53,.62,rust);
  }
  // Open-sided avalanche shelter. The tall retaining wall is uphill.
  for(let i=gallery[0];i<gallery[1];i+=2){
    const p=(x,y,j=0)=>at(track,i+j,x,y);
    beam(p(0,6.66),p(0,6.66,2),16.6,.79,0x717c82);
    beam(p(0,7.16),p(0,7.16,2),16.65,.26,white);
    beam(p(-7.17,2.8),p(-7.17,2.8,2),.85,7.7,0x676f74);
    beam(p(-7,6),p(7,6),.48,.54,steel);
    for(const s of [-1,1]){
      const x=s*6.87;
      beam(p(x,-.88),p(x,6.21),.68,.68,0x8a9396);
      beam(p(x,4.11),p(x*.74,6),.46,.46,steel);
      block(p(x,1.2),.7,.62,.71,red,track.yaw[i]);
      lamp(p(s*4.24,5.66),.19,.095,3.1,track.yaw[i],1.9,0xffc77d);
    }
  }
}

export function buildAlpine(scene,track,light,sun,lights,low,conditions,grid){
  const loader=new T.TextureLoader(),textures=new Map();
  function texture(name,linear=false){
    if(textures.has(name))return textures.get(name);
    const map=loader.load('./assets/'+name);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=low?2:8;
    if(!linear)map.colorSpace=T.SRGBColorSpace;
    textures.set(name,map);
    return map;
  }
  Object.assign(light.shadow.camera,{near:228,far:520,left:-86,right:86,top:86,bottom:-86});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias=.023;light.shadow.bias=-.00007;
  const parts=structures(scene);
  snowRoad(scene,track,texture,parts);
  const {sample:ground,terrainGrid}=valley(scene,track,low,conditions,texture);
  crossings(track,parts);
  const lifts=resort(scene,track,lights,parts,ground,low,grid);
  parts.flush();
  addRoadFurniture(scene,track,width,false);
  const wave=raceCrews(scene,track,width,'alpine',low,texture('alpine/spectators.webp'));
  const fall=conditions.weather==='snow'?snowfall(scene,low):null;
  let reflect;
  return {
    terrainGrid,
    covered(index){return index>=gallery[0] && index<gallery[1];},
    start(renderer,car){
      if(!low)reflect=car.trackReflections?.(renderer,scene,sun);
    },
    frame(player,t,camera,clock,covered){
      wave(clock);lifts(clock);fall?.(clock,!covered);
      reflect?.(player.pos);
      player.car.updateFinish?.(Math.abs(player.speed),player.motion);
    }
  };
}
