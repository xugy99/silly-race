import * as T from 'three';
import {connectedMeshBounds} from './polo2009-mesh.js';

// Reflectors are real aluminium optical parts, not body paint. A compact
// high-contrast neutral environment approximates the incident light around
// the lamp and preserves the bright/dark reflection bands on its facets.
let opticalEnvironment;
function neutralOpticalEnvironment(){
  if(opticalEnvironment)return opticalEnvironment;
  const faces=[];for(let i=0;i<6;i++){const c=document.createElement('canvas');c.width=c.height=64;const q=c.getContext('2d');q.fillStyle='#202328';q.fillRect(0,0,64,64);const g=q.createLinearGradient(0,0,0,64);g.addColorStop(0,i===2?'#ffffff':'#dce2e4');g.addColorStop(.35,'#70767a');g.addColorStop(.60,'#17191b');g.addColorStop(1,'#929799');q.fillStyle=g;q.fillRect(0,0,64,64);q.fillStyle='#f8fbff';q.fillRect(i%2?8:42,5,8,48);q.fillStyle='#111217';q.fillRect(i%2?27:18,4,5,54);faces.push(c);}opticalEnvironment=new T.CubeTexture(faces);opticalEnvironment.colorSpace=T.SRGBColorSpace;opticalEnvironment.needsUpdate=true;return opticalEnvironment;
}
function metal(name,color,roughness,intensity){const m=new T.MeshStandardMaterial({color,metalness:.96,roughness,envMap:neutralOpticalEnvironment(),envMapIntensity:intensity,side:T.DoubleSide});m.name=name;return m;}
function lid(name,tint,thickness){const m=new T.MeshPhysicalMaterial({name,color:0xffffff,metalness:0,roughness:.025,transmission:.985,ior:1.49,thickness,attenuationColor:tint,attenuationDistance:.018,envMap:neutralOpticalEnvironment(),envMapIntensity:.60,side:T.FrontSide,transparent:false,opacity:1,depthWrite:true});return m;}
function addPart(car,node,geometry,material,name,exteriorOnly=true){const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.position.copy(node.position);mesh.quaternion.copy(node.quaternion);mesh.scale.copy(node.scale);mesh.receiveShadow=true;mesh.userData.poloExteriorOnly=exteriorOnly;mesh.userData.keepLocal=true;node.parent.add(mesh);if(exteriorOnly)car.driverParts.push(mesh);return mesh;}
function split(car,n,parts){const g=n.geometry;for(const [mat,idx,name,exteriorOnly=true] of parts){if(!idx.length)continue;const cg=g.clone();cg.setIndex(idx);addPart(car,n,cg,mat,name,exteriorOnly);}const stale=car.driverParts.indexOf(n);if(stale>=0)car.driverParts.splice(stale,1);n.removeFromParent();}

