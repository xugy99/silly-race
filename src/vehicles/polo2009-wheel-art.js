import * as T from 'three';
import {mergeGeometries} from '../../assets/three-r160/utils/BufferGeometryUtils.js';
import {canvasTexture} from '../shared/textures.js';
import {refineWheelFace} from './polo2009-mesh.js';

const wheelTemplates=new Map();

// At normal chase distance, a five-spoke wheel optimised for screen-space
// appearance. The exact high-detail tire remains available for near cameras
// and the garage, with identical radius, track width and animation pivot.
export function roadWheel(sign){
  const g=new T.Group(),radius=.29775,width=.195;g.name='Polo accurate 195/55R15 tire LOD';
  const tire=new T.MeshStandardMaterial({color:0x19191a,roughness:.93,envMapIntensity:.18});
  const p=[[.175,-width*.45],[.223,-width*.50],[.267,-width*.5],[.291,-width*.41],[radius,-width*.28],[radius,width*.28],[.291,width*.41],[.267,width*.5],[.223,width*.5],[.175,width*.45]].map(v=>new T.Vector2(...v));
  const rubber=new T.Mesh(new T.LatheGeometry(p,48).rotateZ(Math.PI/2),tire);rubber.name='Polo 195mm low-detail tire';rubber.castShadow=true;g.add(rubber);
  return g;
}

// Original 9N3 6Jx15 ET43 VW Charade face, part 6Q0601025R: the
// rounded triangular windows belong to one continuous cast five-star face.
// Five separate 5x100 lug recesses, not an oversized disconnected hub cover.
export function charadeWheelFace(sign,fine=true){
  const key=sign+'|'+fine;if(wheelTemplates.has(key))return wheelTemplates.get(key).clone(true);
  const group=new T.Group();group.name='Polo 15 inch OEM five-star alloy assembly';
  const alloy=new T.MeshStandardMaterial({color:0xb1b3b3,metalness:.67,roughness:.26,envMapIntensity:.65,side:T.DoubleSide});
  alloy.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.78);\n#include <opaque_fragment>');};alloy.customProgramCacheKey=()=> 'polo-neutral-cast-alloy';
  const dark=new T.MeshStandardMaterial({color:0x292b2c,metalness:.36,roughness:.48});
  const rotor=new T.MeshStandardMaterial({color:0x6e7070,metalness:.72,roughness:.49});
  const cap=new T.MeshStandardMaterial({color:0x313334,metalness:.30,roughness:.30});
  const axis=sign*Math.PI/2;
  // 6Jx15 ET43: flange outer envelope stays inside the 195mm tire.
  // Accurate cast rims have a recessed face, not a floating hubcap.
  const inset=.035;
  const polar=(r,a)=>new T.Vector2(r*Math.cos(a),r*Math.sin(a));
  const face=new T.Shape();face.absarc(0,0,.184,0,2*Math.PI,false);
  for(let i=0;i<5;i++){
    const a=(i+.5)*Math.PI*2/5;
    const pt=(r,t)=>polar(r,a+t);
    const w=new T.Path();let q=pt(.076,0);w.moveTo(q.x,q.y);
    let c=pt(.074,-.18),e=pt(.099,-.28);w.quadraticCurveTo(c.x,c.y,e.x,e.y);
    e=pt(.163,-.395);w.lineTo(e.x,e.y);c=pt(.176,-.395);e=pt(.176,-.27);w.quadraticCurveTo(c.x,c.y,e.x,e.y);
    for(let k=1,kMax=fine?16:6;k<=kMax;k++){q=pt(.176,-.27+.54*k/kMax);w.lineTo(q.x,q.y);}
    c=pt(.176,.395);e=pt(.163,.395);w.quadraticCurveTo(c.x,c.y,e.x,e.y);
    e=pt(.099,.28);w.lineTo(e.x,e.y);c=pt(.074,.18);e=pt(.076,0);w.quadraticCurveTo(c.x,c.y,e.x,e.y);w.closePath();face.holes.push(w);
    const hole=new T.Path();q=polar(.050,i*Math.PI*2/5);hole.absarc(q.x,q.y,.0125,0,Math.PI*2,true);face.holes.push(hole);
  }
  const extrusion=new T.ExtrudeGeometry(face,{depth:.010,bevelEnabled:true,bevelSize:.0045,bevelThickness:.0045,bevelSegments:fine?4:2,curveSegments:fine?40:12,steps:1});
  const geo=fine?refineWheelFace(extrusion):extrusion;
  // A shallow dish: center recessed ~7 mm, spoke faces curve toward the rim.
  const p=geo.attributes.position,n=geo.attributes.normal,tmp=new T.Vector3();
  const profile=(x,y)=>{const r=Math.hypot(x,y),u=Math.min(r/.184,1),a=Math.atan2(y,x);return .010*u*u+.0035*Math.sin(Math.PI*u)*u*Math.cos(5*a);};
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,p.getZ(i)+profile(x,y));
    // Transform the original curved-bevel normal by the analytic dish
    // derivative. Long ear-cut triangles cannot create fake crease normals.
    const eps=.0001,dzdx=(profile(x+eps,y)-profile(x-eps,y))/(2*eps),dzdy=(profile(x,y+eps)-profile(x,y-eps))/(2*eps),nz=n.getZ(i);
    tmp.set(n.getX(i)-dzdx*nz,n.getY(i)-dzdy*nz,nz).normalize();n.setXYZ(i,tmp.x,tmp.y,tmp.z);
  }geo.rotateY(axis);
  const star=new T.Mesh(geo,alloy);star.name='Continuous cast alloy five-spoke face with five lug bores';star.position.x=sign*(.100-inset);group.add(star);
  const ringProfile=[[.161,-.054],[.177,-.054],[.185,-.020],[.192,-.006],[.195,.001],[.192,.007],[.183,.009],[.178,-.001],[.174,-.025],[.161,-.054]].map(v=>new T.Vector2(...v));
  const barrel=new T.Mesh(new T.LatheGeometry(ringProfile,fine?96:36).rotateZ(-sign*Math.PI/2),alloy);barrel.position.x=sign*(.111-inset);group.add(barrel);
  // The private asset already carries axle-specific stationary brake hardware.
  const center=new T.Mesh(new T.CylinderGeometry(.034,.036,.007,fine?56:20).rotateZ(Math.PI/2),alloy);center.position.x=sign*(.114-inset);group.add(center);
  const hubcap=new T.Mesh(new T.CylinderGeometry(.027,.030,.006,fine?56:20).rotateZ(Math.PI/2),cap);hubcap.position.x=sign*(.119-inset);group.add(hubcap);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5,y=.050*Math.sin(a),z=-sign*.050*Math.cos(a);
    const recess=new T.Mesh(new T.CylinderGeometry(.0118,.0118,.013,fine?20:8).rotateZ(Math.PI/2),dark);recess.position.set(sign*(.101-inset),y,z);group.add(recess);
    const lug=new T.Mesh(new T.CylinderGeometry(.0075,.0085,.007,6).rotateZ(Math.PI/2),rotor);lug.position.set(sign*(.105-inset),y,z);group.add(lug);
  }
  const logo=canvasTexture(128,128,c=>{
    c.fillStyle='#242627';c.beginPath();c.arc(64,64,62,0,2*Math.PI);c.fill();c.translate(64,64);
    c.strokeStyle='#d0d1cd';c.lineWidth=5;c.beginPath();c.arc(0,0,53,0,Math.PI*2);c.stroke();c.lineWidth=6;
    c.beginPath();c.moveTo(-19,-34);c.lineTo(0,2);c.lineTo(19,-34);c.stroke();
    c.beginPath();c.moveTo(-39,-12);c.lineTo(-17,35);c.lineTo(0,7);c.lineTo(17,35);c.lineTo(39,-12);c.stroke();
  });
  const badge=new T.Mesh(new T.CircleGeometry(.026,fine?48:18),new T.MeshBasicMaterial({map:logo,side:T.DoubleSide,toneMapped:false}));
  badge.rotation.y=axis;badge.position.x=sign*(.123-inset);group.add(badge);
  if(fine)addTireSidewall(group,sign);
  // Merge by material; one wheel face uses four material draw calls, not 15.
  const buckets=new Map();group.updateMatrixWorld(true);
  for(const n of [...group.children]){if(!n.isMesh||n===badge||n.material.transparent)continue;const k=n.material.uuid;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(n);}
  for(const ns of buckets.values())if(ns.length>1){const gs=ns.map(n=>(n.geometry.index?n.geometry.toNonIndexed():n.geometry.clone()).applyMatrix4(n.matrix));const merged=mergeGeometries(gs,false);for(const g of gs)g.dispose();if(merged){const m=new T.Mesh(merged,ns[0].material);group.add(m);for(const n of ns)n.removeFromParent();}}
  wheelTemplates.set(key,group.clone(true));return group;
}

