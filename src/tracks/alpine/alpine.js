import * as T from 'three';
import { COURSES } from '../courses.mjs';
import { ribbon } from '../road-geometry.js';
import { packedSnow, snowfall } from '../snow.js';
import { structures } from '../structures.js';
import { raceCrews } from '../event-detail.js';
import { addRoadFurniture } from '../landscapes.js';
import { bridge, gallery, at } from './sites.js';
import { valley } from './land.js';
import { resort } from './resort.js';

const {smoothstep}=T.MathUtils;
const width=COURSES.alpine.width;
const steel=0x637482,red=0xd53f25,white=0xe4f3ff,dark=0x263442;

// Parallel grooves wander across the lane, following the apexes. Uneven
// plough banks fall away to the land mesh, or stop at the bridge kerb.
function snowRoad(scene,track,texture,parts){
  const normalMap=texture('gravel-normal.jpg',true);
  const road=new T.MeshStandardMaterial({map:packedSnow(),normalMap,
    normalScale:new T.Vector2(.18,.18),roughness:.64,vertexColors:true,envMapIntensity:.34});
  const snow=new T.MeshStandardMaterial({map:texture('concrete-diff.jpg'),normalMap,normalScale:new T.Vector2(.27,.27),
    color:new T.Color(1.21,1.72,2.55),roughness:.91,vertexColors:true,envMapIntensity:.34});
  ribbon(scene,track,48,(i,u)=>{
    const x=(u*2-1)*width;
    const line=.55*Math.sin(i*.023)+1.9*Math.tanh(track.kSmooth[i]*96);
    const tracks=(o)=>Math.exp(-((Math.abs(x-o)-.81)**2)/.19);
    const ruts=tracks(line)+.53*tracks(-line-1.2);
    const edge=smoothstep(Math.abs(x),width-1.6,width);
    const shade=.61-.25*ruts+.32*edge+.037*Math.sin(x*3+i*.62);
    return [x,.045*edge,u*1.54,shade];
  },road).name='racing-surface';
  for(const side of [-1,1]){
    ribbon(scene,track,12,(i,u)=>{
      const t=side===1?u:1-u;
      const onBridge=smoothstep(Math.min(i-bridge[0],bridge[1]-i),-2,1);
      const d=t*(10-9*onBridge);
      const bank=(.68+.28*Math.sin(i*.163+side)+.14*Math.cos(i*2.53))*(1-.83*onBridge);
      const drift=bank*smoothstep(d,0,1.2)*(1-smoothstep(d,1.2,4.1));
      return [side*(width+d),.045+drift-t**3*(onBridge?.35:2.45),t*2,.78+.12*Math.cos(d*.7+i*.35)];
    },snow);
    for(let i=0;i<track.N;i++){
      if(i>=bridge[0]&&i<=bridge[1]||i>=gallery[0]&&i<=gallery[1])continue;
      const point=(x,y)=>at(track,i,side*x,y);
      if(i%4===0){
        parts.block(point(width+.35,.94),.081,2.13,.081,red);
        parts.block(point(width+.35,1.75),.088,.24,.088,white);
      }
      const exposed=i>=370&&i<=1215&&track.right[i].z*side>0;
      const bend=track.kAbs[i]>.009&&Math.sign(track.kSmooth[i])===side;
      if(exposed||bend){
        for(const h of [.67,.96]){
          parts.beam(point(width+.44,h),at(track,i+1,side*(width+.44),h),.115,.23,steel);
        }
        parts.block(point(width+.55,.44),.14,1.38,.14,dark);
        parts.lamp(point(width+.41,1.09),.17,.097,.11,track.yaw[i],.53,0xff6320);
      }else if(i<54||i>1868||i%91<16){
        const metal=i<54||i>1868;
        const x=width+1.65;
        parts.block(point(x,.65),.11,2,.11,metal?steel:0x593a23);
        for(const h of [.96,1.38]){
          parts.beam(point(x,h),at(track,i+1,x*side,h),.065,.12,metal?dark:i%2?red:white);
        }
      }
    }
  }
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
  const loader=new T.TextureLoader();
  function texture(name,linear=false){
    const map=loader.load('./assets/'+name);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=low?2:8;
    if(!linear)map.colorSpace=T.SRGBColorSpace;
    return map;
  }
  Object.assign(light.shadow.camera,{near:228,far:520,left:-86,right:86,top:86,bottom:-86});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias=.023;light.shadow.bias=-.00007;
  const parts=structures(scene);
  snowRoad(scene,track,texture,parts);
  const ground=valley(scene,track,low,conditions,parts,texture);
  crossings(track,parts);
  const lifts=resort(scene,track,lights,parts,ground,low,grid);
  parts.flush();
  addRoadFurniture(scene,track,width,false);
  const wave=raceCrews(scene,track,width,'alpine',low);
  const fall=conditions.weather==='rain'?null:snowfall(scene,low);
  let reflect;
  return {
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
