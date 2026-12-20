import { rpmFor } from './instruments.js';
import {roadBody} from './road-bodies.js';
import * as T from 'three';
import {DATA} from '../race/vehicle-physics.mjs';

const bodyRows = {
  truck: [[-3.98,1.10,.46,2.29],[-3.80,1.24,.42,2.65],[-3.39,1.25,.37,2.72],[-2.15,1.25,.37,2.72],[-1.78,1.17,.44,2.55]],
  f1: [[-3.00,.135,.22,.36],[-2.72,.16,.22,.41],[-2.15,.22,.22,.48],[-1.5,.30,.22,.60],[-.79,.39,.22,.68],[-.28,.40,.22,.73],[.42,.39,.23,.83],[1.12,.35,.24,.86],[1.75,.29,.24,.74],[2.23,.22,.25,.56]],
};

// Loft rounded cross sections instead of stacking boxes. All z positions are
// metres relative to the chassis origin; negative z points down the road.
export function loft(rows, mat, arch) {
  const positions = [], indices = [], N = 64;
  for (const [z, w, bottom, top] of rows) {
    for (let i=0;i<N;i++) {
      const t = Math.PI*2*i/N, c=Math.cos(t), s=Math.sin(t);
      let x=w * Math.sign(c) * Math.abs(c)**.62;
      // A crease at the shoulders gives the doors and fenders their own surfaces.
      if(arch&&s>.1&&s<.9)x*=1+.014*Math.sin(s*Math.PI);
      let y=(bottom+top)/2 + (top-bottom)/2 * Math.sign(s)*Math.abs(s)**.48;
      if(arch && s>.24) {
        const dz=Math.min(...arch.z.map(ax=>Math.abs(z-ax)));
        const shoulder=Math.exp(-(((Math.abs(c)-.73)/.23)**2));
        y+=.045*shoulder*Math.exp(-((dz/.45)**2));
      }
      if(arch && s<.28 && Math.abs(x)>w*.61) {
        const dz=Math.min(...arch.z.map(ax=>Math.abs(z-ax)));
        if(dz<arch.r) {
          const a=arch.h+Math.sqrt(arch.r**2-dz**2);
          y=Math.max(y,T.MathUtils.lerp(y,Math.min(top-.025,a),T.MathUtils.smoothstep(Math.abs(x)/w,.61,.94)));
        }
      }
      positions.push(x,y,z);
    }
  }
  for(let j=0;j<rows.length-1;j++) for(let i=0;i<N;i++){
    const a=j*N+i,b=j*N+(i+1)%N,c=a+N,d=b+N;
    indices.push(a,b,c,b,d,c);
  }
  for(let i=1;i<N-1;i++) indices.push(0,i+1,i,(rows.length-1)*N,(rows.length-1)*N+i,(rows.length-1)*N+i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mat);
  mesh.castShadow=true; mesh.receiveShadow=true;
  return mesh;
}
const cabins={
  truck:{x:1.16,a:-3.83,b:-1.84,y:1.67,roof:2.68,fa:-3.62,rb:-1.92},
};

function bar(g,a,b,rad,mat) {
  const v=new T.Vector3(...a), w=new T.Vector3(...b), d=w.clone().sub(v);
  const mesh=new T.Mesh(new T.CylinderGeometry(rad,rad,d.length(),8),mat);
  mesh.position.copy(v).lerp(w,.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()); g.add(mesh);return mesh;
}
export function interpolateRows(rows,step=.035){
  const out=[];
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1],n=Math.ceil((b[0]-a[0])/step);
    const prev=rows[Math.max(0,i-1)], next=rows[Math.min(rows.length-1,i+2)];
    for(let j=0;j<n;j++){
      const t=j/n,t2=t*t,t3=t2*t;
      out.push(a.map((x,k)=>k===0?T.MathUtils.lerp(x,b[k],t):
        (2*t3-3*t2+1)*x+(t3-2*t2+t)*(b[k]-prev[k])*.5+(-2*t3+3*t2)*b[k]+(t3-t2)*(next[k]-x)*.5));
    }
  }
  out.push(rows.at(-1));return out;
}

