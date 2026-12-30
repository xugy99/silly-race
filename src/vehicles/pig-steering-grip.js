import * as T from '../../three.module.js';

// The GLB exporter groups primitives by material, not by articulated limb.
// The first two cars have a separate first-person sleeve mesh and gloves on
// the yoke. The four later cars have both gloves and sleeves in Export_Body.
// Bind the actual authored vertices (no new GLB or duplicate hands) to a small
// independent arm rig, leaving the head, torso and vehicle geometry untouched.
const DRIVER_MATERIALS=new Set(['SuitMain','SuitSecond','GloveLeather','PilotBelt']);
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const sideOf=c=>c.min.z>.06?1:c.max.z<-.06?-1:0;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const axes=[V(0,0,1),V(1,0,0)];

// Weld the seams created by UV/normal splits. Group whole components before
// weighting so belts on the torso and the actual gloves cannot get mixed.
export function driverComponents(geometry){
  const p=geometry.attributes.position,parents=new Int32Array(p.count),seen=new Map();
  const root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
  const join=(a,b)=>{parents[root(a)]=root(b);};
  for(let i=0;i<p.count;i++){
    parents[i]=i;
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*100000)).join(',');
    if(seen.has(key))join(i,seen.get(key));else seen.set(key,i);
  }
  const index=geometry.index,n=index?.count??p.count;
  for(let i=0;i<n;i+=3){const a=index?index.getX(i):i;join(a,index?index.getX(i+1):i+1);join(a,index?index.getX(i+2):i+2);}
  const groups=new Map(),v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const k=root(i);let g=groups.get(k);
    if(!g){g={vertices:[],min:V(Infinity,Infinity,Infinity),max:V(-Infinity,-Infinity,-Infinity)};groups.set(k,g);}
    g.vertices.push(i);v.fromBufferAttribute(p,i);g.min.min(v);g.max.max(v);
  }
  return [...groups.values()].map(g=>({...g,center:g.min.clone().lerp(g.max,.5)}));
}

// Calibrated from the authored shoulder, elbow pad and cuff centres in each
// mesh. Coordinates are GLTF local metres (X forward, Y up, Z across).
function anchors(kind,side,separate){
  const mirror=(x,y,z)=>V(x,y,z*side);
  if(separate)return [mirror(-.13,.93,.285),mirror(.07,.79,.335),mirror(.264,.975,.214)];
  if(kind==='rose')return [mirror(-.156,.632,.164),mirror(.015,.616,.242),mirror(.166,.688,.181)];
  return [mirror(-.140,.620,.14),mirror(.023,.569,.252),mirror(.155,.652,.209)];
}

function project(p,a,b){const v=b.clone().sub(a);const t=T.MathUtils.clamp(p.clone().sub(a).dot(v)/v.lengthSq(),0,1);return {t,d:p.distanceToSquared(a.clone().addScaledVector(v,t))};}

function weightGeometry(mesh,arms,separate){
  const name=mesh.material.name,g=mesh.geometry,p=g.attributes.position;
  const index=new Uint16Array(p.count*4),weight=new Float32Array(p.count*4);let changed=0;
  for(let i=0;i<p.count;i++)weight[i*4]=1;
  const set=(i,parts)=>{let k=i*4;for(let j=0;j<4;j++){index[k+j]=parts[j]?.[0]??0;weight[k+j]=parts[j]?.[1]??0;}changed++;};
  const point=new T.Vector3();
  for(const c of driverComponents(g)){
    const side=sideOf(c);if(!side)continue;
    const a=arms[side<0?0:1],{shoulder,elbow,wrist,upperId,lowerId,handId}=a;
    if(name==='SuitMain'){
      // Only the connected sleeves, not the central suit/legs.
      if(c.max.x<elbow.x||c.min.y<elbow.y-.13)continue;
      for(const i of c.vertices){
        point.fromBufferAttribute(p,i);
        const u=project(point,shoulder,elbow),l=project(point,elbow,wrist);
        if(u.d<l.d){
          const root=smooth(0,.24,u.t),bend=smooth(.72,1,u.t);
          set(i,[[0,1-root],[upperId,root*(1-bend)],[lowerId,root*bend]]);
        }else{
          const wristWeight=smooth(.67,1,l.t);set(i,[[lowerId,1-wristWeight],[handId,wristWeight]]);
        }
      }
    }else{
      let bone;
      if(name==='GloveLeather')bone=handId;
      else if(name==='PilotBelt'){if(c.center.x>wrist.x-.055&&c.center.y>wrist.y-.16)bone=handId;}
      else if(name==='SuitSecond'){
        if(c.center.x>wrist.x-.045&&c.center.y>wrist.y-.16)bone=handId;
        else if(c.center.y>Math.min(elbow.y,shoulder.y)-.08){
          // The shoulder cap and elbow pad follow their rigid local sections.
          if(c.center.distanceTo(elbow)<c.center.distanceTo(shoulder))bone=lowerId;
          else if(c.center.distanceTo(shoulder)<.12)bone=upperId;
        }
      }
      if(bone)for(const i of c.vertices)set(i,[[bone,1]]);
    }
  }
  if(!changed)return null;
  const out=g.clone();out.setAttribute('skinIndex',new T.BufferAttribute(index,4));out.setAttribute('skinWeight',new T.BufferAttribute(weight,4));return out;
}

