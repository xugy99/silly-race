import * as T from 'three';
import {mergeGeometries} from '../../assets/three-r160/utils/BufferGeometryUtils.js';

// Domestic 2009 1.4 automatic photographed rear, Autohome spec 5808,
// 2010061815331010371.jpg. Calibrate both inscriptions against the retained
// approximately 103mm Volkswagen roundel. The authentic POLO 1.4 is a
// single horizontal group; the earlier two-line European-style layout is wrong.
let chromeEnvironment;
function neutralChromeEnvironment(){if(chromeEnvironment)return chromeEnvironment;const faces=[];for(let i=0;i<6;i++){const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,0,32);g.addColorStop(0,i===2?'#ededed':'#bcbcbc');g.addColorStop(.55,'#818181');g.addColorStop(1,'#373737');c.fillStyle=g;c.fillRect(0,0,32,32);c.fillStyle='#e0e0e0';c.fillRect(0,3,32,6);faces.push(canvas);}chromeEnvironment=new T.CubeTexture(faces);chromeEnvironment.colorSpace=T.SRGBColorSpace;chromeEnvironment.needsUpdate=true;return chromeEnvironment;}
function rearChrome(){
  const material=new T.MeshStandardMaterial({color:0xdadbdc,metalness:.89,roughness:.20,envMap:neutralChromeEnvironment(),envMapIntensity:1.05,emissive:0x777777,emissiveIntensity:.15});
  material.name='Polo China factory neutral polished electroplated tail lettering';
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','float badgeGray=dot(outgoingLight,vec3(.2126,.7152,.0722));outgoingLight=vec3(badgeGray)*vec3(.96,1.,1.055)+vec3(.14);\n#include <opaque_fragment>');};
  material.customProgramCacheKey=()=> 'polo-china-tail-neutral-chrome';return material;
}
// Intersect actual painted hatch triangles in the model's own physical space.
// Each new letter follows the local curved panel, without floating on a plane.
function hatchProjection(root){
  root.updateWorldMatrix(true,true);const inv=root.matrixWorld.clone().invert(),surfaces=[];
  root.traverse(n=>{if(!n.isMesh||n.material.name!=='Polo China 2009 OEM silver metallic')return;const g=n.geometry,p=g.attributes.position,ix=g.index,mat=inv.clone().multiply(n.matrixWorld);if(!p)return;
    for(let i=0,N=ix?.count??p.count;i<N;i+=3){const v=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,ix?ix.getX(i+k):i+k).applyMatrix4(mat));if(v.some(q=>q.z> -1.51)||v.every(q=>q.y<.79)||v.every(q=>q.y>1.0)||v.every(q=>q.x>.64)||v.every(q=>q.x<-.64))continue;
      const [a,b,c]=v,den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)<1e-9)continue;surfaces.push({a,b,c,den,x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),y0:Math.min(a.y,b.y,c.y),y1:Math.max(a.y,b.y,c.y)});}
  });
  return {surfaces:surfaces.length,sample(x,y){let z=Infinity;for(const {a,b,c,den,x0,x1,y0,y1} of surfaces){if(x<x0-1e-6||x>x1+1e-6||y<y0-1e-6||y>y1+1e-6)continue;const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/den,v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/den,w=1-u-v;if(Math.min(u,v,w)>-1e-5)z=Math.min(z,u*a.z+v*b.z+w*c.z);}return z;}};
}
const poly=pts=>{const s=new T.Shape(pts.map(p=>new T.Vector2(...p)));s.closePath();return s;};
function rect(path,x,y,w,h,r){path.moveTo(x+r,y);path.lineTo(x+w-r,y);path.quadraticCurveTo(x+w,y,x+w,y+r);path.lineTo(x+w,y+h-r);path.quadraticCurveTo(x+w,y+h,x+w-r,y+h);path.lineTo(x+r,y+h);path.quadraticCurveTo(x,y+h,x,y+h-r);path.lineTo(x,y+r);path.quadraticCurveTo(x,y,x+r,y);path.closePath();return path;}
function glyph(char){
  // Bold wide OEM 2006–09 POLO hatch lettering, not thin proportional Arial.
  const w={P:30,O:33,L:24,'1':15,'.':5,'4':23}[char],h=25,s=7.3;let sh;
  if(char==='O'){sh=rect(new T.Shape(),0,0,w,h,11.3);sh.holes.push(rect(new T.Path(),s,s,w-2*s,h-2*s,5.0));}
  else if(char==='P'){sh=new T.Shape();sh.moveTo(0,0);sh.lineTo(0,h);sh.lineTo(w-9,h);sh.quadraticCurveTo(w,h,w,h-8.8);sh.quadraticCurveTo(w,h-17,w-9,h-17);sh.lineTo(s,h-17);sh.lineTo(s,0);sh.closePath();sh.holes.push(rect(new T.Path(),s,13,w-2*s-1.5,6.4,2.6));}
  else if(char==='L')sh=poly([[0,0],[w,0],[w,s],[s,s],[s,h],[0,h]]);
  else if(char==='1')sh=poly([[0,0],[w,0],[w,s],[10,s],[10,h],[5,h],[0,20],[0,13],[4,16],[4,s],[0,s]]);
  else if(char==='.')sh=rect(new T.Shape(),0,0,w,w,1);
  else {sh=poly([[0,5],[0,11],[14,h],[w,h],[w,10],[w+1,10],[w+1,5],[w,5],[w,0],[17,0],[17,5]]);sh.holes.push(poly([[7,10],[17,10],[17,20]]));}
  return {sh,w:w+Number(char==='4')};
}
export function fitChinaRearTrim(root){
  const lookup=label=>{let hit=null;const canonical=v=>v.replace(/[^a-z0-9]/gi,'').toLowerCase();root.traverse(n=>{if(n.isMesh&&canonical(n.name)===canonical(label))hit=n;});return hit;};
  const oldChina=lookup('Shanghai Volkswagen domestic raised rear badge'),oldPolo=lookup('POLO raised model designation'),old14=lookup('1.4 raised engine displacement'),emblem=lookup('mirror-material.003');
  if(!oldChina?.isMesh||!oldPolo?.isMesh||!old14?.isMesh)return {corrected:false,reason:'source rear badge nodes absent'};
  const hatch=hatchProjection(root),material=rearChrome();let misses=0,minZ=Infinity,maxZ=-Infinity;
  function paintPoint(x,y,depth){let z=hatch.sample(x,y);if(!Number.isFinite(z)){misses++;z=-1.735;}minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);return [x,y,z-depth];}
  // Existing authentic Chinese glyphs are physical extruded shapes. Restore
  // their observed width/height and mask-free contact with the curved hatch.
  const china=oldChina.geometry.clone(),cp=china.attributes.position;china.computeBoundingBox();const box=china.boundingBox;
  for(let i=0;i<cp.count;i++){const nx=(cp.getX(i)-box.min.x)/(box.max.x-box.min.x),ny=(cp.getY(i)-box.min.y)/(box.max.y-box.min.y),d=(box.max.z-cp.getZ(i))/(box.max.z-box.min.z);cp.setXYZ(i,...paintPoint(.410+(nx-.5)*.176,.926+(ny-.5)*.024,.0007+d*.0028));}
  china.computeVertexNormals();china.computeBoundingBox();china.computeBoundingSphere();
  const chinaMesh=new T.Mesh(china,material);chinaMesh.name='Polo original domestic 上海大众 raised chrome badge';chinaMesh.receiveShadow=true;chinaMesh.userData.keepLocal=true;
  const letters=[],word='POLO 1.4';let offset=0;
  for(const char of word){if(char===' '){offset+=10;continue;}const {sh,w}=glyph(char);const g=new T.ExtrudeGeometry(sh,{depth:2,bevelEnabled:true,bevelSegments:2,bevelSize:.38,bevelThickness:.38,curveSegments:12,steps:1});letters.push({g,offset});offset+=w+3.2;}
  const width=offset-3.2,scale=.193/width;
  for(const {g,offset:start} of letters){const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,...paintPoint(-.398-((start+p.getX(i))-width*.5)*scale,.921+(p.getY(i)-12.5)*.001,.0010+(p.getZ(i)+.38)*.001));g.computeVertexNormals();}
  const rendered=mergeGeometries(letters.map(x=>x.g),false);for(const {g} of letters)g.dispose();
  if(misses||!rendered){china.dispose();rendered?.dispose();material.dispose();return {corrected:false,reason:'hatch surface projection incomplete',misses,triangles:hatch.surfaces};}
  rendered.computeBoundingBox();rendered.computeBoundingSphere();const right=new T.Mesh(rendered,material);right.name='Polo China one-line bold POLO 1.4 embossed chrome lettering';right.receiveShadow=true;right.userData.keepLocal=true;
  for(const n of [oldChina,oldPolo,old14])n.removeFromParent();root.add(chinaMesh,right);
  // Independent stamped ring and V/W insert were both metallic; source outer
  // diameter 138 mm exaggerated the reference's ~116 mm roundel. Preserve
  // visible original shapes, shrink about their actual shared center and seat
  // onto the same painted hatch. No other chrome or exterior geometry changes.
  const roundels=[];root.traverse(n=>{if(!n.isMesh||n.material.name!=='Polished metallic chrome')return;const g=n.geometry;g.computeBoundingBox();const b=g.boundingBox;if(b.min.x>-.11&&b.max.x<.11&&b.min.y>.78&&b.max.y<.97&&b.max.z< -1.74&&b.min.z> -1.82)roundels.push(n);});
  let roundelCorrection=false;
  if(roundels.length===2&&roundels.includes(emblem)){
    // Reconstruct the small actual era roundel's exposed metal: a separate
    // concentric polished outer ring, graphite recess and continuous V/W
    // strokes. No solid silver backing and no blue-sky wash over its lettering.
    const radius=.058,centerX=-.0072,centerY=.87915,sh=new T.Shape();sh.absarc(0,0,radius,0,Math.PI*2,false);const hole=new T.Path();hole.absarc(0,0,.050,0,Math.PI*2,true);sh.holes.push(hole);
    const stroke=(xy,half)=>{const pts=xy.map(([x,y])=>new T.Vector2(x,y)),norm=[];for(let i=1;i<pts.length;i++){const d=pts[i].clone().sub(pts[i-1]).normalize();norm.push(new T.Vector2(-d.y,d.x));}const side=(i,sign)=>{const n=i===0?norm[0]:i===pts.length-1?norm.at(-1):norm[i-1].clone().add(norm[i]).normalize(),f=i===0||i===pts.length-1?1:Math.max(.56,Math.abs(n.dot(norm[i])));return pts[i].clone().addScaledVector(n,half*sign/f);};return new T.Shape(pts.map((_,i)=>side(i,1)).concat(pts.map((_,i)=>side(pts.length-1-i,-1))));};
    const v=stroke([[-.025,.043],[0,.012],[.025,.043]],.0043),w=stroke([[-.046,.014],[-.023,-.038],[0,-.007],[.023,-.038],[.046,.014]],.0043);
    const chromeParts=[sh,v,w].map(s=>new T.ExtrudeGeometry(s,{depth:.0016,bevelEnabled:true,bevelSegments:2,bevelSize:.00045,bevelThickness:.00045,curveSegments:40,steps:1}));
    const disk=new T.CircleGeometry(.0504,96);let bad=0;
    function project(g,depth){const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=centerX-p.getX(i),y=centerY+p.getY(i),z=hatch.sample(x,y);if(!Number.isFinite(z)){bad++;continue;}p.setXYZ(i,x,y,z-depth-p.getZ(i));}g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();}
    for(const g of chromeParts)project(g,.0033);project(disk,.0012);
    const chromeGeo=mergeGeometries(chromeParts,false);for(const g of chromeParts)g.dispose();
    if(!bad&&chromeGeo){const circleMat=rearChrome();circleMat.color.setHex(0xc4c5c5);circleMat.emissiveIntensity=.06;circleMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','float badgeGray=dot(outgoingLight,vec3(.2126,.7152,.0722));outgoingLight=vec3(badgeGray)*vec3(.96,1.,1.055)+vec3(.09);\n#include <opaque_fragment>');};circleMat.customProgramCacheKey=()=> 'polo-china-tail-roundel-neutral-chrome';
      const darkMat=new T.MeshStandardMaterial({color:0x24282b,metalness:.15,roughness:.56,envMap:neutralChromeEnvironment(),envMapIntensity:.21,side:T.DoubleSide});darkMat.name='Polo original recessed graphite rear medallion inset';
      const ring=new T.Mesh(chromeGeo,circleMat),inset=new T.Mesh(disk,darkMat);ring.name='Polo era 116mm physical VW chrome ring and V-W letters';inset.name='Polo real rear roundel dark recess';ring.userData.keepLocal=inset.userData.keepLocal=true;for(const n of roundels)n.removeFromParent();root.add(ring,inset);roundelCorrection=true;
    }else{chromeGeo?.dispose();disk.dispose();for(const n of roundels){n.material=material;n.userData.keepLocal=true;}}
  }else if(emblem?.isMesh){emblem.material=material;emblem.userData.keepLocal=true;}
  return {corrected:true,hatchTriangles:hatch.surfaces,misses,china:{center:[.410,.926],width:.176,height:.024},right:{center:[-.398,.921],width:.193,height:.025},localSurfaceZ:[minZ,maxZ],neutralVolkswagenRoundel:Boolean(emblem?.isMesh),roundelMeshes:roundels.length,roundelCorrection};
}