const badgeTexture=new Map();
function mark(k) {
  if(badgeTexture.has(k))return badgeTexture.get(k);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const c=canvas.getContext('2d');
  c.translate(64,64);c.lineJoin='round';c.lineCap='round';
  c.lineWidth=7;c.strokeStyle='#d6dce2';c.fillStyle='#181c27';
  const shape=(draw,fill,stroke=false)=>{c.beginPath();draw();if(fill)c.fill();if(stroke)c.stroke();};
  const poly=p=>{c.moveTo(...p[0]);for (const xy of p.slice(1))c.lineTo(...xy);c.closePath();};
  if(k==='mazda6') {
    shape(()=>c.ellipse(0,0,52,39,0,0,Math.PI*2),true,true);
    shape(()=>{c.moveTo(-42,-12);c.bezierCurveTo(-34,-5,-12,-1,0,19);c.bezierCurveTo(12,-1,34,-5,42,-12);c.bezierCurveTo(26,-32,10,-24,0,-14);c.bezierCurveTo(-10,-24,-26,-32,-42,-12);},false,true);
  } else if(k==='ferrari'||k==='f1') {
    c.fillStyle='#f7d643';shape(()=>poly([[-39,-51],[39,-51],[32,21],[16,39],[0,52],[-16,39],[-32,21]]),true);
    c.fillStyle='#197a44';c.fillRect(-32,-47,22,5);c.fillStyle='#faf7ea';c.fillRect(-10,-47,21,5);c.fillStyle='#be202d';c.fillRect(11,-47,21,5);
    c.fillStyle='#111117';shape(()=>poly([[-19,28],[-8,10],[-16,-5],[-29,-11],[-22,-20],[-2,-9],[3,-22],[15,-33],[27,-28],[27,-18],[17,-16],[14,-7],[25,5],[17,10],[8,3],[6,17],[21,30],[14,34],[1,25],[-2,14],[-13,31]]),true);
    c.strokeStyle='#131318';c.lineWidth=5;shape(()=>{c.moveTo(-6,8);c.quadraticCurveTo(-36,7,-30,-17);},false,true);
  } else if(k==='rally'){
    c.fillStyle='#0c1d38';shape(()=>poly([[-59,-48],[59,-48],[43,34],[0,59],[-43,34]]),true,true);
    c.font='italic 900 71px sans-serif';c.fillStyle='#ff6c20';c.textAlign='center';c.fillText('K',-3,24);
  } else if(k==='golf'){
    shape(()=>c.arc(0,0,49,0,Math.PI*2),true,true);
    shape(()=>{c.moveTo(-22,-30);c.lineTo(0,-4);c.lineTo(22,-30);c.moveTo(-37,-7);c.lineTo(-20,27);c.lineTo(0,1);c.lineTo(20,27);c.lineTo(37,-7);},false,true);
  } else if(k==='van'){
    shape(()=>c.roundRect(-49,-40,98,80,13),true,true);
    c.fillStyle='#d6dce2';shape(()=>poly([[-31,-28],[-20,-28],[-18,-6],[18,-6],[20,-28],[31,-28],[26,27],[14,27],[17,6],[-17,6],[-14,27],[-26,27]]),true);
  } else if(k==='truck'){
    shape(()=>c.arc(-5,6,38,0,Math.PI*2),true,true);
    shape(()=>{c.moveTo(24,-23);c.lineTo(51,-51);c.lineTo(30,-51);c.moveTo(51,-51);c.lineTo(51,-29);},false,true);
    c.fillStyle='#e0e3e7';c.font='bold 14px sans-serif';c.textAlign='center';c.fillText('VOLVO',-5,12);
  } else if(k==='comet'||k==='manta'){
    c.fillStyle=k==='comet'?'#ffbc2a':'#35f2cc';shape(()=>c.arc(0,0,51,0,7),true);
    c.fillStyle='#17182f';c.font='italic 900 54px Arial';c.textAlign='center';c.fillText(k==='comet'?'36':'82',-3,20);
  } else {
    c.fillStyle='#f4b82f';shape(()=>c.arc(0,0,47,0,Math.PI*2),true);
    c.fillStyle='#7e5015';shape(()=>c.ellipse(-5,12,27,15,0,0,Math.PI*2),true);
    shape(()=>c.arc(10,-6,14,0,Math.PI*2),true);
    c.fillStyle='#fff4c2';shape(()=>c.ellipse(26,-3,11,5,0,0,Math.PI*2),true);
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;badgeTexture.set(k,t);return t;
}
export function putBadge(g,k,x,y,z,w,face=1,rx=0) {
  const m=new T.Mesh(new T.PlaneGeometry(w,w),new T.MeshBasicMaterial({map:mark(k),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,side:T.DoubleSide}));
  m.position.set(x,y,z);m.rotation.y=face===1?0:Math.PI;m.rotation.x=rx;g.add(m);return m;
}
function frontPiece(g, points,mat) {
  const outer=points.map(p=>new T.Vector3(...p));
  const mid=outer.reduce((a,v)=>a.add(v),new T.Vector3()).multiplyScalar(1/outer.length);
  const g2=new T.BufferGeometry();
  const xyz=[],uv=[];
  const bounds=new T.Box3().setFromPoints(outer),extent=bounds.getSize(new T.Vector3());
  const side=extent.z>extent.x;
  for(let i=0;i<outer.length;i++)for(const v of [mid,outer[i],outer[(i+1)%outer.length]]){
    xyz.push(...v);const u=side?(v.z-bounds.min.z)/Math.max(.001,extent.z):(v.x-bounds.min.x)/Math.max(.001,extent.x);uv.push(u,(v.y-bounds.min.y)/Math.max(.001,extent.y));
  }
  g2.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g2.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g2.computeVertexNormals();
  const material=mat.clone();material.side=T.DoubleSide;const mesh=new T.Mesh(g2,material);g.add(mesh);return mesh;
}
function chromeEdge(g,p,metal,r=.010) { for(let i=0;i<p.length;i++)bar(g,p[i],p[(i+1)%p.length],r,metal); }
export function aerodynamicWing(g,x,width,z,y,chord,mat) {
  const rows=[];
  for(let i=0;i<=24;i++){
    const t=i/24;
    const xx=x-width/2+t*width;
    const rise=.038*(2*t-1)**2;
    for(let j=0;j<20;j++){
      const a=j/20*Math.PI*2;
      const zz=z+Math.cos(a)*chord/2;
      rows.push(xx,y+rise+Math.sin(a)*.025+(zz-z)*.20,zz);
    }
  }
  const ix=[];for(let i=0;i<24;i++)for(let j=0;j<20;j++){const a=i*20+j,b=i*20+(j+1)%20;ix.push(a,b,a+20,b,b+20,a+20);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(rows,3));geo.setIndex(ix);geo.computeVertexNormals();
  const mat2=mat.clone();mat2.side=T.DoubleSide;const mesh=new T.Mesh(geo,mat2);mesh.castShadow=true;g.add(mesh);return mesh;
}
let grilleMap;
function grilleMaterial() {
  if(!grilleMap){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=192;const c=canvas.getContext('2d');
    c.fillStyle='#080a0d';c.fillRect(0,0,512,192);
    for(let y=-1;y<10;y++)for(let x=-1;x<22;x++){
      const px=24*x+(y%2)*12,py=20*y;c.strokeStyle='#333940';c.lineWidth=2.4;c.beginPath();
      for(let j=0;j<6;j++){const a=j*Math.PI/3,xx=px+12*Math.cos(a),yy=py+11*Math.sin(a);if(!j)c.moveTo(xx,yy);else c.lineTo(xx,yy);}c.closePath();c.stroke();
      c.strokeStyle='#161b20';c.lineWidth=1;c.stroke();
    }
    grilleMap=new T.CanvasTexture(canvas);grilleMap.colorSpace=T.SRGBColorSpace;grilleMap.anisotropy=4;
  }
  return new T.MeshStandardMaterial({map:grilleMap,roughness:.70,metalness:.30});
}
// Livery is mapped to the sidepod skin, so it follows the taper and undercut.
function sidepod(group,sign,paint,carbon) {
  const rows=interpolateRows([
    [-.57,.191,.395,.604],[-.508,.241,.336,.643],[-.28,.277,.269,.70],
    [.13,.311,.223,.705],[.49,.304,.213,.67],[.97,.271,.197,.553],
    [1.36,.177,.187,.403],[1.71,.079,.181,.329]
  ],.034);
  const shape=loft(rows,paint);
  const geo=shape.geometry;
  const positions=geo.attributes.position;
  const uv=[];
  for(let i=0;i<positions.count;i++){
    const [z,,low,high]=rows[Math.floor(i/64)];
    const y=positions.getY(i),t=(y-low)/(high-low);
    const x=positions.getX(i)*(1-.22*(1-t)**3);
    const center=.563-.184*T.MathUtils.smoothstep(z,.49,1.71);
    positions.setX(i,sign*center+x);
    uv.push(sign>0?(1.71-z)/2.28:(z+.57)/2.28,t);
  }
  geo.computeVertexNormals();
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const c=canvas.getContext('2d');
  // Keep the sponsor graphics separate from the selectable paint.
  c.save();
  if(sign<0){c.translate(1024,0);c.scale(-1,1);}
  c.beginPath();c.moveTo(0,0);c.lineTo(350,0);c.lineTo(560,190);
  c.lineTo(1024,206);c.lineTo(1024,256);c.lineTo(0,256);c.closePath();
  c.fillStyle='#10151d';c.fill();c.strokeStyle='#f5ba4e';c.lineWidth=7;c.stroke();
  c.restore();
  c.fillStyle='#fff7ed';c.font='italic 900 77px sans-serif';c.textAlign='center';
  c.fillText('OCTANE',sign>0?749:275,143,363);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  shape.material=paint.clone();shape.material.color.setHex(0xffffff);shape.material.map=map;
  const artwork=c.getImageData(0,0,1024,256);
  shape.material.recoat=value=>{
    c.putImageData(artwork,0,0);
    c.save();c.globalCompositeOperation='destination-over';
    c.fillStyle='#'+value.toString(16).padStart(6,'0');c.fillRect(0,0,1024,256);c.restore();
    map.needsUpdate=true;
  };
  shape.material.recoat(paint.color.getHex());
  group.add(shape);
  const port=loft([[-.585,.16,.428,.576],[-.558,.174,.41,.582]],carbon);
  port.position.x=.563*sign;group.add(port);
  for(let j=0;j<5;j++){
    const z=.25+j*.09,h=.705-(z-.25)*.115;
    bar(group,[sign*.46,h,z],[sign*.697,h-.016,z+.073],.012,carbon);
  }
}

function formulaCockpit(group,paint,black,metal,box){
  const liner=loft(interpolateRows([[-.67,.21,.46,.70],[-.48,.286,.45,.625],
    [.03,.309,.46,.60],[.331,.317,.49,.65],[.50,.298,.57,.90]]),black);
  group.add(liner);
  for(const sign of [-1,1]){
    const padding=loft(interpolateRows([[-.73,.048,.58,.692],[-.455,.071,.589,.824],
      [.064,.088,.632,.839],[.36,.084,.636,.911],[.565,.065,.73,.979]]),paint);
    padding.position.x=sign*.315;group.add(padding);
    for(const axle of [-1.78,1.82]){
      for(const h of [.27,.49]){
        for(const dz of [-.339,.339])bar(group,[sign*.199,h,axle+dz],[sign*.781,h-.014,axle],.018,black);
      }
      bar(group,[sign*.19,.565,axle+.19],[sign*.733,.249,axle],.021,metal);
    }
    bar(group,[sign*.326,.664,-.314],[sign*.705,.853,-.48],.02,black);
    const mirror=loft([[-.53,.067,.85,.883],[-.491,.123,.814,.9],[-.438,.117,.82,.889]],paint);
    mirror.position.x=sign*.715;group.add(mirror);
    box(.183,.052,.009,metal,sign*.716,.853,-.434);
  }
  const headrest=loft(interpolateRows([[.314,.168,.74,.932],[.39,.22,.79,1.068],[.546,.219,.794,1.084],[.732,.168,.754,.98]]),black);
  group.add(headrest);
  const airbox=loft(interpolateRows([[.379,.121,1.074,1.274],[.532,.153,.993,1.323],[.734,.158,.78,1.265],[1.064,.131,.724,1.098]]),paint);
  group.add(airbox);
  const mouth=new T.Mesh(new T.SphereGeometry(1,32,18),black);
  mouth.scale.set(.102,.077,.017);mouth.position.set(0,1.175,.377);group.add(mouth);
  box(.245,.044,.096,black,0,1.354,.589);
  box(.044,.082,.044,black,0,1.322,.589);
}

export function coachwork(g,k,m,box) {
  const {paint,black,glass,amber,white,red,metal}=m;
  const rubber=new T.MeshStandardMaterial({color:0x090b0e,roughness:.82});
  const satin=new T.MeshStandardMaterial({color:0x33373c,metalness:.58,roughness:.31});
  const grilleMesh=grilleMaterial();
  const rows=bodyRows[k];
  if(!rows)return roadBody(g,k,m,box,m.vehicle,putBadge,grilleMesh);
  // Keep the lower truck cab separate so its windshield is not filled by paint.
  const archZ = k==='truck'?[m.vehicle.wheelFZ]:null;
  const tire=DATA[k].tires[0];
  const shapeRows=k==='truck'?rows.map(([z,w,b,y])=>[z,w,b,Math.min(y,1.62)]):rows;
  const hull=loft(interpolateRows(shapeRows),paint,archZ?{z:archZ,r:tire+.055,h:tire}:null);
  if(k==='f1'){
    // Form a footwell inside the tub while keeping the raised sides intact.
    const positions=hull.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const inset=T.MathUtils.smoothstep(z,-.69,-.4)*(1-T.MathUtils.smoothstep(z,.24,.55))
        *(1-T.MathUtils.smoothstep(Math.abs(x),.23,.34));
      positions.setY(i,y-inset*Math.max(0,y-.54));
    }
    hull.geometry.computeVertexNormals();
  }
  g.add(hull);
  if(k==='f1'){
    for (const side of [-1,1]) {
      sidepod(g,side,paint,black);
      for(let j=0;j<3;j++) {
        const z=-2.83+j*.18, h=.205+j*.062;
        aerodynamicWing(g,side*.48,.95,z,h,.24,j===2?paint:black);
      }
      const tip=[ [side*.98,.19,-3.0],[side*.98,.40,-2.91],[side*.98,.44,-2.49],[side*.98,.20,-2.47] ];
      frontPiece(g,tip,paint);
      for (let j=0;j<3;j++) bar(g,[side*.30,.24,-1.22+j*.14],[side*.91,.24,-1.08+j*.14],.012,black);
      bar(g,[side*.09,.289,-2.811],[side*.091,.214,-2.839],.024,black);
      bar(g,[side*.973,.379,-2.89],[side*.973,.416,-2.51],.01,amber);
    }
    formulaCockpit(g,paint,black,metal,box);
    // Raised engine cover and airbox taper into the rear suspension.
    g.add(loft(interpolateRows([[.49,.19,.63,.83],[.68,.24,.65,1.17],[.96,.25,.61,1.19],[1.40,.20,.54,1.01],[1.94,.14,.44,.72],[2.19,.10,.39,.59]]),paint));
    box(.15,.115,.15,black,0,.423,2.337);
    for(let j=0;j<3;j++)box(.116,.017,.009,red,0,.391+j*.032,2.415);
    for(const side of [-1,1]) {
      bar(g,[side*.142,.443,-2.295],[side*.21,.544,-1.705],.009,amber);
      bar(g,[side*.21,.544,-1.705],[side*.287,.651,-1.017],.009,amber);
    }
    // Number and original race stripes are laid flat against the nose.
    const number=document.createElement('canvas');number.width=128;number.height=128;const ctx=number.getContext('2d');ctx.fillStyle='#e6e8e8';ctx.fillRect(10,8,108,112);ctx.fillStyle='#151820';ctx.font='italic bold 92px sans-serif';ctx.textAlign='center';ctx.fillText('7',64,100);
    const tex=new T.CanvasTexture(number);tex.colorSpace=T.SRGBColorSpace;const decal=new T.Mesh(new T.PlaneGeometry(.21,.29),new T.MeshBasicMaterial({map:tex,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));decal.rotation.x=-Math.PI/2+.197;decal.position.set(0,.539,-1.87);g.add(decal);
    putBadge(g,k,0,.407,-2.78,.13,1,-Math.PI/2);

    return;
  }
  const a=cabins[k], {x,y,roof,fa,rb}=a;
  const b=a.b,f=a.a,rx=x*.89;
  const wind=glass.clone();wind.side=T.DoubleSide;wind.depthWrite=false;
  wind.opacity=.91;wind.depthWrite=true;
  wind.roughness=.14;wind.metalness=.18;wind.envMapIntensity=.48;
  wind.side=T.FrontSide;
  const insideGlass=wind.clone();insideGlass.side=T.BackSide;insideGlass.opacity=.13;insideGlass.depthWrite=false;
  const windowPane=(p, bow=.025)=>{
    const verts=[],idx=[],n=16;
    const v=p.map(a=>new T.Vector3(...a));
    const normal=new T.Vector3().subVectors(v[1],v[0]).cross(new T.Vector3().subVectors(v[3],v[0])).normalize();
    const mid=v.reduce((a,b)=>a.add(b),new T.Vector3()).multiplyScalar(.25);
    const outward=new T.Vector3(mid.x,0,mid.z-(f+b)/2);const reverse=normal.dot(outward)<0;if(reverse)normal.negate();
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const u=i/n,t=j/n;
      const pt=v[0].clone().lerp(v[1],u).lerp(v[3].clone().lerp(v[2],u),t);
      pt.addScaledVector(normal,bow*Math.sin(Math.PI*u)*Math.sin(Math.PI*t));verts.push(...pt);
      if(i<n&&j<n){const a=j*(n+1)+i;if(reverse)idx.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2);else idx.push(a,a+1,a+n+1,a+1,a+n+2,a+n+1);}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();
    const m=new T.Mesh(geo,wind);m.name='cockpit-glazing';g.add(m);
    const inside=new T.Mesh(geo,insideGlass);inside.name='cockpit-glazing';g.add(inside);
  };
  const rim=paint.clone();rim.side=T.DoubleSide;
  const front=[[-x,y,f],[x,y,f],[rx,roof-.08,fa],[-rx,roof-.08,fa]];
  const rear=[[x,y,b],[-x,y,b],[-rx,roof-.08,rb],[rx,roof-.08,rb]];
  windowPane(front,k==='truck'?.04:.10);windowPane(rear,k==='truck'?.015:.05);
  const roofPart=loft(interpolateRows([[fa-.045,rx*.97,roof-.11,roof-.055],[fa+.075,rx,roof-.105,roof],[rb-.065,rx,roof-.105,roof],[rb+.04,rx*.97,roof-.11,roof-.055]]),paint);
  g.add(roofPart);
  const linerMat=new T.MeshStandardMaterial({color:0x222326,roughness:.93});
  g.add(loft(interpolateRows([[fa+.015,rx*.90,roof-.125,roof-.09],[fa+.095,rx*.94,roof-.125,roof-.09],[rb-.065,rx*.94,roof-.125,roof-.09],[rb+.015,rx*.90,roof-.125,roof-.09]]),linerMat));
  for(const side of [-1,1]){
    const p=[side*x,y,f],q=[side*rx,roof-.065,fa],r=[side*rx,roof-.065,rb],s=[side*x,y,b];
    windowPane([p,q,r,s],.035);
    // Dark weather seals are visible around each individual side window.
    for(const [from,to] of [[p,q],[q,r],[r,s],[s,p]])bar(g,from,to,k==='truck'?.025:.016,rubber);
    [ [p,q],[q,r],[r,s],[s,p] ].forEach(([from,to])=>bar(g,from,to,k==='truck'?.044:.027,rim));
    bar(g,[side*x,y,f+(b-f)*.62],[side*rx,roof-.065,fa+(rb-fa)*.62],.046,black);
    box(.06,.088,.028,amber,side*.984,.636,-3.969);
  }
  // Seats and headrests inside the cabin, visible through the glazing.
  const seatMat=new T.MeshStandardMaterial({color:0x202226,roughness:.88});
  for(const sign of [-1,1]){
    const seatZ=-2.43;
    const h=2.10;
    const back=new T.Mesh(new T.SphereGeometry(1,24,16),seatMat);back.scale.set(k==='truck'?.22:.19,.27,.075);back.position.set(sign*x*.48,h-.13,seatZ);back.rotation.x=-.12;g.add(back);
    const head=new T.Mesh(new T.SphereGeometry(1,20,12),seatMat);head.scale.set(.12,.085,.07);head.position.set(sign*x*.48,h+.13,seatZ+.02);g.add(head);
  }
  const grille=[[-.89,1.501,-4.002],[-.694,.641,-4.002],[.694,.641,-4.002],[.89,1.501,-4.002]];
  frontPiece(g,grille,grilleMesh);
  chromeEdge(g,grille,satin,.025);
  for(let i=0;i<5;i++)box(1.44+i*.069,.033,.037,satin,0,.708+i*.161,-4.027);
  bar(g,[-.68,.675,-4.052],[.798,1.484,-4.052],.023,metal);
  putBadge(g,k,0,1.062,-4.083,.285,-1);
  box(2.23,.105,.17,black,0,2.594,-3.699);
  const fairing=loft(interpolateRows([[-3.66,.99,2.59,2.7],[-3.18,1.13,2.54,2.96],[-2.50,1.19,2.56,3.105],[-1.845,1.18,2.55,3.133]]),paint);
  g.add(fairing);
  for(const sign of [-1,1]){
    const line=[[.831,.715],[.926,1.136],[1.063,1.183],[1.094,.671]];
    frontPiece(g,line.map(([x,y])=>[sign*x,y,-3.999]),black);
    bar(g,[sign*.89,.738,-4.02],[sign*1.034,1.136,-4.02],.022,white);
    bar(g,[sign*.89,.738,-4.02],[sign*1.069,.705,-4.02],.023,white);
    box(.134,.049,.039,amber,sign*.876,2.659,-3.673);
    box(.095,.3,.136,black,sign*1.17,2.28,-3.574);
  }
  putBadge(g,k,0,1.55,4.36,.25);
  if(k==='truck') {
    box(1.73,.42,7.8,black,0,.65,.12);
    box(2.52,2.28,5.92,[m.container,m.container,satin,satin,paint,paint],0,1.92,1.38);
    box(.037,2.22,.052,black,0,1.92,4.36);
    for(const z of [m.vehicle.wheelRZ,m.vehicle.tagAxleZ])box(2.23,.252,.252,black,0,.51/m.vehicle.shellScale[1],z);
    for(const sign of [-1,1]){
      box(.40,.60,1.71,satin,sign*.957,.604,-.33);
      for(const z of [-.98,.321])box(.44,.621,.068,metal,sign*.961,.612,z);
      box(.044,.128,5.81,paint,sign*1.285,.911,1.37);
      for(let i=0;i<6;i++)box(.023,.046,.208,amber,sign*1.313,.921,-1.07+.96*i);
      for(let i=0;i<4;i++)box(.198,.064,.064,metal,sign*1.078,1.04+i*.593,4.378);
      for(const z of [-1.56,4.293])box(.099,2.26,.112,satin,sign*1.234,1.931,z);
    }
    for(const side of [-1,1]){
      box(.055,.109,1.44,metal,side*1.183,.48,-.372);
      box(.31,.17,.047,red,side*.96,.77,4.36);
      bar(g,[side*1.10,2.17,-3.42],[side*1.49,2.17,-3.50],.029,black).name='Side mirror';
      box(.16,.32,.12,black,side*1.50,2.08,-3.50).name='Side mirror';
    }
    for(const yy of [.82,3.01]) box(2.54,.08,5.96,metal,0,yy,1.38);
    for (const side of [-1,1]) {
      for(let j=0;j<24;j++)box(.045,2.13,.035,satin,side*1.27,1.92,-1.42+j*.24);
      for(let j=0;j<3;j++)box(.27,.05,.52,metal,side*1.096,.38+j*.13,-1.92);
      bar(g,[side*1.21,.72,-3.27],[side*1.21,1.61,-3.33],.009,rubber);
      box(.055,.12,.22,metal,side*1.22,1.49,-2.46);
      for(let j=0;j<2;j++)bar(g,[side*(.18+j*.80),.84,4.37],[side*(.18+j*.80),2.98,4.37],.025,metal);
    }
    box(2.48,.24,.21,black,0,.49,4.34);
    for(const sign of [-1,1]){
      box(.431,.109,.03,red,sign*.918,.502,4.457);
      box(.087,.109,.03,amber,sign*1.156,.502,4.456);
    }
  }
}

