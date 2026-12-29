import * as T from 'three';
import { COURSES } from './courses.mjs';
import { LAKESIDE_ROAD_HALF_WIDTH } from './road-profile.mjs';
import { trackBounds } from './track-data.js';
import { seeded, paintTexture } from '../shared/art.js';
import { gravelMarks } from '../render/gravel-marks.js';

import { artBatches } from './cartoon/shapes.js';
import { daylight, landscape } from './cartoon/skyline.js';
import { terrain, circuit } from './cartoon/roadside.js';
import { plants, verges } from './cartoon/groves.js';
import { waterfront, waterSurface } from './cartoon/water.js';
import { district } from './cartoon/districts.js';
import { paddock, bends } from './cartoon/paddock.js';

const themes = {
  lake:    {sky:0x65c1ff, ground:0xa3d349, road:0x797789, shoulder:0xb8db39, trees:[0x277853,0x509346,0x7bad36], hill:0xe7a691, accent:0x1f7de5, water:0x21c4e2},
  cape:    {sky:0x94e5ff, ground:0xf5d7a0, road:0x646b82, shoulder:0xc9dd79, trees:[0x37a85f,0x5bba6d,0x8bd36c], hill:0xffc78d, accent:0x17b8bd, water:0x23cbe1},
  blossom: {sky:0xb8ddfa, ground:0xa9d38b, road:0xd59b69, shoulder:0xb4d961, trees:[0xef86b3,0xffb6d1,0xf597c3], hill:0xb1d6ac, accent:0xf6509b},
  forest:  {sky:0xa1d7fa, ground:0x80ad51, road:0xc48b5e, shoulder:0xcda269, trees:[0x246e49,0x368d52,0x73b55a], hill:0x75a99b, accent:0xffa239},
  mesa:    {sky:0x9edcff, ground:0xf5b66d, road:0xd78553, shoulder:0xecaa69, trees:[0x419e76,0x80bd78,0x72a75a], hill:0xdd845c, accent:0xef5635},
  alpine:  {sky:0x8dcdfb, ground:0xebf5ff, road:0xbedbea, shoulder:0xf6fbff, trees:[0x448c86,0x5ca29c,0x72b7ad], hill:0xc5def3, accent:0x1c96ec},
  city:    {sky:0xb6d6f9, ground:0xb3c8de, road:0x62677e, shoulder:0x8faaca, trees:[0x68be9b,0x3d9e8a,0x8fd6ad], hill:0x93abc9, accent:0x696ce9},
  neon:    {sky:0xc5b6fa, ground:0xbab1de, road:0x62627c, shoulder:0x9c8ed0, trees:[0x7dcfe1,0xa18ee8,0x6b9adc], hill:0xaaaddd, accent:0xe14bc8},
  orbit:   {sky:0xaecbf4, ground:0xc5cee3, road:0x63748e, shoulder:0x9eafcc, trees:[0x70b8d1,0x86c9dc,0x7b9cce], hill:0xb5c4e4, accent:0x33bddc}
};
const mat = color => new T.MeshLambertMaterial({color,side:T.DoubleSide});
const urbanTheme = key => ['city','neon','orbit'].includes(key);
function mesh(scene,geo,color,x,y,z) {
  const o=new T.Mesh(geo,mat(color));o.position.set(x,y,z);o.receiveShadow=true;scene.add(o);return o;
}

export function buildCartoonWorld(options){
  const {scene,track,courseKey,CFG,LOWFX,startLights,sunSprite}=options;
  const course=COURSES[courseKey],theme=themes[courseKey];
  const snow=!!course.snow,gravel=!!course.gravel;
  const hw=courseKey==='lake'?LAKESIDE_ROAD_HALF_WIDTH:CFG.trackHalfWidth;
  const rng=seeded(8317+Object.keys(themes).indexOf(courseKey)*199);
  const rand=(a,b)=>a+(b-a)*rng();
  const box=trackBounds(track),mid=box.getCenter(new T.Vector2()),span=box.getSize(new T.Vector2());
  const {batch,build}=artBatches(scene,LOWFX);
  const place=(i,lat,h=0)=>{
    const p=track.pos[i].clone().addScaledVector(track.right[i],lat);
    p.y+=h;
    return p;
  };
  // The first left sweeper follows a narrow finger of land. Open
  // the outer bay here and carry the spectator terrace on the inside.
  const wet=(i,side)=>courseKey==='lake'?(i>=94&&i<202?side>0:side<0):
    courseKey==='cape'&&track.pos[i].x<box.min.x+23&&side*track.right[i].x<0;
  const ctx={...options,clock:{value:0},shore:[],hw,theme,snow,gravel,box,mid,span,wet,rand,place,batch,urban:urbanTheme(courseKey)};
  if(sunSprite)sunSprite.visible=false;
  daylight(ctx);
  const terrainGrid=terrain(ctx);
  if(theme.water)waterfront(ctx);
  const grove=plants(ctx);
  const rock=landscape(ctx,grove.fir);
  if(theme.water)waterSurface(ctx);
  ctx.stands=paddock(ctx);
  ctx.groundShade=circuit(ctx);
  bends(ctx);
  verges(ctx,grove,rock,district(ctx,grove),ctx.stands);
  const cull=build();
  const sphere=new T.SphereGeometry(1,12,8);
  // Start gate with colored arch and actual existing countdown lights.
  const gate=new T.Group();gate.position.copy(track.pos[0]);gate.rotation.y=track.yaw[0];scene.add(gate);
  for(const s of [-1,1]){
    const p=mesh(gate,new T.BoxGeometry(.9,6.8,.9),theme.accent,s*(hw+1.6),3.4,0);p.castShadow=true;
  }
  const beam=mesh(gate,new T.BoxGeometry(hw*2+4,1.25,1.1),theme.accent,0,6.5,0);beam.castShadow=true;
  const label=paintTexture(256,(c,n)=>{c.fillStyle='#e93649';c.fillRect(0,0,n,n);c.fillStyle='#fff';c.font='italic 900 39px system-ui';c.textAlign='center';c.fillText('SILLY RACE',n/2,n/2-15);c.font='600 24px system-ui';c.fillText(course.name.toUpperCase(),n/2,n/2+22);});
  const sign=new T.Mesh(new T.PlaneGeometry(hw*1.5,1.8),new T.MeshBasicMaterial({map:label,side:T.DoubleSide}));sign.position.set(0,5.7,.65);gate.add(sign);
  for(let n=0;n<10;n++){
    const m=new T.MeshBasicMaterial({color:0x331010});
    const light=new T.Mesh(sphere,m);light.scale.setScalar(.25);light.position.set((n%5-2)*.76,6.55-Math.floor(n/5)*.55,.85);
    gate.add(light);startLights.push(m);
  }
  return {
    terrainGrid,tireMarks:gravelMarks(scene,track,courseKey==='mesa',!gravel,snow,false),
    frame(subject,time){ctx.clock.value=time;cull(subject.pos);}
  };
}
