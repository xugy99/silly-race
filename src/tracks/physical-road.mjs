import { MathUtils } from '../../three.module.js';
import { LAKESIDE_ROAD_HALF_WIDTH, alpineRoadHeight, alpineShoulderProfile } from './road-profile.mjs';
import { alpineRoadSurface } from './physical-surfaces.mjs';

/** Closed strip built from the same track samples as the visual road.
 * Each row shares its vertices with both neighboring segments, including the
 * last-to-first seam. Vertices use world metres and faces wind upward.
 */
function buildStrip(track, rowSize, profile, surfaceId, materialAt) {
  const trianglesPerSegment = (rowSize - 1) * 2;
  const positions = new Float64Array(track.N * rowSize * 3);
  const indices = new Uint32Array(track.N * trianglesPerSegment * 3);
  const triangleSurfaceIds = materialAt ? new Array(indices.length / 3) : undefined;

  for (let segment = 0; segment < track.N; segment++) {
    const center = track.pos[segment];
    const right = track.right[segment];
    const next = (segment + 1) % track.N;
    for (let col = 0; col < rowSize; col++) {
      const {lateral,height}=profile(segment,col);
      const vertex = (segment * rowSize + col) * 3;
      positions[vertex] = center.x + right.x * lateral;
      positions[vertex + 1] = center.y + right.y * lateral + height;
      positions[vertex + 2] = center.z + right.z * lateral;

      if (col === rowSize - 1) continue;
      const a = segment * rowSize + col;
      const b = a + 1;
      const d = next * rowSize + col;
      const c = d + 1;
      const index = (segment * trianglesPerSegment + col * 2) * 3;
      indices.set([a, b, c, a, c, d], index);
      if(triangleSurfaceIds){
        const material=materialAt(segment,col);
        triangleSurfaceIds[index/3]=triangleSurfaceIds[index/3+1]=material;
      }
    }
  }
  return { positions, indices, segmentCount: track.N, rowSize, trianglesPerSegment, surfaceId, triangleSurfaceIds };
}

export function buildPhysicalRoad(track, { courseKey, halfWidth, surfaceId = 'asphalt_dry', curbs = false }) {
  const width = courseKey === 'lake' ? LAKESIDE_ROAD_HALF_WIDTH : halfWidth;
  const alpine = courseKey === 'alpine';
  const lakeCurbs=courseKey==='lake'&&curbs;
  const offsets = alpine
    ? [-width, -width + 0.8, -width + 1.6, -width + 3.2, 0, width - 3.2, width - 1.6, width - 0.8, width]
    : lakeCurbs ? [-width,-7,-6.46,-6.43,0,6.43,6.46,7,width] : [-width, width];
  const curbHeight=(i,lateral)=>{
    const x=Math.abs(lateral);
    const raised=MathUtils.smoothstep(x,6.43,6.46)*(1-MathUtils.smoothstep(x,7,width));
    return .035*raised*MathUtils.smoothstep(track.kAbs[i],.0032,.0045);
  };
  const surfaceAt = alpine ? (i,col)=>alpineRoadSurface(i,(offsets[col]+offsets[col+1])/2,width) : lakeCurbs?(i,col)=>{
    const curb=Math.abs((offsets[col]+offsets[col+1])/2)>6.43;
    return curb&&Math.max(track.kAbs[i],track.kAbs[(i+1)%track.N])>.0032?'curb_rumble':surfaceId;
  }:undefined;
  const mesh=buildStrip(track,offsets.length,(i,col)=>{
    const lateral=offsets[col];
    return {lateral,height:alpine?alpineRoadHeight(lateral,width):lakeCurbs?curbHeight(i,lateral):0};
  },alpine?'snow_packed':surfaceId,surfaceAt);
  return {...mesh,offsets,halfWidth:width};
}

/** Join the road edge to the existing surrounding terrain. Alpine shares its
 * plowed snow bank profile; Lakeside has a short sloped grass shoulder and
 * retains the raised concrete edge across the bridge. */
export function buildPhysicalShoulders(track,{courseKey,halfWidth,terrainQuery}) {
  const alpine=courseKey==='alpine';
  const width=courseKey==='lake'?LAKESIDE_ROAD_HALF_WIDTH:halfWidth;
  const rowSize=alpine?13:3;
  const onBridge=i=>i>175&&i<386;
  return [-1,1].map(side=>{
    const edges=alpine?null:track.pos.map((center,i)=>{
      const distance=onBridge(i)?.44:2;
      if(onBridge(i))return {distance,height:.18};
      const p=center.clone().addScaledVector(track.right[i],side*(width+distance));
      const hit=terrainQuery({x:p.x,y:p.y+30,z:p.z},{x:0,y:-1,z:0},100);
      return {distance,height:hit?hit.point.y-center.y:-.22};
    });
    return buildStrip(track,rowSize,(i,col)=>{
      const u=col/(rowSize-1),fraction=side===1?u:1-u;
      if(alpine)return alpineShoulderProfile(i,fraction,side,width);
      return {lateral:side*(width+fraction*edges[i].distance),height:fraction*edges[i].height};
    },alpine?'snow_loose':'grass',alpine?undefined:i=>onBridge(i)?'curb_rumble':'grass');
  });
}