const trim={comet:0x4a2731,manta:0x242450,rally:0x191d25,f1:0x171a1e,ferrari:0x242429,mazda6:0x252629,golf:0x22252a,van:0x373630,truck:0x343435,duck:0xf0a42c};
export function instrumentCluster(g,k,v,box) {
  const trimMat=new T.MeshStandardMaterial({color:trim[k],roughness:.66});
  const dashFront=v.wheelC[1]-(k==='duck'?.13:.24), eye=v.cock[0], x=v.seatX||0;
  const wide={comet:.85,manta:.94,rally:1.54,f1:.40,ferrari:1.35,mazda6:1.52,golf:1.48,van:1.74,truck:2.04,duck:.54}[k];
  const dy={comet:.267,manta:.267,rally:.215,f1:.25,ferrari:.21,mazda6:.21,golf:.22,van:.26,truck:.29,duck:.34}[k];
  const height=eye-dy-.04;
  // Rounded padded dash, instrument binnacle, door trim and stitched edges.
  const dashboard=loft(interpolateRows([[dashFront-.32,wide*.46,height-.08,height-.025],[dashFront-.19,wide*.50,height-.10,height+.036],[dashFront+.055,wide*.49,height-.09,height+.057],[dashFront+.12,wide*.46,height-.09,height+.01]],.025),trimMat);
  dashboard.castShadow=false;g.add(dashboard);
  if(!['f1','duck','comet','manta'].includes(k)){
    const interiorMat=new T.MeshStandardMaterial({color:0x313438,roughness:.85});
    box(wide*1.016,.262,.346,trimMat,0,height-.154,dashFront-.031);
    // Close the gap below the windscreen all the way out to the A-pillars.
    box(wide*1.08,.31,.46,trimMat,0,height-.151,dashFront-.254);
    box(wide*.998,.012,.024,interiorMat,0,height-.038,dashFront+.144);
    const consoleDrop=k==='rally'?.36:.248;
    box(.36,.36,.62,trimMat,0,height-consoleDrop,dashFront+.18);
    const width=wide*.51;
    for(const sign of [-1,1]){
      const doorTrim=new T.Mesh(new T.SphereGeometry(1,32,16),interiorMat);doorTrim.scale.set(.055,.14,.58);doorTrim.position.set(sign*width,height-.03,dashFront+.48);g.add(doorTrim);
      bar(g,[sign*(width-.034),height+.018,dashFront-.17],[sign*(width-.034),height+.018,dashFront+.92],.009,trimMat);
    }
    const binnacle=new T.Mesh(new T.SphereGeometry(1,32,16),trimMat);binnacle.scale.set(.241,.080,.06);binnacle.position.set(x,height+.038,dashFront+.029);g.add(binnacle);
  }
  let drawRoute=()=>{};
  const brushed=new T.MeshStandardMaterial({color:0x626973,metalness:.69,roughness:.38});
  const rubber=new T.MeshStandardMaterial({color:0x101117,roughness:.71});
  const edge=k==='rally'?0xff6620:k==='ferrari'||k==='golf'?0xe52823:0xb6bcc2;
  const accent=new T.MeshStandardMaterial({color:edge,roughness:.39});
  const canvas=document.createElement('canvas');canvas.width=512; canvas.height=192;
  const c=canvas.getContext('2d'), tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const screen=new T.Mesh(new T.PlaneGeometry(k==='f1'?.32:k==='duck'?.24:.40,.128),new T.MeshBasicMaterial({map:tex}));
  screen.position.set(x,eye-dy-.04+.057,dashFront+.135);screen.rotation.x=-.11;g.add(screen);
  if(['mazda6','golf','van','truck','ferrari','rally'].includes(k)){
    const consoles={rally:[.32,.17],ferrari:[.13,.19],mazda6:[.31,.135],golf:[.35,.18],van:[.39,.20],truck:[.35,.24]};
    const [w,h]=consoles[k], cx=x+.46;
    box(w,h,.038,trimMat,cx,height+.015,dashFront+.126);
    const info=document.createElement('canvas');
    info.width=384;info.height=192;
    const ic=info.getContext('2d'),infoTex=new T.CanvasTexture(info);
    infoTex.colorSpace=T.SRGBColorSpace;
    let lastIndex=-1,lastDistance=-1;
    drawRoute=(points,idx,call)=>{
      if(!points || (idx===lastIndex && lastDistance===call?.distance))return;
      lastDistance=call?.distance;
      lastIndex=idx;
      ic.fillStyle='#0a111a';ic.fillRect(0,0,384,192);
      ic.strokeStyle='#192c40';ic.lineWidth=2;
      for(let i=0;i<384;i+=24){
        ic.beginPath();ic.moveTo(i,0);ic.lineTo(i,192);ic.moveTo(0,i);ic.lineTo(384,i);ic.stroke();
      }
      ic.lineJoin='round';
      ic.beginPath();
      for(const [px,py] of points)ic.lineTo(px*.87+5,py*.87+8);
      ic.closePath();ic.lineWidth=14;ic.strokeStyle='#172538';ic.stroke();
      ic.lineWidth=6;ic.strokeStyle='#b2d2eb';ic.stroke();
      const [mx,my]=points[Math.floor(idx/6)%points.length];
      ic.fillStyle='#ff531d';ic.beginPath();ic.arc(mx*.87+5,my*.87+8,12,0,2*Math.PI);ic.fill();
      ic.strokeStyle='#fff';ic.lineWidth=3;ic.stroke();
      ic.fillStyle='#91a6be';ic.font='bold 22px sans-serif';
      ic.fillText(call?'NEXT TURN':'LAP PROGRESS',187,47,186);
      ic.fillStyle='#ffe080';ic.font='bold 40px sans-serif';
      ic.fillText(call?call.side+' '+call.grade:Math.floor(idx/(points.length*6)*100)+'%',187,105,184);
      ic.font='bold 28px monospace';ic.fillStyle='#e3eef9';
      ic.fillText(call?call.distance+' m':'GPS  /  ON',188,154,174);
      infoTex.needsUpdate=true;
    };
    // Screws, a trim strip, knurled dials and a bank of physical switches.
    bar(g,[-wide*.46,height-.055,dashFront+.154],[wide*.46,height-.055,dashFront+.154],.0045,accent);
    for(const side of [-1,1]){
      for(const sy of [-1,1]){
        const a=cx+side*w*.46,b=height+.015+sy*h*.411;
        bar(g,[a,b,dashFront+.145],[a,b,dashFront+.151],.0046,brushed);
      }
      const dx=cx+side*w*.37,dy=height-h*.5-.031;
      bar(g,[dx,dy,dashFront+.119],[dx,dy,dashFront+.169],.024,brushed);
      bar(g,[dx,dy,dashFront+.169],[dx,dy,dashFront+.174],.02,rubber);
      box(.003,.011,.004,accent,dx,dy+.012,dashFront+.176);
    }
    for(let j=-2;j<=2;j++){
      const bx=cx+j*Math.min(.032,w*.113),by=height-h*.5-.034;
      box(.022,.027,.018,rubber,bx,by,dashFront+.154);
      box(.014,.005,.009,j===0?accent:brushed,bx,by+.004,dashFront+.165);
    }
    if(k==='rally'){
      // Roll cage hugs the roof pillars, outside the forward sightline.
      for(const sign of [-1,1]){
        bar(g,[sign*.753,.84,-.831],[sign*.625,1.394,-.137],.026,accent);
        bar(g,[sign*.625,1.39,-.137],[sign*.625,1.38,1.1],.029,accent);
        bar(g,[sign*.753,.84,-.831],[sign*.716,.72,.62],.029,accent);
      }
      bar(g,[-.625,1.39,-.137],[.625,1.39,-.137],.03,rubber);
      // Raised mounting plate, rubber boot and sequential lever.
      box(.163,.021,.173,brushed,.025,.808,-.348);
      box(.126,.019,.137,rubber,.025,.828,-.348);
      bar(g,[.025,.82,-.35],[.025,.855,-.358],.038,rubber);
      bar(g,[.025,.6,-.32],[.025,.939,-.371],.014,brushed);
      bar(g,[.025,.903,-.366],[.025,.935,-.37],.026,accent);
      bar(g,[.025,.934,-.37],[.025,1.026,-.383],.029,rubber);
    }
    const glass = new T.MeshBasicMaterial({map:infoTex});
    const infoScreen=new T.Mesh(new T.PlaneGeometry(w*.85,h*.74),glass);infoScreen.position.set(cx,height+.022,dashFront+.15);g.add(infoScreen);
    const ventMat=new T.MeshStandardMaterial({color:0x17191a,roughness:.75});
    const silver=new T.MeshStandardMaterial({color:0x868887,roughness:.28,metalness:.64});
    for(const vx of [-1,1].map(sign=>sign*(wide*.5-.106))){
      const width=k==='truck'?.156:.11;
      box(width+.011,.078,.021,silver,vx,height-.004,dashFront+.141);
      box(width,.069,.018,ventMat,vx,height-.004,dashFront+.146);
      for(let i=0;i<4;i++)box(width,.005,.019,trimMat,vx,height-.027+i*.015,dashFront+.154);
    }
  }
  let last='';
  return (speed,rpm,gear,points,idx,call)=>{
    drawRoute(points,idx,call);
    const val=Math.round(Math.abs(speed)*3.6), tick=Math.floor(rpm*20), key=val+':'+tick+':'+gear;
    if(last===key)return;last=key;
    c.fillStyle='#070b12';c.fillRect(0,0,512,192);
    c.strokeStyle='#465364';c.lineWidth=4;c.strokeRect(3,3,506,186);
    const digital=['comet','manta','f1','ferrari','golf','duck','rally'].includes(k);
    // Shift lights advance in the same gear as the HUD and engine sound.
    for(let i=0;i<20;i++){
      c.fillStyle=i<tick?(i<11?'#48f5a1':i<16?'#ffce36':'#ff2e1a'):'#1c3040';
      c.fillRect(18+i*24,12,19,10);
    }
    if(!digital)for(const [cx,p] of [[79,rpm],[433,Math.min(1,val/(v.top*3.6))]]){
      const cy=104;
      for(let j=0;j<=24;j++){
        const a=Math.PI*(.75+j/16);
        c.strokeStyle=j>20?'#ff4624':'#c6d7e8';c.lineWidth=j%4?2:5;
        const r=j%4?52:46;
        c.beginPath();c.moveTo(cx+r*Math.cos(a),cy+r*Math.sin(a));
        c.lineTo(cx+59*Math.cos(a),cy+59*Math.sin(a));c.stroke();
      }
      const a=Math.PI*(.75+p*1.5);c.strokeStyle='#ff612f';c.lineWidth=5;
      c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+53*Math.cos(a),cy+53*Math.sin(a));c.stroke();
    }
    c.textAlign='center';c.fillStyle='#eef9ff';c.font='bold 77px monospace';
    c.fillText(String(val).padStart(2,'0'),256,98);
    c.fillStyle='#97bdd5';c.font='bold 23px monospace';c.fillText('KM/H',256,129);
    const gearText=speed<-.5?'R':gear===0?'N':String(gear);
    if(digital){
      c.fillStyle='#ffc95e';c.font='bold 61px monospace';c.fillText(gearText,108,100);
      c.fillStyle='#90adc2';c.font='bold 22px monospace';c.fillText('GEAR',108,130);
      c.fillText('RPM',408,130);c.fillStyle='#fff';c.font='bold 32px monospace';
      c.fillText(String(rpmFor(k,rpm)),408,93);
    }else{c.fillStyle='#ffb530';c.font='bold 28px sans-serif';c.fillText(gearText,256,165);}
    tex.needsUpdate=true;
  };
}
