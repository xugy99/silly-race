import * as T from '../../three.module.js';

export const NAV_WIDTH=432, NAV_HEIGHT=288, NAV_PAST=52, NAV_AHEAD=280, NAV_STEP=4;
export function routeDistance(s, length) {
  return ((s+length/2)%length+length)%length-length/2;
}

const near=.5;
export function navigationCamera(track,s,camera,heading,halfWidth=6) {
  const p=new T.Vector3();
  const yaw=track.trackPose(s,0,p).yaw;
  const base=Number.isFinite(heading)?heading:yaw;
  // Look into the next bend rather than forcing a hairpin to run across
  // the bottom of the HUD. It remains a forward view (never spins fully
  // backwards); the car symbol indicates its real heading independently.
  const look=new T.Vector3(),sample=new T.Vector3();
  for(const [distance,weight] of [[60,.46],[140,.36],[240,.18]]){
    track.trackPose(s+distance,0,sample);
    look.addScaledVector(sample.sub(p),weight);
  }
  const targetYaw=Math.atan2(-look.x,-look.z);
  const turn=Math.atan2(Math.sin(targetYaw-base),Math.cos(targetYaw-base));
  const a=base+T.MathUtils.clamp(turn,-1.05,1.05)*.94;
  const forward=new T.Vector3(-Math.sin(a),0,-Math.cos(a));
  camera.position.copy(p).addScaledVector(forward,-145).add(new T.Vector3(0,90,0));
  camera.lookAt(p.clone().addScaledVector(forward,56).add(new T.Vector3(0,9,0)));
  camera.zoom=1;camera.updateProjectionMatrix();camera.updateMatrixWorld();

  // Fit both edges of the real upcoming ribbon, not an approximate tangent.
  // A hairpin can turn back towards the camera; back up enough to keep the
  // entire future road in front of the near plane before choosing the lens.
  const points=routeWindow(track,s,halfWidth,0,NAV_AHEAD);
  const view=new T.Vector3();
  let depth=Infinity;
  for(const q of points)depth=Math.min(depth,-view.copy(q).applyMatrix4(camera.matrixWorldInverse).z);
  if(depth<65){
    const direction=camera.getWorldDirection(new T.Vector3());
    camera.position.addScaledVector(direction,depth-65);camera.updateMatrixWorld();
  }
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const q of points){
    view.copy(q).project(camera);
    minX=Math.min(minX,view.x);maxX=Math.max(maxX,view.x);
    minY=Math.min(minY,view.y);maxY=Math.max(maxY,view.y);
  }
  p.y+=.2;
  const marker=p.clone().project(camera);
  // Fill the card in the limiting dimension while reserving HUD margins.
  // The marker is centered horizontally and low in the frame when possible;
  // for a sharp turn the lens shifts just enough to keep the bend visible.
  const left=-.87,right=.87,bottom=-.68,top=.90;
  const zoom=Math.min(3.5,(right-left)/Math.max(maxX-minX,.001),(top-bottom)/Math.max(maxY-minY,.001));
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const dx=clamp(-marker.x*zoom,left-minX*zoom,right-maxX*zoom);
  const dy=clamp(bottom-marker.y*zoom,bottom-minY*zoom,top-maxY*zoom);
  const m=camera.projectionMatrix.elements;
  m[0]*=zoom;m[5]*=zoom;m[8]-=dx;m[9]-=dy;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return {yaw,viewYaw:a,zoom,coverage:[(maxX-minX)*zoom/2,(maxY-minY)*zoom/2],
    bounds:[(minX*zoom+dx+1)/2,(1-maxY*zoom-dy)/2,(maxX*zoom+dx+1)/2,(1-minY*zoom-dy)/2]};
}

export function createNavigationCamera() {
  return new T.PerspectiveCamera(47,NAV_WIDTH/NAV_HEIGHT,near,1300);
}

export function routeWindow(track,s,halfWidth,start=-NAV_PAST,end=NAV_AHEAD) {
  const a=[], b=[];
  const count=Math.ceil((end-start)/NAV_STEP);
  for(let i=0;i<=count;i++){
    const at=s+start+(end-start)*i/count;
    const left=new T.Vector3(),right=new T.Vector3();
    track.trackPose(at,-halfWidth,left);
    track.trackPose(at,halfWidth,right);
    left.y+=.2;right.y+=.2;
    a.push(left);b.push(right);
  }
  return a.concat(b.reverse());
}

function screen(p,camera) {
  const v=p.clone().applyMatrix4(camera.projectionMatrix);
  return [NAV_WIDTH*(v.x*.5+.5),NAV_HEIGHT*(.5-v.y*.5)];
}

export function projectPoint(p,camera) {
  const v=p.clone().applyMatrix4(camera.matrixWorldInverse);
  if(v.z>-near)return null;
  return screen(v,camera);
}

// Clip to the camera's near plane before perspective division. A tight
// hairpin or a backwards-facing car can otherwise project behind the camera.
export function projectPolygon(points,camera) {
  const input=points.map(p=>p.clone().applyMatrix4(camera.matrixWorldInverse));
  const clipped=[];
  for(let i=0;i<input.length;i++){
    const a=input[(i+input.length-1)%input.length], b=input[i];
    const aa=a.z<=-near, bb=b.z<=-near;
    if(aa!==bb)clipped.push(a.clone().lerp(b,(-near-a.z)/(b.z-a.z)));
    if(bb)clipped.push(b);
  }
  return clipped.map(p=>screen(p,camera));
}
