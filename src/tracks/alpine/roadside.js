import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { noise } from '../../shared/terrain-noise.js';
import { alpineShoulderProfile } from '../road-profile.mjs';
import { at } from './sites.js';

// Round the corners of the coping and chip the edges. The two meshes
// share the same outline so snow can overhang the stone a little.
function coping(rounding){
  const geo=new T.BoxGeometry(1,1,1,4,3,6);
  const v=geo.attributes.position,p=new T.Vector3();
  for(let j=0;j<v.count;j++){
    p.fromBufferAttribute(v,j);
    const d=noise(p.x*9+p.y*5,p.z*14);
    p.multiplyScalar(1+rounding*(.5/p.length()-1)+.085*(d-.5));
    v.setXYZ(j,p.x,p.y,p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function roadside(scene,texture,track,width,snow){
  const rng=seeded(927),blocks=[],caps=[],heaps=[];
  function bank(i,side){
    // Small piles of churned snow at the foot of the plough bank.
    const count=3+Math.floor(6*noise(i*.11,side*12));
    for(let j=0;j<count;j++){
      const offset=.16+rng()**2*1.16;
      const {lateral,height}=alpineShoulderProfile(i,offset/10,side,width);
      const p=at(track,i,lateral,height-.028,(rng()-.5)*track.ds);
      const r=.121+rng()**2*(.16+.32*offset);
      const shade=.53+rng()*.54;
      heaps.push([p.x,p.y,p.z,r,r*(.5+rng()*.58),r*(1+rng()*1.8),track.yaw[i]+rng()-.5,
        new T.Color(shade,shade,shade)]);
    }
  }
  function parapet(i,side){
    const p=at(track,i,side*(width+.83),0,(rng()-.5)*1.43);
    const h=.83+.21*rng(),length=1.18+.87*rng(),yaw=track.yaw[i]+.09*(rng()-.5);
    const shade=.97+rng()*.48;
    blocks.push([p.x,p.y+h*.5-.12,p.z,.69,h+.24,length,yaw,new T.Color(shade,shade,shade)]);
    caps.push([p.x,p.y+h+.035,p.z,.8,.19+.1*rng(),length+.12,yaw]);
  }
  function flush(){
    const stone=new T.MeshStandardMaterial({map:texture('lakeside/rock.jpg'),roughness:.97,
      color:0xc6daef,envMapIntensity:.22});
    const powder=snow.clone();
    powder.vertexColors=false;
    scatter(scene,coping(.24),stone,blocks);
    scatter(scene,coping(.55),powder,caps);
    const lump=new T.IcosahedronGeometry(1,1),v=lump.attributes.position;
    for(let k=0;k<v.count;k++){
      const r=.76+.45*noise(v.getX(k)*3+v.getY(k),v.getZ(k)*4);
      v.setXYZ(k,v.getX(k)*r,v.getY(k)*r,v.getZ(k)*r);
    }
    lump.computeVertexNormals();
    scatter(scene,lump,powder,heaps);
  }
  return {bank,parapet,flush};
}