// The retained 9N3 source model already contains the OEM lamp exterior
// and the two concave reflector bowls, metal ring and filament components.
// Split the shared silver material into its optical functions by topology
// and actual component position. No replacement of the approved car shell.
export function fitPoloOpticalLamps(car,model){
  let opticalFaces=0,coverFaces=0,frontCoverCount=0,rearCoverCount=0,rearRims=0;
  const trim=metal('Polo normal-trim silver satin optical housing',0xadb2b6,.25,.95),bowls=metal('Polo headlamp faceted polished aluminium reflector',0xebeff0,.11,1.15),rim=metal('Polo optical bright reflector perimeter',0xd2d7d9,.15,1.05),bulbs=metal('Polo real halogen bulb metal and filament',0x9a9b9d,.22,.95);
  trim.metalness=.72;
  const tailMetal=metal('Polo recessed red-filtered tail reflector interior',0xb6a5a5,.24,.75);tailMetal.metalness=.76;
  const tailOuter=metal('Polo actual narrow rear circular optical rim',0xe1e4e5,.17,1.08);tailOuter.metalness=.93;
  const frontCover=lid('Polo OEM clear main headlamp polycarbonate lens',0xf5fbff,.004),rearClear=lid('Polo OEM clear rear lower signal lens',0xf8fbff,.004),rearRed=lid('Polo OEM red optical rear lens',0xf13949,.004);
  const nodes=[];model.traverse(n=>{if(n.isMesh)nodes.push(n);});
  for(const n of nodes){const name=n.material?.name||'',g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix||!p)continue;
    if(name==='Clear front lamp polycarbonate'||name==='Tinted rear red lamp transparent cover'){
      const front=[],rear=[];for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],z=ids.reduce((s,k)=>s+p.getZ(k),0)/3;(z>1.45?front:rear).push(...ids);}
      if(name.startsWith('Tinted')){
        // Standard 9N3 rear lamp has a thin outer optical circular border,
        // seen behind the red lens in the original Chinese 2009 photographs.
        // Fit the ring onto the actual curved donor lens, not a flat decal.
        const tris=[];for(let j=0;j<rear.length;j+=3){const [a,b,c]=rear.slice(j,j+3).map(k=>new T.Vector3().fromBufferAttribute(p,k));const den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)>1e-9)tris.push({a,b,c,den});}
        const zAt=(x,y)=>{let z=Infinity;for(const {a,b,c,den} of tris){const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/den,v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/den,w=1-u-v;if(Math.min(u,v,w)>-1e-5)z=Math.min(z,u*a.z+v*b.z+w*c.z);}return z;};
        for(const cx of [-.617,.608]){const ringGeo=new T.RingGeometry(.086,.090,96,1),rp=ringGeo.attributes.position;let bad=0;for(let j=0;j<rp.count;j++){const x=cx+rp.getX(j),y=.860+rp.getY(j)*.97,z=zAt(x,y);if(!Number.isFinite(z)){bad++;continue;}rp.setXYZ(j,x,y,z+.004);}if(bad){ringGeo.dispose();continue;}ringGeo.computeVertexNormals();addPart(car,n,ringGeo,tailOuter,'Polo real rear circular reflector border');rearRims++;}
      }
      split(car,n,[[frontCover,front,'Polo real transparent exterior headlamp cover'],[name.startsWith('Tinted')?rearRed:rearClear,rear,name.startsWith('Tinted')?'Polo real red rear optical enclosure':'Polo real clear rear signal enclosure']]);coverFaces+=(front.length+rear.length)/3;frontCoverCount+=Number(front.length>0);rearCoverCount+=Number(rear.length>0);continue;
    }
    if(!n.name.startsWith('mirror-material002')||name!=='Polished metallic chrome')continue;
    const conn=connectedMeshBounds(g),keep=[],body=[],reflect=[],rings=[],filament=[];
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],x=ids.reduce((s,k)=>s+Math.abs(p.getX(k)),0)/3,y=ids.reduce((s,k)=>s+p.getY(k),0)/3,z=ids.reduce((s,k)=>s+p.getZ(k),0)/3;
      if(z<1.45||x<.25){keep.push(...ids);continue;}
      const b=conn.bounds.get(conn.find(ids[0])),w=b.max[0]-b.min[0],h=b.max[1]-b.min[1],outer=(x-.629)**2/.075**2+(y-.704)**2/.064**2,inner=(x-.469)**2/.050**2+(y-.669)**2/.048**2;
      if(w<.05&&h<.05)filament.push(...ids);
      else if(w<.19&&h>.06&&z<1.68)rings.push(...ids);
      else if((outer<1.12&&z<1.67)||(inner<1.0&&z<1.84))reflect.push(...ids);
      else if(h<.026)rings.push(...ids);
      else body.push(...ids);
    }
    const sets=[[n.material,keep,'Polo original unaffected chrome',false],[trim,body,'Polo headlamp dark optical housing'],[bowls,reflect,'Polo retained concave headlamp reflector bowls'],[rim,rings,'Polo retained headlamp reflector rims'],[bulbs,filament,'Polo retained halogen filament and metal bulb']];opticalFaces+=(body.length+reflect.length+rings.length+filament.length)/3;split(car,n,sets);
  }
  // Preserve the source circular tail reflector, but make its clear optical
  // ring silver rather than painted sky-blue.
  model.traverse(n=>{if(n.isMesh&&n.name.startsWith('oilcooler-material003')&&n.material?.name==='Polished metallic chrome')n.material=tailMetal;});
  return {opticalFaces,coverFaces,frontCoverCount,rearCoverCount,rearRims,physicalTransmission:true};
}
