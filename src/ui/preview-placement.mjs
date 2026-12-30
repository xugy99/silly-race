import * as T from '../../three.module.js';
export function corners(box){return Array.from({length:8},(_,i)=>new T.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z));}
export function wheelBottoms(car){
 car.group.updateWorldMatrix(true,true);
 return (car.spinners??[]).map(wheel=>{
  let lowest=null;
  wheel.traverse(o=>{if(!o.isMesh||!o.visible)return;const a=o.geometry.attributes.position;if(!a)return;
   for(let i=0;i<a.count;i++){const p=new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);if(!lowest||p.y<lowest.y)lowest=p;}
  });return lowest;
 }).filter(Boolean);
}
export function groundBicycle(car,road){
 if(car.kind!=='pelican'||!road)return null;
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 const sample=()=>wheelBottoms(car).map(p=>{ray.set(p.clone().addScaledVector(down,-2),down);ray.far=4;const hit=ray.intersectObject(road,true)[0];return hit?{point:p,road:hit.point,gap:p.y-hit.point.y}:null;}).filter(Boolean);
 let before=sample();if(before.length!==2)return {valid:false};
 // A rigid whole-bike rotation and translation; wheel meshes and scale stay intact.
 const from=before[1].point.clone().sub(before[0].point).normalize(),to=before[1].road.clone().sub(before[0].road).normalize();
 car.group.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(from,to));
 for(let i=0;i<2;i++){const samples=sample();car.group.position.y-=samples.reduce((s,p)=>s+p.gap,0)/samples.length;}
 for(const pad of car.pads??[]){const p=pad.getWorldPosition(new T.Vector3());ray.set(p.clone().add(new T.Vector3(0,2,0)),down);const hit=ray.intersectObject(road,true)[0];if(hit){p.y=hit.point.y+.008;pad.position.copy(pad.parent.worldToLocal(p));}}
 return {valid:true,before:before.map(p=>p.gap),after:sample().map(p=>p.gap)};
}
// Build once per prepared world. Only rendered surface geometry can obstruct a
// view. In particular Sprite.raycast requires a camera and is never a surface test.
const opaque = m => m && m.visible && !m.isShadowMaterial && m.colorWrite !== false && (!m.transparent || m.opacity >= .95);
function visibleSurface(object, camera, excluded) {
 if(!object.isMesh || !object.geometry || !object.layers.test(camera.layers))return false;
 for(let p=object;p;p=p.parent){
  if(!p.visible || p===excluded || p.name==='sky' || p.userData.previewHelper)return false;
 }
 return [object.material].flat().some(opaque);
}
// A track ribbon can run for kilometres. Partition its index range for
// sight tests only. The small views share buffers and never enter the scene.
function sightSections(mesh){
 const {index,attributes}=mesh.geometry,sections=[],point=new T.Vector3();
 const stride=256*3;
 for(let start=0;start<index.count;start+=stride){
  const count=Math.min(stride,index.count-start),geometry=new T.BufferGeometry();
  geometry.attributes=attributes;geometry.index=index;geometry.setDrawRange(start,count);
  geometry.boundingBox=new T.Box3();
  for(let i=start;i<start+count;i++){
   geometry.boundingBox.expandByPoint(point.fromBufferAttribute(attributes.position,index.getX(i)));
  }
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
  sections.push(geometry);
 }
 return sections;
}
export function createSightQuery(scene,camera,{maxInstances=10000,maxTriangles=50000,partition=false}={}) {
 const objects=[];
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(o.isMesh && o.geometry){
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  // Three's aggregate instance box is computed once, never once per ray.
  if(o.isInstancedMesh && !o.boundingBox)o.computeBoundingBox();
  const split=partition&&!o.isInstancedMesh&&o.geometry.index?.count>3000&&
    o.geometry.drawRange.count===Infinity&&!Array.isArray(o.material)&&o.name!=='sky';
  objects.push({object:o,sections:split?sightSections(o):null});
 }});
 const ray=new T.Raycaster();ray.camera=camera;
 const box=new T.Box3(),matrix=new T.Matrix4(),local=new T.Matrix4(),point=new T.Vector3();
 const proxy=new T.Mesh();
 const stats={rays:0,instanceTests:0,triangleTests:0,conservative:0};
 const intersects=()=>{
  const hit=ray.ray.intersectBox(box,point);
  return !!hit && (box.containsPoint(ray.ray.origin)||hit.distanceTo(ray.ray.origin)<=ray.far);
 };
 return {stats, blocked(car,eye,targets){
  let blocked=0;
  for(const target of targets){
   const direction=target.clone().sub(eye),length=direction.length();
   if(length<=.22)continue;
   ray.set(eye,direction.normalize());ray.near=.1;ray.far=length-.12;stats.rays++;
   let instances=0,triangles=0,obstruction=false;
   for(const {object,sections} of objects){
    if(!visibleSurface(object,camera,car.group))continue;
    box.copy(object.isInstancedMesh?object.boundingBox:object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
    if(!intersects())continue;
    const count=object.isInstancedMesh?object.count:sections?.length??1;
    for(let i=0;i<count;i++){
     if(object.isInstancedMesh){
      if(++instances>maxInstances){stats.conservative++;obstruction=true;break;}
      stats.instanceTests++;object.getMatrixAt(i,local);matrix.multiplyMatrices(object.matrixWorld,local);
     }else matrix.copy(object.matrixWorld);
     const geometry=sections?.[i]??object.geometry;
     box.copy(geometry.boundingBox).applyMatrix4(matrix);
     if(!intersects())continue;
     const cost=Math.ceil(Math.min(geometry.drawRange.count,geometry.index?.count??geometry.attributes.position.count)/3);
     if(triangles+cost>maxTriangles){stats.conservative++;obstruction=true;break;}
     triangles+=cost;stats.triangleTests+=cost;
     // Use a single Mesh proxy, so InstancedMesh.raycast cannot expand the
     // entire batch again. Material groups retain their actual visibility.
     proxy.geometry=geometry;proxy.material=object.material;proxy.matrixWorld.copy(matrix);
     const hits=[];proxy.raycast(ray,hits);
     if(hits.some(hit=>opaque(Array.isArray(object.material)?object.material[hit.face.materialIndex]:object.material))){obstruction=true;break;}
    }
    if(obstruction)break;
   }
   if(obstruction)blocked++;
  }
  return blocked;
 }};
}
export function blockedSightLines(scene,car,eye,targets,camera=new T.PerspectiveCamera()){
 return createSightQuery(scene,camera).blocked(car,eye,targets);
}
export function fitPreviewCamera(camera,box,angle,shift=0,hero=false,elevation=.15){
 const centre=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
 let distance=Math.max(size.length()*(hero ? .92 : 1.25),hero?3.1:4);
 for(let i=0;i<36;i++){
  camera.position.set(centre.x-Math.sin(angle)*distance,centre.y+distance*elevation,centre.z-Math.cos(angle)*distance);
  camera.lookAt(centre);camera.updateProjectionMatrix();camera.projectionMatrix.elements[8]=shift;camera.projectionMatrix.elements[9]=hero ? .13 : -.10;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();camera.updateMatrixWorld(true);
  if(corners(box).every(p=>{p.project(camera);return p.x>-.87&&p.x<(hero ? .94 : .87)&&p.y>(hero?-.72:-.55)&&p.y<(hero ? .63 : .44)&&p.z<1;}))break;
  distance*=1.08;
 }
 return distance;
}
