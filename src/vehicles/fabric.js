import * as T from 'three';
import {seeded} from '../shared/art.js';

// Tile a small relief map over the actual geometry. Colour and normals
// share the same fibres, even around the curved lip of the dash.
function textile(sample){
  const n=256,height=new Float32Array(n*n),color=new Uint8Array(n*n*4);
  const normals=new Uint8Array(color.length),random=seeded(142);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,[value,h]=sample(x,y,random);
    height[i]=h;
    color.fill(T.MathUtils.clamp(value,0,255),4*i,4*i+3);
    color[4*i+3]=255;
  }
  const at=(x,y)=>height[(y&255)*n+(x&255)];
  const normal=new T.Vector3();
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    normal.set(at(x-1,y)-at(x+1,y),at(x,y-1)-at(x,y+1),1).normalize();
    normals.set([128+127*normal.x,128+127*normal.y,128+127*normal.z,255],4*(y*n+x));
  }
  function tile(data){
    const map=new T.DataTexture(data,n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
    return map;
  }
  return {map:tile(color),normalMap:tile(normals)};
}

export function carbonWeave(){
  // Two over, two under. One yarn shifts across on each row.
  return textile((x,y,random)=>{
    const warp=((x>>3)+(y>>3))%4<2;
    const u=warp?x:y,v=warp?y:x;
    const arch=Math.sin(Math.PI*((u%8)+.5)/8);
    const sheen=.72+.28*Math.cos((v+u)*Math.PI/8);
    const fibre=random()*.18+.82;
    return [16+(warp?204:92)*arch*sheen*fibre,arch*.36+sheen*.25+fibre*.34];
  });
}

export function suede(){
  const random=seeded(911);
  const grain=Array.from({length:32*32},()=>random()-.5);
  const cell=(x,y)=>grain[(x&31)+(y&31)*32];
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    return T.MathUtils.lerp(T.MathUtils.lerp(cell(i,j),cell(i+1,j),u),
      T.MathUtils.lerp(cell(i,j+1),cell(i+1,j+1),u),v);
  }
  return textile((x,y,r)=>{
    const nap=noise(x/8,y/8)+noise(x/32,y/32)*.6;
    const fleck=r()-.5;
    return [144+nap*85+fleck*150,nap*.28+fleck*.75];
  });
}
