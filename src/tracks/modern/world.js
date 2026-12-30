import {groundField} from './ground.js';
import {lightSet} from './daylight.js';
import {habitat,terrainHeight} from './habitat.js';
import * as T from 'three';
import {seeded} from '../../shared/art.js';
import {prepareScenery} from '../../render/scenery.js';
import {gravelMarks} from '../../render/gravel-marks.js';
import {trackBounds} from '../track-data.js';
import {COURSES} from '../courses.mjs';
import {LAKESIDE_ROAD_HALF_WIDTH} from '../road-profile.mjs';
import {venueBatches} from './finishes.js';
import {terrain} from '../cartoon/roadside.js';
import {landscape,trees} from './landscape.js';
import {facilities,skyline} from './venues.js';
import {circuit} from './circuit.js';

// Sky, haze, ground, key light. Local time is a property of the set.
// The network always uses the same clear-day Arcade rules.
const palettes={
  lake:[0x247cea,0xb6deff,0x546d2f,0xfff1d4],
  cape:[0x177fec,0xc7ecff,0x617736,0xfff3dc],
  blossom:[0x4798eb,0xdeeafa,0x98ad54,0xffedce],
  forest:[0x438de6,0xd6e4f0,0x788146,0xffe0ab],
  mesa:[0x4668b5,0xffcc99,0xc8824d,0xffcd97],
  alpine:[0x287fe7,0xe0efff,0xe4edfc,0xfff5ef],
  city:[0x214da0,0xffc9bb,0x354151,0xffceb2],
  neon:[0x333f99,0xd7aff2,0x1c2546,0xe0bbff],
  orbit:[0x2f8ceb,0xd6ebff,0x778398,0xfff6e6]
};

export function createCourseWorld(options){
  const {scene,track,courseKey:key,LOWFX,CFG,dirLight,sun}=options;
  const start=scene.children.length,course=COURSES[key];
  const [blue,haze,ground,light]=palettes[key];
  const urban=key==='city'||key==='neon',water=key==='lake'||key==='cape';
  const hw=key==='lake'?LAKESIDE_ROAD_HALF_WIDTH:CFG.trackHalfWidth;
  const box=trackBounds(track),span=box.getSize(new T.Vector2()),mid=box.getCenter(new T.Vector2());
  const random=seeded(719+Object.keys(palettes).indexOf(key)*911);
  const {batch,build}=venueBatches(scene,key,LOWFX);
  const place=(i,x=0,y=0)=>{
    const p=track.pos[i].clone().addScaledVector(track.right[i],x);
    p.y+=y;
    return p;
  };
  function wet(i,side){
    if(!water)return false;
    const p=track.pos[i];
    if(key==='lake')return i<197||i>track.N-35?side>0:side<0;
    // The road runs along the west shore of the inlet, then around
    // the tip of the cape. Leave solid ground under the two lookouts.
    if(i<91)return side>0;
    if(i<121&&side>0)return true;
    return i>283&&i<365&&side<0||p.z<-392&&side*track.right[i].z<0||
      p.x>807&&side*track.right[i].x>0;
  }
  const ctx={...options,key,course,hw,blue,haze,urban,box,span,mid,wet,place,batch,
    snow:!!course.snow,gravel:!!course.gravel,theme:{ground,water},random,streetLights:[],signals:[],lodges:[],boards:[]};
  scene.fog=new T.FogExp2(urban?key==='city'?0x8498cf:0x938dd9:key==='mesa'?0xe3a297:0x87b9e7,
    urban?key==='neon'?.00186:.0017:key==='alpine'?.0006:key==='mesa'?.00104:key==='orbit'?.00131:.00098);
  ctx.field=groundField(ctx);
  lightSet(ctx,light);
  const terrainGrid=terrain(ctx);
  const land=scene.getObjectByName('cartoon-terrain');
  land.name='circuit terrain';
  // The terminal sits on a level apron. On coastal curves take the outer
  // shelf below sea level so the adjoining land cannot close off the bay.
  const points=land.geometry.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),y=points.getY(i);
    if(urban||key==='orbit')points.setY(i,Math.min(-.45,y));
    else if(key==='cape'&&(z< -470||x>875||x< -79||x>9&&x<227&&z<50&&z> -467||
      x>602&&z> -191&&z<101)&&track.farFromTrack(x,z,hw+15))points.setY(i,-6);
    else if(course.snow&&z> -520&&y>12&&track.farFromTrack(x,z,hw+21))points.setY(i,10+(y-10)*.43);
    else if(!course.snow&&y>1&&track.farFromTrack(x,z,hw+18)){
      const relief=1.2*Math.sin(x*.225+z*.176)+1.6*Math.sin(z*.13-x*.094);
      points.setY(i,Math.max(.05,(y*.62+relief*1.19)*(key==='cape'?.47:key==='mesa'?.66:1)));
    }
  }
  land.geometry.computeVertexNormals();
  ctx.floor=terrainHeight(terrainGrid);
  const animate=landscape(ctx);
  const groundLight=circuit(ctx);
  facilities(ctx);
  skyline(ctx);
  trees(ctx);
  const drift=urban||key==='orbit'?null:habitat(ctx,terrainGrid);
  const cull=build();
  ctx.field.bake(scene);
  const tireMarks=gravelMarks(scene,track,key==='mesa',!course.gravel,course.snow,false,true);
  const ahead=new T.Vector3();
  const follow=prepareScenery(scene.children.slice(start),dirLight,sun,LOWFX);
  return {
    terrainGrid,tireMarks,
    setStartLights(on,go){
      ctx.signals.forEach((m,i)=>m.color.setHex(go?0x19ff84:i<on?0xff1126:0x441526));
    },
    start(car){car.setCabinLight?.(options.conditions);},
    frame(subject,player,time,camera){
      follow(subject.pos,options.livePreview?null:ahead.copy(track.tan[subject.idx]).multiplyScalar(.44));
      groundLight(player??subject,subject);
      animate(camera,time);
      drift?.(time);
      cull(subject.pos);
    }
  };
}