let tireSidewallMap;

function addTireSidewall(group,sign){
  if(!tireSidewallMap)tireSidewallMap=canvasTexture(1024,1024,c=>{
    c.clearRect(0,0,1024,1024);c.translate(512,512);c.strokeStyle='rgba(118,118,110,.20)';c.lineWidth=2;
    for(const r of [401,426,458,480]){c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke();}
    function arcText(t,r,angle,size){c.save();c.rotate(angle);c.font='bold '+size+'px Arial';c.fillStyle='rgba(120,119,110,.65)';c.textAlign='center';const width=c.measureText(t).width/r;let a=-width*.5;for(const ch of t){const w=c.measureText(ch).width/r;c.save();c.rotate(a+w*.5);c.fillText(ch,0,-r);c.restore();a+=w;}c.restore();}
    arcText('HANKOOK',423,0,48);arcText('195/55 R15 85H',431,Math.PI,30);arcText('OPTIMO K407',433,Math.PI*.5,24);arcText('RADIAL  TUBELESS',434,-Math.PI*.5,23);
  });
  const geo=new T.RingGeometry(.212,.281,96,5).rotateY(sign*Math.PI/2);const m=new T.Mesh(geo,new T.MeshBasicMaterial({map:tireSidewallMap,transparent:true,depthWrite:false,opacity:.48,toneMapped:false,side:T.DoubleSide}));m.name='Polo original tire sidewall specification';m.position.x=sign*.0980;group.add(m);
}

export function fitWheelhouseLiners(car){
  const mat=new T.MeshStandardMaterial({color:0x171718,roughness:.99,envMapIntensity:.05,side:T.DoubleSide});
  for(const end of [-1,1])for(const side of [-1,1]){const pos=[],idx=[],nt=52;for(let i=0;i<=nt;i++){const a=-.09+(Math.PI+.18)*i/nt;for(const [x,r] of [[.50,.352],[.787,.336]])pos.push(side*x,.299+r*Math.sin(a),end*1.23+r*Math.cos(a));}
    for(let i=0;i<nt;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,mat);m.name='Polo moulded inner wheelhouse liner';car.chassis.add(m);car.driverParts.push(m);
  }
}
