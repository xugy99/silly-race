import { Vector3 } from '../../three.module.js';
import { bridge, gallery } from './alpine/sites.js';

function profile(track, courseKey, halfWidth, index, side) {
  if(courseKey==='lake')return {offset:7.48,height:1.12,bottom:-.8};
  if(courseKey!=='alpine')return null;
  if(index>=bridge[0]&&index<bridge[1])return {offset:halfWidth+.66,height:1.12,bottom:-.15};
  if(index>=gallery[0]&&index<=gallery[1])return side<0?{offset:7.17,height:6.6,bottom:-.4}:null;
  const exposed=index>=370&&index<=1215&&track.right[index].z*side>0;
  const bend=track.kAbs[index]>.009&&Math.sign(track.kSmooth[index])===side;
  if(exposed||bend)return {offset:halfWidth+.44,height:1.09,bottom:0};
  if(index<54||index>1868||index%91<16)return {offset:halfWidth+1.65,height:1.45,bottom:0};
  return null;
}

/** Simplified segments at the visual wall and rail locations. Open sections
 * remain accessible for off-track driving. */
export function buildPhysicalBarriers(track, {courseKey,halfWidth}) {
  const segments=[];
  for(let index=0;index<track.N;index++)for(const side of [-1,1]){
    const info=profile(track,courseKey,halfWidth,index,side);
    if(!info)continue;
    const next=(index+1)%track.N;
    const a=track.pos[index].clone().addScaledVector(track.right[index],side*info.offset);
    const b=track.pos[next].clone().addScaledVector(track.right[next],side*info.offset);
    const tangent=b.clone().sub(a);tangent.y=0;
    const length=tangent.length();
    if(length<1e-5)continue;
    tangent.multiplyScalar(1/length);
    const normal=new Vector3(-tangent.z,0,tangent.x).multiplyScalar(-side);
    segments.push({index,side,a,b,tangent,normal,length,height:info.height,bottom:info.bottom});
  }
  return segments;
}
