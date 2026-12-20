// Indices on the 1920-sample loop. The race, miniature and the cut through
// the terrain share the same bridge abutments and cable crossings.
export const bridge=[1424,1512];
export const gallery=[1006,1046];
export const liftSites=[49,346,662,1134,1756];

export function at(track,index,offset=0,height=0,along=0){
  const i=(index+track.N)%track.N;
  const p=track.pos[i].clone().addScaledVector(track.right[i],offset);
  if(along)p.addScaledVector(track.tan[i],along);
  p.y+=height;
  return p;
}