// Solve elbow position with the original upper/lower lengths and the fixed
// shoulder. In full-lock near the edge of reach, extend only as necessary;
// the planted hand remains on the actual handle, never on a separate wheel.
function solveArm(a,target){
  const {shoulder,elbow,wrist}=a;
  const direction=target.clone().sub(shoulder),d=Math.max(.00001,direction.length());direction.multiplyScalar(1/d);
  const u=shoulder.distanceTo(elbow),l=elbow.distanceTo(wrist);
  const bias=elbow.clone().sub(shoulder);bias.addScaledVector(direction,-bias.dot(direction));
  if(bias.lengthSq()<1e-8)bias.copy(axes[0]).addScaledVector(direction,-direction.z);
  if(bias.lengthSq()<1e-8)bias.copy(axes[1]).addScaledVector(direction,-direction.x);
  bias.normalize();
  // A high hand crosses the wheel; let the elbow drop and stay lateral,
  // rather than straightening a rigid arm toward the driver's eyes.
  const turn=T.MathUtils.smoothstep(target.distanceTo(wrist),.08,.34);
  const down=V(0,-1,a.side*.65);down.addScaledVector(direction,-down.dot(direction)).normalize();
  bias.lerp(down,.74*turn).normalize();
  const along=T.MathUtils.clamp((d*d+u*u-l*l)/(2*d),0,d),height=Math.max(Math.sqrt(Math.max(0,u*u-along*along)),.045*turn);
  return shoulder.clone().addScaledVector(direction,along).addScaledVector(bias,height);
}
function aimBone(bone,from,to,at,atNew){
  bone.quaternion.setFromUnitVectors(to.clone().sub(from).normalize(),atNew.clone().sub(at).normalize());
  bone.position.copy(at).sub(from.clone().applyQuaternion(bone.quaternion));
}
function transformBone(bone,rotation,pivot){bone.quaternion.copy(rotation);bone.position.copy(pivot).sub(pivot.clone().applyQuaternion(rotation));}

export function fitPigSteeringGrip(car,part,tilt,spin,rig,separate){
  // Include full player/rival rigs (spectating may use their cockpit). Do not
  // allocate the skeleton for static garage models.
  if(car.group.userData.preview)return null;
  const bones=Array.from({length:7},()=>new T.Bone());
  const skeleton=new T.Skeleton(bones);
  const arms=[-1,1].map((side,i)=>{const [shoulder,elbow,wrist]=anchors(car.kind,side,separate);const n=i*3+1;return {side,shoulder,elbow,wrist,upperId:n,lowerId:n+1,handId:n+2};});
  const source=part.quaternion.clone(),sourceInv=source.clone().invert(),column=tilt.quaternion.clone(),columnInv=column.clone().invert();
  const pivot=tilt.position.clone().applyQuaternion(sourceInv),rotation=new T.Quaternion();
  const meshes=[];
  part.traverse(m=>{if(m.isMesh&&DRIVER_MATERIALS.has(m.material.name))meshes.push(m);});
  let count=0;
  for(const m of meshes){
    const geometry=weightGeometry(m,arms,separate);if(!geometry)continue;
    const skin=new T.SkinnedMesh(geometry,m.material);
    skin.name=m.name;skin.position.copy(m.position);skin.quaternion.copy(m.quaternion);skin.scale.copy(m.scale);
    skin.castShadow=m.castShadow;skin.receiveShadow=m.receiveShadow;skin.layers.mask=m.layers.mask;skin.userData={...m.userData,pigSteeringLimb:true};
    skin.frustumCulled=false;skin.bindMode='detached';skin.bind(skeleton,new T.Matrix4());
    m.parent.add(skin);m.removeFromParent();count++;
  }
  if(!count)return null;
  const stats={kind:'yoke',wheelAngle:0,hands:[],skinnedMeshes:count};car.group.userData.steeringGrip=stats;
  return angle=>{
    // Compose in the same coordinate system and order as the visible yoke.
    rotation.copy(sourceInv).multiply(column).multiply(spin.quaternion).multiply(columnInv).multiply(source);
    stats.wheelAngle=angle;
    for(const a of arms){
      const target=a.wrist.clone().sub(pivot).applyQuaternion(rotation).add(pivot);
      const elbow=solveArm(a,target);
      aimBone(bones[a.upperId],a.shoulder,a.elbow,a.shoulder,elbow);
      aimBone(bones[a.lowerId],a.elbow,a.wrist,elbow,target);
      transformBone(bones[a.handId],rotation,pivot);
      stats.hands[a.side<0?0:1]={side:a.side,angle,release:0,shoulder:a.shoulder.toArray(),wrist:target.toArray(),elbow:elbow.toArray(),rimError:bones[a.handId].position.clone().add(a.wrist.clone().applyQuaternion(bones[a.handId].quaternion)).distanceTo(target)};
    }
    for(const bone of bones)bone.updateMatrixWorld(true);
    skeleton.update();
  };
}
