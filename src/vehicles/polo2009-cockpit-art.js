import * as T from 'three';
import {canvasTexture} from '../shared/textures.js';
import {grainOn,smoothNormals,connectedMeshBounds} from './polo2009-mesh.js';

const sourceLabel=n=>n.name.replace(/_/g,' ');
function sourceNode(model,label){let match=null;model.traverse(n=>{if(sourceLabel(n)===label)match=n;});return match;}

// Actual mirror face follows the retained shell by ray projection. Share the
// game's existing rear camera render target, not two new reflection cameras.
export function mountSideMirrors(car,model){
  model.updateWorldMatrix(true,true);car.chassis.updateWorldMatrix(true,false);
  const ray=new T.Raycaster(),dir=new T.Vector3(0,0,-1),p=new T.Vector3(),inv=car.chassis.matrixWorld.clone().invert();
  const refl=new T.MeshBasicMaterial({color:0xb6babf,side:T.DoubleSide});
  const off=new T.MeshStandardMaterial({color:0x92999a,metalness:.60,roughness:.16,envMapIntensity:.45,side:T.DoubleSide});
  const mirrors=[],housing=[];model.traverse(n=>{if(n.isMesh&&n.name.startsWith('rollcage_01b-material001')&&n.material.name==='Polo China 2009 OEM silver metallic')housing.push(n);});
  for(const sign of [-1,1]){
    const sh=new T.Shape();sh.moveTo(-.75,-.93);sh.quadraticCurveTo(-1,-.88,-1,-.40);sh.lineTo(-.97,.36);sh.quadraticCurveTo(-.87,.90,-.49,.93);sh.lineTo(.67,.80);sh.quadraticCurveTo(1,.67,1,.18);sh.lineTo(.96,-.43);sh.quadraticCurveTo(.85,-.86,.50,-.91);sh.closePath();
    const g=new T.ShapeGeometry(sh,12),pos=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<pos.count;i++){
      const ux=pos.getX(i),uy=pos.getY(i),x=sign*(.891+ux*.079),y=.975+uy*.040;
      uv.setXY(i,(sign<0?.55:.95)-.50*(ux+1)*.5,(uy+1)*.5);
      p.set(x,y,1.5).applyMatrix4(car.chassis.matrixWorld);ray.set(p,dir.clone().transformDirection(car.chassis.matrixWorld));
      const hit=(housing.length?ray.intersectObjects(housing,false):ray.intersectObject(model,true)).find(h=>{p.copy(h.point).applyMatrix4(inv);return p.z>-.80&&p.z<-.40;});
      if(hit)p.copy(hit.point).applyMatrix4(inv);else p.set(x,y,-.566);
      p.z+=.002;pos.setXYZ(i,p.x,p.y,p.z);
    }
    g.computeVertexNormals();const m=new T.Mesh(g,off);m.name='Polo side mirror glass';car.chassis.add(m);mirrors.push(m);
  }
  // A real interior mirror, imaged by the existing race mirror target.
  const outline=new T.Shape();outline.moveTo(-.117,-.028);outline.quadraticCurveTo(-.125,-.028,-.125,-.018);outline.lineTo(-.125,.018);outline.quadraticCurveTo(-.125,.028,-.117,.028);outline.lineTo(.117,.028);outline.quadraticCurveTo(.125,.028,.125,.018);outline.lineTo(.125,-.018);outline.quadraticCurveTo(.125,-.028,.117,-.028);outline.closePath();
  const shellMat=new T.MeshStandardMaterial({color:0x242322,roughness:.67,envMapIntensity:.12});
  const shell=new T.Mesh(new T.ExtrudeGeometry(outline,{depth:.021,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:3,steps:1}),shellMat);shell.position.set(0,1.278,-.35);car.chassis.add(shell);
  const face=new T.Mesh(new T.ShapeGeometry(outline,16),off);face.geometry.scale(.94,.82,1);const mp=face.geometry.attributes.position,mu=face.geometry.attributes.uv;for(let i=0;i<mp.count;i++)mu.setXY(i,.5-mp.getX(i)/.235,.5+mp.getY(i)/.046);face.position.set(0,1.278,-.322);face.name='Polo physical interior rearview mirror';car.chassis.add(face);mirrors.push(face);
  const stalk=new T.Mesh(new T.CylinderGeometry(.010,.012,.073,20),shellMat);stalk.position.set(0,1.326,-.37);stalk.rotation.x=.42;car.chassis.add(stalk);
  car.sideMirrors=target=>{if(refl.map===target)return;refl.map=target;refl.needsUpdate=true;for(const m of mirrors)m.material=target?refl:off;};
}

export function addSteeringBadge(wheel){
  for(const child of wheel.children.slice())if(child.name.startsWith('VW_physical_steering_logo')||child.name.startsWith('VWphysicalsteeringlogo'))child.removeFromParent();
  const chrome=new T.MeshStandardMaterial({color:0xd4d5d6,metalness:.84,roughness:.24,envMapIntensity:.66,emissive:0x707070,emissiveIntensity:.10});
  chrome.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.88);\n#include <opaque_fragment>');};chrome.customProgramCacheKey=()=> 'polo-chrome-wheel-emblem';
  const disk=new T.Mesh(new T.CylinderGeometry(.0234,.024,.003,64).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0x212528,metalness:.27,roughness:.68,envMapIntensity:.2}));disk.name='Polo original inset VW dark medallion';disk.position.z=-.0558;wheel.add(disk);
  // Exact continuous V/W metal ribbon forms, with touching outer circle
  // and physically separate letter centers. Mitered joints are one
  // extruded topology rather than overlapping bars with coplanar edges.
  function raisedStroke(points,half=.00145){
    const p=points.map(([x,y])=>new T.Vector2(x*1.12,y*1.12)),n=[];
    for(let i=1;i<p.length;i++){const d=p[i].clone().sub(p[i-1]).normalize();n.push(new T.Vector2(-d.y,d.x));}
    const side=(i,sign)=>{const q=(i===0?n[0]:i===p.length-1?n.at(-1):n[i-1].clone().add(n[i]).normalize()),d=i===0||i===p.length-1?1:Math.max(.56,Math.abs(q.dot(n[i])));return p[i].clone().addScaledVector(q,sign*half/d);};
    const poly=p.map((_,i)=>side(i,1)).concat(p.map((_,i)=>side(p.length-1-i,-1))),sh=new T.Shape(poly);
    const bar=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:.0012,bevelEnabled:true,bevelThickness:.00025,bevelSize:.00025,bevelSegments:3}),chrome);bar.scale.z=-1;bar.position.z=-.0573;bar.name='Polo continuous raised metallic VW letter';wheel.add(bar);
  }
  const ring=new T.Mesh(new T.TorusGeometry(.0227,.0016,16,96),chrome);ring.position.z=-.0583;ring.name='Polo chrome circular VW relief ring';wheel.add(ring);
  raisedStroke([[-.0108,.0170],[0,.0048],[.0108,.0170]]);
  raisedStroke([[-.0185,.0062],[-.0092,-.0160],[0,-.0008],[.0092,-.0160],[.0185,.0062]]);

}

// VW's late-2008 Chinese Highline changed from four silver spokes to
// a black three-spoke steering wheel. Preserve the player's remembered trim.
export function fitThreeSpokeSteering(wheel,texture,realLeather){
  // Rebuild the entire steering assembly around the validated physical axis,
  // rather than removing one spoke from the earlier four-spoke wheel.
  for(const child of wheel.children.slice())child.removeFromParent();
  wheel.rotation.x=.17;
  wheel.position.y+=.027; // adjustable stock column: gauges visible through the rim
  const leather=new T.MeshPhysicalMaterial({color:0x414244,metalness:0,roughness:.69,
    clearcoat:.16,clearcoatRoughness:.47,envMapIntensity:.34,bumpMap:texture,bumpScale:.00065,
    emissive:0x464646,emissiveIntensity:.17});
  const plastic=new T.MeshStandardMaterial({color:0x2e3133,roughness:.81,envMapIntensity:.12,
    bumpMap:texture,bumpScale:.00024,emissive:0x373430,emissiveIntensity:.15,side:T.DoubleSide});
  // Matching 9N3 375mm wheel envelope from VW Classic Parts; use a continuous,
  // rounded leather rim and shallow dish, not an exposed polygon ring.
  const rim=new T.Mesh(new T.TorusGeometry(.168,.0195,24,120),leather);
  rim.name='Polo 9N3 375mm black leather steering rim';wheel.add(rim);
  const seam=new T.Mesh(new T.TorusGeometry(.1508,.0011,8,100),plastic);seam.position.z=-.008;wheel.add(seam);
  const spoke=new T.Shape();spoke.moveTo(.052,-.042);spoke.quadraticCurveTo(.049,-.012,.054,.028);
  spoke.lineTo(.145,.039);spoke.quadraticCurveTo(.165,.039,.164,.020);spoke.lineTo(.162,-.024);
  spoke.quadraticCurveTo(.157,-.038,.141,-.036);spoke.lineTo(.052,-.042);
  const shapeGeo=new T.ExtrudeGeometry(spoke,{depth:.014,bevelEnabled:true,bevelThickness:.006,bevelSize:.005,bevelSegments:4,curveSegments:16,steps:1});
  for(const sign of [-1,1]){const m=new T.Mesh(shapeGeo,plastic);m.name='Polo black horizontal steering spoke';m.scale.x=sign;m.position.z=-.018;wheel.add(m);}
  const bottom=new T.Shape();bottom.moveTo(-.049,-.054);bottom.quadraticCurveTo(-.040,-.093,-.027,-.151);
  bottom.quadraticCurveTo(-.021,-.167,0,-.168);bottom.quadraticCurveTo(.021,-.167,.027,-.151);
  bottom.quadraticCurveTo(.040,-.093,.049,-.054);bottom.closePath();
  const lower=new T.Mesh(new T.ExtrudeGeometry(bottom,{depth:.014,bevelEnabled:true,bevelThickness:.006,bevelSize:.005,bevelSegments:4,curveSegments:16,steps:1}),plastic);
  lower.name='Polo black single lower steering spoke';lower.position.z=-.019;wheel.add(lower);
  // Same black three-spoke layout the owner confirmed. The 9N3 OEM pad
  // is broad and rounded at the top, narrowing into the central lower spoke.
  const pad=new T.Shape();pad.moveTo(-.083,.022);pad.quadraticCurveTo(-.083,.054,-.051,.066);pad.quadraticCurveTo(0,.083,.051,.066);pad.quadraticCurveTo(.083,.054,.083,.022);pad.quadraticCurveTo(.080,-.022,.049,-.061);pad.quadraticCurveTo(.033,-.085,.018,-.086);pad.lineTo(-.018,-.086);pad.quadraticCurveTo(-.033,-.085,-.049,-.061);pad.quadraticCurveTo(-.080,-.022,-.083,.022);pad.closePath();
  const padGeo=new T.ExtrudeGeometry(pad,{depth:.020,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:6,curveSegments:24,steps:1});smoothNormals(padGeo);
  const airbag=new T.Mesh(padGeo,leather);airbag.name='Polo factory rounded tapered three-spoke padded airbag hub';airbag.scale.z=-1;airbag.position.z=-.019;grainOn(airbag,texture,.0008);wheel.add(airbag);
  // The original extruded top is almost planar. The production airbag cover
  // is a padded sculpted surface: keep its confirmed silhouette and the
  // actual beveled sidewalls, and curve the cap with the precise shape edge.
  const contour=pad.getPoints(48),surface=new T.ShapeGeometry(pad,24),basePosition=surface.attributes.position;
  let cv=Array.from({length:basePosition.count},(_,i)=>new T.Vector2(basePosition.getX(i),basePosition.getY(i))),cf=Array.from(surface.index.array);surface.dispose();
  for(let pass=0;pass<3;pass++){const cache=new Map(),nv=cv.map(v=>v.clone()),nf=[];const midpoint=(a,b)=>{const k=a<b?a+':'+b:b+':'+a;if(!cache.has(k)){cache.set(k,nv.length);nv.push(cv[a].clone().lerp(cv[b],.5));}return cache.get(k);};for(let i=0;i<cf.length;i+=3){const [a,b,c]=cf.slice(i,i+3),ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);nf.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);}cv=nv;cf=nf;}
  function edgeDistance(p){let d=Infinity;for(let i=0;i<contour.length;i++){const a=contour[i],b=contour[(i+1)%contour.length],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;const t=l?T.MathUtils.clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l,0,1):0;d=Math.min(d,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));}return d;}
  const capP=cv.flatMap(v=>[v.x,v.y,-.0477-.0065*T.MathUtils.smoothstep(edgeDistance(v),0,.052)]);
  const cap=new T.BufferGeometry();cap.setAttribute('position',new T.Float32BufferAttribute(capP,3));cap.setAttribute('uv',new T.Float32BufferAttribute(cv.flatMap(v=>[v.x*4.2,v.y*4.2]),2));cap.setIndex(cf.slice().reverse());cap.computeVertexNormals();
  const cover=new T.Mesh(cap,leather);cover.name='Polo molded sculpted convex black airbag cover';wheel.add(cover);

  if(realLeather){
    leather.map=realLeather.black;leather.color.setHex(0xffffff);leather.bumpMap=null;leather.normalMap=realLeather.normal;leather.normalScale.set(.90,.90);leather.roughnessMap=realLeather.rough;
    const ru=rim.geometry.attributes.uv;for(let i=0;i<ru.count;i++)ru.setXY(i,ru.getX(i)*3.45,ru.getY(i)*.41);ru.needsUpdate=true;
    const au=airbag.geometry.attributes.uv;for(let i=0;i<au.count;i++)au.setXY(i,au.getX(i)*.43,au.getY(i)*.43);au.needsUpdate=true;
  }
  leather.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.75);\n#include <opaque_fragment>');};leather.customProgramCacheKey=()=> 'polo-neutral-black-leather-steering';
  const map=canvasTexture(128,30,c=>{c.clearRect(0,0,128,30);c.fillStyle='#575858';c.textAlign='center';c.font='bold 17px Arial';c.fillText('AIRBAG',64,19);});
  const mark=new T.Mesh(new T.PlaneGeometry(.037,.009),new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false}));mark.position.set(0,-.048,-.0547);mark.rotation.y=Math.PI;wheel.add(mark);
}

export function addRadioDisplay(model){
  let screen=null;model.traverse(n=>{if(n.isMesh&&n.material.name==='Original green backlit radio display')screen=n;});
  if(!screen)return;
  const map=canvasTexture(384,72,c=>{
    c.fillStyle='#65825e';c.fillRect(0,0,384,72);c.fillStyle='#23322b';c.font='bold 33px monospace';c.textBaseline='middle';
    c.fillText('FM  98.7',18,36);c.font='16px sans-serif';c.fillText('ST',316,22);c.fillText('2',337,53);
  });
  const m=new T.Mesh(new T.PlaneGeometry(.128,.021),new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false}));
  m.name='Polo illuminated radio LCD';m.position.z=-.0025;m.rotation.y=Math.PI;screen.add(m);
}

export function addRadioButtonLabels(model){
  const nodes=[];model.traverse(n=>{if(n.isMesh&&/Physical radio station preset /.test(sourceLabel(n)))nodes.push(n);});
  for(const n of nodes){const number=sourceLabel(n).trim().split(/\s+/).at(-1);const map=canvasTexture(64,32,c=>{c.clearRect(0,0,64,32);c.fillStyle='#d4d2c8';c.font='bold 18px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(number,32,16);});const m=new T.Mesh(new T.PlaneGeometry(.020,.008),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide}));m.position.z=-.0028;m.rotation.y=Math.PI;n.add(m);}
  const n=sourceNode(model,'Highline factory CD MP3 radio black fascia');if(!n)return;
  const map=canvasTexture(1024,448,c=>{c.clearRect(0,0,1024,448);c.font='bold 19px Arial';c.fillStyle='#c5c5b9';c.textAlign='center';c.fillText('RADIO  CD',180,55);c.fillText('SCAN',830,55);c.font='15px Arial';c.fillText('VOL',90,160);c.fillText('TUNE',934,160);c.fillText('FM/AM    ·    TP    ·    MP3',512,392);});
  const labels=new T.Mesh(new T.PlaneGeometry(.244,.107),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide}));labels.rotation.y=Math.PI;labels.position.z=-.0068;n.add(labels);
}

// China dealer's 2009 1.4 AT replacement instrument (6Q0 920 800 AX):
// 220 km/h, 0–70 (100 rpm) markings, paired lower LCDs, two upper minor gauges.
// Only the two large red analog needles use live vehicle telemetry; no fake
// coolant or tank model is introduced. The trip LCD tracks actual movement.
export function fitInstrumentCluster(root,model,car){
  const remove=[];model.traverse(n=>{const name=sourceLabel(n);if(/^V56 (speedometer|tachometer) (label|tick) /.test(name))remove.push(n);if(/^V56 (speedometer|tachometer) dark bezel/.test(name)&&n.isMesh){const mat=n.material=n.material.clone();mat.color.setHex(0x343638);mat.roughness=.73;mat.envMapIntensity=.12;mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.92);\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo-instrument-bezel-neutral-charcoal';}});for(const n of remove)n.removeFromParent();
  const group=new T.Group();group.name='Polo 1.4 AT original 220 kmh instrument detail';root.add(group);car.interior.push(group);
  const plain=(g,map)=>new T.Mesh(g,new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false}));
  const blue='#87a7e9',paper='#d2d7e0';
  function dialMap(max,step,units){return canvasTexture(1024,1024,c=>{
    c.fillStyle='#17191b';c.beginPath();c.arc(512,512,509,0,2*Math.PI);c.fill();c.translate(512,512);c.strokeStyle='#70767d';c.lineWidth=7;c.beginPath();c.arc(0,0,495,0,2*Math.PI);c.stroke();
    const total=max===220?55:70,angle=i=>Math.PI*.75+i/total*Math.PI*1.5;
    for(let i=0;i<=total;i++){const a=angle(i),major=max===220?i%5===0:i%10===0,r=max===220?i/total*max:i;
      c.strokeStyle=max===70&&r>=60?'#d14e41':major?paper:'#a2aaba';c.lineWidth=major?8:3;c.beginPath();c.moveTo(Math.cos(a)*475,Math.sin(a)*475);c.lineTo(Math.cos(a)*(major?429:452),Math.sin(a)*(major?429:452));c.stroke();}
    c.fillStyle=paper;c.font='bold 53px Arial';c.textAlign='center';c.textBaseline='middle';for(let n=0;n<=max;n+=step){const a=Math.PI*.75+n/max*Math.PI*1.5;c.fillText(n,Math.cos(a)*365,Math.sin(a)*365);}
    c.fillStyle='#9ca4ae';c.font='31px Arial';c.fillText(units,0,145);
  });}
  for(const [x,max,step,unit] of [[.4266,70,10,'1/min x 100'],[.2934,220,20,'km/h']]){const m=plain(new T.CircleGeometry(.044,96),dialMap(max,step,unit));m.position.set(x,.918,.563);m.rotation.y=Math.PI;group.add(m);}
  const clockMap=canvasTexture(256,128,c=>{c.fillStyle='#76816f';c.fillRect(0,0,256,128);c.fillStyle='#27332b';c.font='bold 70px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText('12:00',128,70);});
  const clock=plain(new T.PlaneGeometry(.034,.014),clockMap);clock.position.set(.4266,.892,.562);clock.rotation.y=Math.PI;group.add(clock);
  const tripCanvas=document.createElement('canvas');tripCanvas.width=256;tripCanvas.height=128;const tripMap=new T.CanvasTexture(tripCanvas);tripMap.colorSpace=T.SRGBColorSpace;const trip=plain(new T.PlaneGeometry(.034,.017),tripMap);trip.position.set(.2934,.891,.562);trip.rotation.y=Math.PI;group.add(trip);
  const smallMap=canvasTexture(512,212,c=>{
    c.fillStyle='#191b1c';c.fillRect(0,0,512,212);for(const [x,label,left,right] of [[143,'°C','50','130'],[369,'FUEL','0','1/1']]){const y=161;c.strokeStyle=paper;c.lineWidth=3;for(let i=0;i<=10;i++){const a=Math.PI+i*Math.PI/10;c.beginPath();c.moveTo(x+Math.cos(a)*72,y+Math.sin(a)*72);c.lineTo(x+Math.cos(a)*(i%5===0?55:63),y+Math.sin(a)*(i%5===0?55:63));c.stroke();}c.fillStyle=paper;c.font='22px Arial';c.textAlign='center';c.fillText(left,x-74,y+26);c.fillText(right,x+74,y+26);c.fillText(label,x,y+26);c.strokeStyle='#c94b3c';c.lineWidth=5;c.beginPath();c.moveTo(x,y);c.lineTo(x,y-63);c.stroke();c.fillStyle='#58595b';c.beginPath();c.arc(x,y,12,0,2*Math.PI);c.fill();}
  });const small=plain(new T.PlaneGeometry(.077,.032),smallMap);small.position.set(.360,.969,.568);small.rotation.y=Math.PI;group.add(small);
  // Clear shallow instrument lens behind the steering rim; no expensive
  // scene transmission and no fake illuminated label overlay. Gauges remain
  // actual independently moving dials and needles.
  const coverShape=new T.Shape();coverShape.moveTo(-.119,-.042);coverShape.quadraticCurveTo(-.129,-.028,-.129,.021);coverShape.quadraticCurveTo(-.124,.067,-.076,.073);coverShape.lineTo(.076,.073);coverShape.quadraticCurveTo(.124,.067,.129,.021);coverShape.quadraticCurveTo(.129,-.028,.119,-.042);coverShape.closePath();
  const cg=new T.ShapeGeometry(coverShape,20),cp=cg.attributes.position;for(let i=0;i<cp.count;i++){const x=cp.getX(i),y=cp.getY(i);cp.setZ(i,.003*Math.pow(x/.129,2)+.0015*Math.pow(y/.073,2));}cg.computeVertexNormals();
  const clear=new T.Mesh(cg,new T.MeshPhysicalMaterial({color:0xafb5b8,transparent:true,opacity:.045,depthWrite:false,side:T.DoubleSide,roughness:.13,metalness:0,clearcoat:.89,clearcoatRoughness:.17,envMapIntensity:.30,transmission:0}));clear.name='Polo actual subtly reflective curved instrument lens';clear.position.set(.360,.914,.552);group.add(clear);
  let cache='';return function paint(gear,km){const display=(Number(gear)<0?'R':Number(gear)===0?'N':'D'+gear)+'|'+km.toFixed(1);if(cache===display)return;cache=display;const c=tripCanvas.getContext('2d');c.fillStyle='#76816f';c.fillRect(0,0,256,128);c.fillStyle='#27332b';c.font='bold 46px monospace';c.fillText(display.split('|')[0],12,50);c.font='bold 42px monospace';c.textAlign='right';c.fillText(display.split('|')[1]+' km',246,108);c.textAlign='left';tripMap.needsUpdate=true;};
}

// The photographed late-China 9N3 has an OPEN rubber-lined storage tray.
// Keep the silver donor rim and insert a contoured black liner inside the
// actual opening (measured mesh cross-section width .20m, z=.59-.71m).
export function fitConsoleTopTray(root){
  const floor=new T.MeshStandardMaterial({color:0x181919,roughness:.94,envMapIntensity:.03,emissive:0x202120,emissiveIntensity:.04,side:T.DoubleSide});
  const mat=canvasTexture(512,256,c=>{c.fillStyle='#484847';c.fillRect(0,0,512,256);for(let i=0;i<512;i+=6){c.fillStyle='#555654';c.fillRect(i,0,1,256);c.fillStyle='#393a39';c.fillRect(i+1,0,1,256);}});floor.map=mat;
  const p=[],uv=[],ix=[],nx=24,nz=24;
  const surface=(x,z)=>.934+.19*(z-.60)+.023*(x+.01);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const u=i/nx,v=j/nz,z=.592+.124*v,x=.010+(u*2-1)*.098;p.push(x,surface(x,z)+.002,z);uv.push(u,v);}
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;ix.push(a,b,a+1,a+1,b,b+1);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(ix);geometry.computeVertexNormals();const insert=new T.Mesh(geometry,floor);insert.name='Polo factory open storage tray textured floor';insert.receiveShadow=true;root.add(insert);
  // Upturned molded walls with rounded rim inside the real opening.
  const wallmat=new T.MeshStandardMaterial({color:0x292b2b,roughness:.83,envMapIntensity:.1,side:T.DoubleSide});const q=[],indices=[];const perimeter=[[-.088,.592],[.108,.592],[.108,.716],[-.088,.716]];for(let i=0;i<4;i++){const [x,z]=perimeter[i];const [xx,zz]=perimeter[(i+1)%4],a=q.length/3;q.push(x,surface(x,z)+.002,z,xx,surface(xx,zz)+.002,zz,x,surface(x,z)+.012,z,xx,surface(xx,zz)+.012,zz);indices.push(a,a+1,a+2,a+1,a+3,a+2);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(q,3));g.setIndex(indices);g.computeVertexNormals();const walls=new T.Mesh(g,wallmat);walls.name='Polo open tray inner walls';root.add(walls);
}

// 1.4 automatic Windshield-era OEM center stack: the single-DIN CD/MP3
// radio is shorter than the donor face, with a deep storage bay underneath,
// two vertical accessory insert strips and three chrome-rim climate knobs.
// Rebuild the coarse source centre console face as one gently rounded
// injection-moulded satin fascia. Preserve the actual independently placed
// vents, buttons, DIN radio, storage opening and rotary axes. The top storage
// section remains from the exact source shell.
function smoothOEMBezel(model,texture){
  const targets=[];model.traverse(n=>{if(n.isMesh&&n.name.startsWith('rollcage_01b')&&n.material?.name==='Highline original silver steering and center console')targets.push(n);});
  for(const n of targets){
    const original=n.geometry,attr=original.attributes.position,index=original.index;if(!index)continue;
    // Replace the entire coarse center fascia including its upper tray
    // transition with two coordinated smooth surfaces and the exact opening.
    // No old jagged face is left underneath to create a dark corner seam.
    const owner=n.parent;n.removeFromParent();
    const center=.007;function roundPath(path,x0,x1,y0,y1,r){path.moveTo(x0+r,y0);path.lineTo(x1-r,y0);path.quadraticCurveTo(x1,y0,x1,y0+r);path.lineTo(x1,y1-r);path.quadraticCurveTo(x1,y1,x1-r,y1);path.lineTo(x0+r,y1);path.quadraticCurveTo(x0,y1,x0,y1-r);path.lineTo(x0,y0+r);path.quadraticCurveTo(x0,y0,x0+r,y0);return path;}
    const shape=new T.Shape();shape.moveTo(center-.095,.560);shape.quadraticCurveTo(center-.120,.560,center-.133,.582);shape.quadraticCurveTo(center-.155,.622,center-.155,.668);shape.lineTo(center-.155,.879);shape.quadraticCurveTo(center-.151,.916,center-.128,.938);shape.quadraticCurveTo(center-.074,.946,center,.944);shape.quadraticCurveTo(center+.074,.946,center+.128,.938);shape.quadraticCurveTo(center+.151,.916,center+.155,.879);shape.lineTo(center+.155,.668);shape.quadraticCurveTo(center+.155,.622,center+.133,.582);shape.quadraticCurveTo(center+.120,.560,center+.095,.560);shape.lineTo(center-.095,.560);
    function hole(x0,x1,y0,y1,r=.002){shape.holes.push(roundPath(new T.Path(),x0,x1,y0,y1,r));}
    hole(-.113,.001,.857,.912,.004);hole(.013,.128,.857,.912,.004);
    hole(-.106,-.014,.813,.852,.002);hole(-.009,.025,.813,.852,.002);hole(.030,.124,.813,.852,.002);
    hole(-.104,.118,.673,.809,.005);
    for(const [x,y,r] of [[-.0506,.6374,.028],[.0054,.6457,.024],[.0618,.6374,.028]]){const h=new T.Path();h.absarc(x,y,r,0,2*Math.PI,true);shape.holes.push(h);}
    const g0=new T.ShapeGeometry(shape,14),p0=g0.attributes.position;
    let vertices=Array.from({length:p0.count},(_,i)=>new T.Vector2(p0.getX(i),p0.getY(i))),faces=Array.from({length:g0.index.count},(_,i)=>g0.index.getX(i));g0.dispose();
    for(let pass=0;pass<2;pass++){const edges=new Map(),next=vertices.map(v=>v.clone()),sub=[];const mid=(a,b)=>{const k=a<b?a+':'+b:b+':'+a;if(!edges.has(k)){edges.set(k,next.length);next.push(vertices[a].clone().lerp(vertices[b],.5));}return edges.get(k);};for(let i=0;i<faces.length;i+=3){const [a,b,c]=faces.slice(i,i+3),ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);sub.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);}vertices=next;faces=sub;}
    const profile=[ [.560,.495],[.582,.464],[.610,.455],[.650,.462],[.690,.466],[.740,.481],[.810,.496],[.850,.514],[.900,.537],[.940,.565],[.946,.575] ];
    const depth=y=>{let i=1;while(i<profile.length-1&&y>profile[i][0])i++;const [ya,za]=profile[i-1],[yb,zb]=profile[i],t=T.MathUtils.clamp((y-ya)/(yb-ya),0,1);return T.MathUtils.lerp(za,zb,t);};
    const pos=vertices.flatMap(v=>[v.x,v.y,depth(v.y)+.010*Math.pow(Math.abs(v.x-center)/.155,2)]);
    const face=new T.BufferGeometry();face.setAttribute('position',new T.Float32BufferAttribute(pos,3));face.setAttribute('uv',new T.Float32BufferAttribute(vertices.flatMap(v=>[v.x*12,v.y*12]),2));face.setAttribute('color',new T.Float32BufferAttribute(vertices.flatMap(v=>{const t=1-.27*T.MathUtils.smoothstep(v.y,.903,.946);return[t,t,t];}),3));face.setIndex(faces);face.computeVertexNormals();face.computeBoundingSphere();
    const satin=new T.MeshPhysicalMaterial({color:0x898e91,metalness:.24,roughness:.59,clearcoat:.05,clearcoatRoughness:.68,envMapIntensity:.20,emissive:0x65686b,emissiveIntensity:.12,bumpMap:texture,bumpScale:.00013,side:T.DoubleSide,vertexColors:true});
    satin.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.78)+diffuseColor.rgb*.13;\n#include <opaque_fragment>');};satin.customProgramCacheKey=()=> 'polo-new-moulded-satin-fascia';
    const fascia=new T.Mesh(face,satin);fascia.name='Polo continuous OEM rounded silver-grey center control fascia';fascia.receiveShadow=true;owner.add(fascia);
    // Rounded upper surround follows the original measured dashboard
    // depth profile and the open rubber-lined tray, tangent to the front.
    const top=new T.Shape();top.moveTo(center-.128,.588);top.quadraticCurveTo(center-.154,.599,center-.155,.625);top.lineTo(center-.155,.752);top.quadraticCurveTo(center-.153,.814,center-.126,.839);top.lineTo(center+.126,.839);top.quadraticCurveTo(center+.153,.814,center+.155,.752);top.lineTo(center+.155,.615);top.quadraticCurveTo(center+.154,.599,center+.128,.588);top.lineTo(center-.128,.588);
    top.holes.push(roundPath(new T.Path(),-.090,.110,.603,.718,.006));
    const t0=new T.ShapeGeometry(top,14),tp=t0.attributes.position;let tv=Array.from({length:tp.count},(_,i)=>new T.Vector2(tp.getX(i),tp.getY(i))),ti=Array.from({length:t0.index.count},(_,i)=>t0.index.getX(i));t0.dispose();
    for(let pass=0;pass<2;pass++){const edges=new Map(),next=tv.map(v=>v.clone()),sub=[];const mid=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;if(!edges.has(key)){edges.set(key,next.length);next.push(tv[a].clone().lerp(tv[b],.5));}return edges.get(key);};for(let k=0;k<ti.length;k+=3){const [a,b,c]=ti.slice(k,k+3),ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);sub.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);}tv=next;ti=sub;}
    const upperProfile=[[.567,.943],[.590,.950],[.620,.958],[.675,.968],[.730,.974],[.780,.963],[.839,.927]];
    const topHeight=z=>{let k=1;while(k<upperProfile.length-1&&z>upperProfile[k][0])k++;const [a,b]=upperProfile[k-1],[c,d]=upperProfile[k];return T.MathUtils.lerp(b,d,T.MathUtils.clamp((z-a)/(c-a),0,1));};
    const tp3=tv.flatMap(v=>[v.x,topHeight(v.y)-.006*Math.pow(Math.abs(v.x-center)/.155,2),v.y]);
    const upper=new T.BufferGeometry();upper.setAttribute('position',new T.Float32BufferAttribute(tp3,3));upper.setAttribute('uv',new T.Float32BufferAttribute(tv.flatMap(v=>[v.x*12,v.y*12]),2));upper.setAttribute('color',new T.Float32BufferAttribute(tv.flatMap(v=>{const t=.60+.13*(1-T.MathUtils.smoothstep(v.y,.567,.605));return[t,t,t];}),3));upper.setIndex(ti);upper.computeVertexNormals();upper.computeBoundingSphere();
    const traySatin=satin.clone();traySatin.color.setHex(0x666c70);traySatin.metalness=.17;traySatin.roughness=.72;traySatin.envMapIntensity=.16;traySatin.emissiveIntensity=.06;
    traySatin.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.84);\n#include <opaque_fragment>');};traySatin.customProgramCacheKey=()=> 'polo-neutral-molded-upper-fascia';
    const tray=new T.Mesh(upper,traySatin);tray.name='Polo smoothly curved real upper storage tray fascia';tray.receiveShadow=true;owner.add(tray);
    // Join the top and front molded panels with a continuous rounded shoulder.
    // This actual small bevel replaces the visually detached bright tray lip.
    const transitionPos=[],transitionUV=[],transitionColor=[],transitionIdx=[],NX=64,NY=6;
    for(let j=0;j<=NY;j++)for(let i=0;i<=NX;i++){
      const t=j/NY,x=center-.129+.258*i/NX,u=Math.abs(x-center)/.129;
      const y0=.944-.006*u*u,z0=depth(y0)+.010*Math.pow(Math.abs(x-center)/.155,2)-.0001;
      const y1=topHeight(.588)-.006*Math.pow(Math.abs(x-center)/.155,2)+.0001,z1=.588;
      const y=T.MathUtils.lerp(y0,y1,t)+.0018*Math.sin(Math.PI*t),z=T.MathUtils.lerp(z0,z1,t)-.0010*Math.sin(Math.PI*t),c=.75-.15*t;
      transitionPos.push(x,y,z);transitionUV.push(x*12,y*12);transitionColor.push(c,c,c);if(i&&j){const a=j*(NX+1)+i,b=a-(NX+1);transitionIdx.push(b-1,b,a,b-1,a,a-1);}
    }
    const shoulder=new T.BufferGeometry();shoulder.setAttribute('position',new T.Float32BufferAttribute(transitionPos,3));shoulder.setAttribute('uv',new T.Float32BufferAttribute(transitionUV,2));shoulder.setAttribute('color',new T.Float32BufferAttribute(transitionColor,3));shoulder.setIndex(transitionIdx);shoulder.computeVertexNormals();const bevel=new T.Mesh(shoulder,satin);bevel.receiveShadow=true;bevel.name='Polo continuous rounded center fascia to tray molded shoulder';owner.add(bevel);
  }
}

export function fitWindscreenSeal(root){
  // Measured top-edge source coordinates of the actual 9N3 windshield
  // (x ±.52, y 1.325–1.356, z .376–.389). The narrow EPDM bead is
  // correctly placed between deck glazing and headliner, not a wide mask.
  const rubber=new T.MeshStandardMaterial({color:0x242627,roughness:.92,envMapIntensity:.05,side:T.DoubleSide});
  const p=[],indices=[],N=60;
  for(let i=0;i<=N;i++){const x=-.525+1.05*i/N,u=Math.abs(x)/.525,y=1.356-.032*Math.pow(u,1.8),z=.385+.006*Math.sin(Math.PI*u)-.008*u*u;
    for(const t of [-.013,.006])p.push(x,y+t,z-1.30*t-.003);
    if(i){const a=(i-1)*2,b=i*2;indices.push(a,a+1,b,a+1,b+1,b);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();const seal=new T.Mesh(g,rubber);seal.name='Polo continuous actual top windshield EPDM weatherstrip';root.add(seal);
}
export function fitOEMWipers(root){
  const rubber=new T.MeshStandardMaterial({color:0x1c1e1f,roughness:.91,envMapIntensity:.09});
  const armMat=new T.MeshStandardMaterial({color:0x25282a,roughness:.64,metalness:.16,envMapIntensity:.18});
  const group=new T.Group();group.name='Polo actual paired parked windshield wiper assemblies';root.add(group);
  const glassPlane=x=>new T.Vector3(x,1.018-.021*Math.pow(Math.abs(x)/.63,1.5),1.013-.110*Math.pow(Math.abs(x)/.63,2));
  for(const [start,end,pivot] of [[-.52,-.05,-.49],[-.035,.53,.10]]){
    const points=[];for(let k=0;k<=12;k++){const p=glassPlane(start+(end-start)*k/12);p.y+=.004*Math.sin(Math.PI*k/12);points.push(p);}
    const curve=new T.CatmullRomCurve3(points),blade=new T.Mesh(new T.TubeGeometry(curve,24,.0048,8),rubber);blade.name='Polo parked flexible wiper blade';group.add(blade);
    const mid=glassPlane((start+end)*.5),base=glassPlane(pivot);base.z+=.026;base.y-=.014;mid.y+=.009;
    const arm=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([base,base.clone().lerp(mid,.4).add(new T.Vector3(0,.014,.008)),mid]),16,.004,8),armMat);arm.name='Polo articulated parked windshield wiper arm';group.add(arm);
    const cap=new T.Mesh(new T.CylinderGeometry(.011,.013,.012,16),armMat);cap.position.copy(base);group.add(cap);
  }
}
// The seven source rocker faces are planar but their imported normals make
// them look like triangular raised pyramids. Replace only the seven exact
// physically connected OEM components measured from the donor, maintaining
// their axes, widths and face pitch. Do not remove any vent blades or trim.
function replaceOEMRockerBank(root,model){
  const targets=[],expected=[-.08813,-.05986,-.03165,.00805,.04985,.07805,.10635],found=[];
  model.traverse(n=>{
    if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material?.name!=='OEM charcoal textured plastic'||!n.geometry.index)return;
    const {find,bounds}=connectedMeshBounds(n.geometry),drop=new Set(),symbol=new Set();
    for(const [id,b] of bounds){
      const [x,y,z]=b.min,[xx,yy,zz]=b.max,mid=(x+xx)*.5;
      if(b.count===33&&x>-.106&&xx<.123&&y>.816&&y<.819&&yy>.849&&yy<.851&&z>.500&&z<.503&&zz>.516&&zz<.519&&expected.some(v=>Math.abs(v-mid)<.0015)){drop.add(id);found.push(mid);}
      if(b.count===221&&x>.001&&xx<.015&&y>.827&&yy<.841&&z>.503&&zz<.511)symbol.add(id);
    }
    if(drop.size)targets.push({mesh:n,find,drop,symbol});
  });
  if(found.length!==7||!expected.every(x=>found.some(y=>Math.abs(x-y)<.0015)))return {replaced:false,count:0};
  for(const {mesh,find,drop,symbol} of targets){
    const old=mesh.geometry,ix=old.index,keep=[];
    for(let i=0;i<ix.count;i+=3){const id=find(ix.getX(i));if(!drop.has(id)&&!symbol.has(id))keep.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));}
    const g=old.clone();g.setIndex(keep);mesh.geometry=g;
  }
  const hazard=[];model.traverse(n=>{if(/^Original red hazard triangle/.test(sourceLabel(n)))hazard.push(n);});for(const n of hazard)n.removeFromParent();
  const matte=new T.MeshStandardMaterial({color:0x292c2d,roughness:.76,metalness:0,envMapIntensity:.10,emissive:0x1e2021,emissiveIntensity:.08,side:T.DoubleSide});
  matte.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.85);\n#include <opaque_fragment>');};matte.customProgramCacheKey=()=> 'polo-original-switch-neutral';
  const shape=new T.Shape(),w=.0262,h=.0322,r=.0022,u=w/2,v=h/2;
  shape.moveTo(-u+r,-v);shape.lineTo(u-r,-v);shape.quadraticCurveTo(u,-v,u,-v+r);shape.lineTo(u,v-r);shape.quadraticCurveTo(u,v,u-r,v);shape.lineTo(-u+r,v);shape.quadraticCurveTo(-u,v,-u,v-r);shape.lineTo(-u,-v+r);shape.quadraticCurveTo(-u,-v,-u+r,-v);shape.closePath();
  for(const x of expected){
    const g=new T.ExtrudeGeometry(shape,{depth:.0046,bevelEnabled:true,bevelSize:.00045,bevelThickness:.0007,bevelSegments:4,curveSegments:12,steps:1}),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const sy=p.getY(i),sz=p.getZ(i);p.setXYZ(i,x+p.getX(i),.83365+sy,.51226+.335*sy-sz);}
    g.computeVertexNormals();smoothNormals(g);const m=new T.Mesh(g,matte);m.name='Polo smoothly molded original center rocker';m.receiveShadow=true;root.add(m);
  }
  return {replaced:true,count:7,removedHazardParts:hazard.length};
}

function fitCenterSwitchDetails(root,model){
  const rockers=replaceOEMRockerBank(root,model);root.userData.poloPhysicalSwitches=rockers;

  const plastic=new T.MeshStandardMaterial({color:0x23272a,roughness:.74,envMapIntensity:.10,side:T.DoubleSide});
  const satin=new T.MeshStandardMaterial({color:0x71777b,metalness:.12,roughness:.61,envMapIntensity:.15,side:T.DoubleSide});
  // Actual center vents carry a gray slider tab, plus outside vertical
  // airflow roller controls. Restore these as physical shaped pieces.
  for(const x of [-.071,.074]){
    const tab=new T.Mesh(new T.BoxGeometry(.020,.005,.006),satin);tab.name='Polo physical vent louver thumb slider';tab.position.set(x,.887,.526);tab.rotation.x=.42;root.add(tab);
  }
  for(const x of [-.131,.146]){
    const wheel=new T.Mesh(new T.CylinderGeometry(.013,.013,.007,24).rotateZ(Math.PI/2),plastic);wheel.position.set(x,.886,.533);wheel.name='Polo actual captive vertical vent airflow roller';root.add(wheel);
    for(let i=-2;i<=2;i++){const mark=new T.Mesh(new T.BoxGeometry(.006,.0012,.002),satin);mark.position.set(x,.886+i*.004,.519+Math.abs(i)*.001);root.add(mark);}
  }
  // Three switch positions each side of the hazard. Small pictograms are
  // conservative visual reconstructions from the reference (two rightmost
  // positions are genuinely blank); no synthetic vehicle controls in UI.
  const symbols=[null,null,'window',rockers.replaced?'hazard':null,'lock',null,null];
  const xs=[-.0885,-.060,-.0315,.008,.0495,.0785,.1065];
  for(let i=0;i<xs.length;i++){
    if(!symbols[i])continue;
    const map=canvasTexture(96,64,c=>{c.clearRect(0,0,96,64);c.strokeStyle=symbols[i]==='hazard'?'#ef4939':'#b1b4b7';c.lineWidth=symbols[i]==='hazard'?6:5;c.lineJoin='round';c.lineCap='round';
      c.beginPath();switch(symbols[i]){
        case 'hazard':c.moveTo(48,7);c.lineTo(78,53);c.lineTo(18,53);c.closePath();break;
        case 'window':c.rect(27,20,42,23);for(let x=37;x<=59;x+=11){c.moveTo(x,39);c.lineTo(x,23);}break;
        case 'lock':c.rect(34,28,28,18);c.moveTo(40,28);c.lineTo(40,22);c.quadraticCurveTo(48,8,56,22);c.lineTo(56,28);break;
        case 'minus':c.moveTo(33,32);c.lineTo(63,32);break;
        case 'lever':c.moveTo(27,37);c.lineTo(60,23);c.moveTo(48,22);c.lineTo(64,22);c.lineTo(62,35);break;
      }c.stroke();});
    const labelGeo=new T.PlaneGeometry(symbols[i]==='hazard' ? .024 : .015,symbols[i]==='hazard' ? .019 : .010);
    const label=new T.Mesh(labelGeo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));label.name='Polo subtle factory control legend';
    if(rockers.replaced){labelGeo.rotateY(Math.PI);const p=labelGeo.attributes.position;for(let j=0;j<p.count;j++){const y=p.getY(j);p.setXYZ(j,xs[i]+p.getX(j),.83365+y,.50696+.335*y-.00085);}labelGeo.computeVertexNormals();}
    else{label.position.set(xs[i],.83365,.4995);label.rotation.set(-.42,Math.PI,0);}
    root.add(label);
  }
  // The three separate black raised rotary grips and engraved marks are
  // physically attached to the source control axes, not a flat decal panel.
  for(const [x,y,r,angle,kind] of [[-.0506,.6374,.0305,0,'flow'],[.0054,.6457,.0255,-.52,'fan'],[.0618,.6374,.0305,.64,'temperature']]){
    const ring=canvasTexture(256,256,c=>{c.clearRect(0,0,256,256);c.translate(128,128);c.strokeStyle='#9b9fa3';c.lineWidth=2.5;for(let k=0;k<9;k++){const a=Math.PI*.78+k/8*Math.PI*1.44;c.beginPath();c.moveTo(Math.cos(a)*108,Math.sin(a)*108);c.lineTo(Math.cos(a)*96,Math.sin(a)*96);c.stroke();}c.fillStyle='#b2b5b7';c.font='19px Arial';c.textAlign='center';if(kind==='fan')for(let k=0;k<5;k++){const a=Math.PI*.78+k/4*Math.PI*1.44;c.fillText(String(k),Math.cos(a)*82,Math.sin(a)*82+6);}if(kind==='temperature'){c.strokeStyle='#4c6c9c';c.lineWidth=5;c.beginPath();c.arc(0,0,110,Math.PI*.76,Math.PI*1.2);c.stroke();c.strokeStyle='#a55249';c.beginPath();c.arc(0,0,110,Math.PI*1.8,Math.PI*2.24);c.stroke();}});
    const dial=new T.Mesh(new T.RingGeometry(r*.70,r*.98,64),new T.MeshBasicMaterial({map:ring,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));dial.name='Polo photographed climate knob perimeter legends';dial.position.set(x,y,.443);dial.rotation.x=.20;dial.rotation.y=Math.PI;root.add(dial);
    const grip=new T.Mesh(new T.CapsuleGeometry(.0048,.027,6,16).rotateZ(Math.PI/2),plastic);grip.position.set(x,y,.439);grip.rotation.z=angle;grip.rotation.x=.20;grip.name='Polo actual raised rotary HVAC knob grip';root.add(grip);
  }
}

export function fitOEMCenterStack(root,model,texture){
  smoothOEMBezel(model,texture);fitCenterSwitchDetails(root,model);
  const radio=[];model.traverse(n=>{if(/^(Highline factory CD MP3 radio|Original green LCD backlight|Original radio tuner|Physical radio station preset|Radio CD slot|Radio knob silver)/.test(sourceLabel(n)))radio.push(n);});
  const frame=new T.Group();frame.name='Polo original single DIN radio assembly';frame.position.set(.007,.809,0);root.add(frame);root.updateWorldMatrix(true,true);for(const n of radio)frame.attach(n);frame.scale.set(.83,.73,1);
  const black=new T.MeshStandardMaterial({color:0x151716,roughness:.92,envMapIntensity:.04,side:T.DoubleSide});const cavity=new T.Group();cavity.name='Polo deep black lower DIN storage bay';root.add(cavity);
  // Factory DIN tuner uses black ridged rotary bodies with narrow metallic
  // trim rather than two bright silver buttons. Their source axis is kept
  // on the actual scaled DIN assembly and their physical controls unchanged.
  for(const n of radio)if(/^(Original radio tuner volume knob|Radio knob silver center)/.test(sourceLabel(n)))n.removeFromParent();
  const knobMat=new T.MeshStandardMaterial({color:0x323435,roughness:.73,envMapIntensity:.18}),knobChrome=new T.MeshStandardMaterial({color:0xbec0c0,metalness:.76,roughness:.28,envMapIntensity:.48});knobChrome.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.88);\n#include <opaque_fragment>');};knobChrome.customProgramCacheKey=()=> 'polo-neutral-radio-nickel';
  for(const sign of [-1,1]){
    const x=sign*.103,y=-.052,z=.4666;
    const shape=new T.CylinderGeometry(.014,.015,.014,72,4).rotateX(Math.PI/2),p=shape.attributes.position;
    for(let i=0;i<p.count;i++){const angle=Math.atan2(p.getY(i),p.getX(i)),r=Math.hypot(p.getX(i),p.getY(i));if(r>.011){const f=1+.035*Math.cos(angle*28);p.setX(i,p.getX(i)*f);p.setY(i,p.getY(i)*f);}}shape.computeVertexNormals();
    const knob=new T.Mesh(shape,knobMat);knob.name='Polo factory radio black knurled tuner knob';knob.position.set(x,y,z-.003);frame.add(knob);
    const frontRing=new T.Mesh(new T.TorusGeometry(.0120,.0010,8,56),knobChrome);frontRing.position.set(x,y,z-.0105);frontRing.name='Polo narrow nickel radio knob trim';frame.add(frontRing);
    const face=new T.Mesh(new T.CircleGeometry(.0115,48),knobMat);face.rotation.y=Math.PI;face.position.set(x,y,z-.0115);frame.add(face);
  }
  const plane=(w,h,x,y,z,rx=0,ry=0)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),black);m.position.set(x,y,z);m.rotation.set(rx,ry,0);cavity.add(m);};
  plane(.205,.053,.007,.699,.486);for(const sign of [-1,1]){plane(.033,.053,.007+sign*.103,.699,.469,0,Math.PI/2);plane(.205,.033,.007,.699+sign*.026,.469,Math.PI/2);}
  const bezel=new T.Shape();bezel.moveTo(-.107,-.029);bezel.lineTo(.107,-.029);bezel.lineTo(.107,.029);bezel.lineTo(-.107,.029);bezel.closePath();const gap=new T.Path();gap.moveTo(-.101,-.024);gap.lineTo(-.101,.024);gap.lineTo(.101,.024);gap.lineTo(.101,-.024);gap.closePath();bezel.holes.push(gap);const trim=new T.Mesh(new T.ExtrudeGeometry(bezel,{depth:.004,bevelEnabled:true,bevelSize:.0015,bevelThickness:.0015,bevelSegments:2}),black);trim.position.set(.007,.699,.452);cavity.add(trim);
  const satin=new T.MeshStandardMaterial({color:0x85898a,metalness:.36,roughness:.40,envMapIntensity:.25});const neutral=m=>{m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.85);\n#include <opaque_fragment>');};m.customProgramCacheKey=()=> 'polo-oem-center-metal-neutral';};neutral(satin);
  // Two narrow actual Highline accessory-insert strips with radiused
  // molding, left longitudinal storage ribs and right blanking cover.
  const insertDepth=y=>{const rows=[[.560,.495],[.582,.464],[.610,.455],[.650,.462],[.690,.466],[.740,.481],[.810,.496],[.850,.514],[.900,.537]];let i=1;while(i<rows.length-1&&y>rows[i][0])i++;const [ya,za]=rows[i-1],[yb,zb]=rows[i];return T.MathUtils.lerp(za,zb,T.MathUtils.clamp((y-ya)/(yb-ya),0,1))+.010*Math.pow(.124/.155,2);};
  const insertShape=(w,h,r)=>{const s=new T.Shape(),a=w/2,b=h/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);return s;};
  const moldIntoFascia=(g,x,y,offset)=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const v=y+p.getY(i);p.setXYZ(i,x+p.getX(i),v,insertDepth(v)-p.getZ(i)-offset);}g.computeVertexNormals();return g;};
  const insertRimMat=new T.MeshStandardMaterial({color:0x898e91,metalness:.16,roughness:.65,envMapIntensity:.18,side:T.DoubleSide});neutral(insertRimMat);
  const insertInnerMat=new T.MeshStandardMaterial({color:0x82878b,metalness:.08,roughness:.73,envMapIntensity:.14,side:T.DoubleSide});neutral(insertInnerMat);
  for(const sign of [-1,1]){
    const x=.007+sign*.124,y=.738;
    const rim=new T.Mesh(moldIntoFascia(new T.ExtrudeGeometry(insertShape(.026,.145,.004),{depth:.0017,bevelEnabled:true,bevelSize:.0011,bevelThickness:.0007,bevelSegments:3}),x,y,.001),insertRimMat);
    rim.name='Polo physical rounded flush OEM accessory bay insert';root.add(rim);
    const inner=new T.Mesh(moldIntoFascia(new T.ShapeGeometry(insertShape(.020,.137,.003),12),x,y,.0034),insertInnerMat);root.add(inner);
    if(sign===1){for(const side of [-1,0,1]){const slot=new T.Mesh(moldIntoFascia(new T.BoxGeometry(.0016,.118,.0012,1,16,1),x+side*.0047,y,.0041),black);slot.name='Polo narrow molded accessory tray groove';root.add(slot);}}
    else{for(let i=0;i<2;i++){const line=new T.Mesh(moldIntoFascia(new T.BoxGeometry(.010,.0012,.0012),x,.709+i*.004,.0042),black);line.name='Polo factory accessory insert subtle seam';root.add(line);}}
  }
  root.userData.poloOEMControls={radioKnobs:frame.children.filter(n=>n.name==='Polo factory radio black knurled tuner knob').length,flushAccessoryBays:root.children.filter(n=>n.name==='Polo physical rounded flush OEM accessory bay insert').length};
  const chrome=new T.MeshStandardMaterial({color:0xb1b5b6,metalness:.79,roughness:.28,envMapIntensity:.45});neutral(chrome);for(const [x,y,r] of [[-.0506,.6374,.0305],[.0054,.6457,.0215],[.0618,.6374,.0305]]){const m=new T.Mesh(new T.TorusGeometry(r,.00165,10,60),chrome);m.position.set(x,y,.451);m.rotation.x=.20;m.name='Polo original climate control satin chrome ring';root.add(m);}
}

// Actual six-speed automatic Highline uses two pedals. The donor retained
// a manual clutch at the driver's left; remove the isolated connected pieces
// using their measured 9N3 envelope, and widen the brake's physical face.
export function fitAutomaticPedals(model){
  let removed=0,brakeFaces=0;model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic')return;const g=n.geometry,ix=g.index;if(!ix)return;const {find,bounds,used}=connectedMeshBounds(g),drop=new Set(),brake=new Set();
    for(const [id,b] of bounds){const [x,y,z]=b.min,[xx,yy,zz]=b.max;const clutch=x>.335&&xx<.405&&y>.27&&yy<.600&&z>.76&&zz<.996;const broadBrake=x>.240&&xx<.31&&y>.275&&yy<.395&&z>.76&&zz<.84&&xx-x>.045;if(clutch){drop.add(id);removed++;}if(broadBrake)brake.add(id);}
    if(!drop.size&&!brake.size)return;const copy=g.clone(),p=copy.attributes.position,normal=copy.attributes.normal,keep=[],tmp=new T.Vector3();for(const i of used)if(brake.has(find(i))){p.setX(i,.275+(p.getX(i)-.275)*1.65);if(normal){tmp.set(normal.getX(i)/1.65,normal.getY(i),normal.getZ(i)).normalize();normal.setXYZ(i,tmp.x,tmp.y,tmp.z);}brakeFaces++;}for(let i=0;i<ix.count;i+=3){const a=ix.getX(i);if(!drop.has(find(a)))keep.push(a,ix.getX(i+1),ix.getX(i+2));}copy.setIndex(keep);p.needsUpdate=true;if(normal)normal.needsUpdate=true;n.geometry=copy;
  });return {removedClutchComponents:removed,widenedBrakeVertices:brakeFaces};
}

// Actual cockpit ray located the unrelated donor's static manual parking
// lever at source [-.0007,.3547,.0145]. It is a separate 48-vertex piece;
// remove that one connected object, not the working automatic lever.
export function removeLegacyParkingBrakeDuplicate(model){
  let removed=0;model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic'||!n.geometry.index)return;const g=n.geometry,ix=g.index,{find,bounds}=connectedMeshBounds(g),drop=new Set();for(const [id,b] of bounds){if(b.min[0]>-.013&&b.min[0]<-.010&&b.max[0]>.012&&b.max[0]<.015&&b.min[1]>.319&&b.min[1]<.323&&b.max[1]>.353&&b.max[1]<.357&&b.min[2]>-.057&&b.min[2]<-.052&&b.max[2]>.065&&b.max[2]<.070){drop.add(id);removed++;}}if(!drop.size)return;const keep=[];for(let i=0;i<ix.count;i+=3){const a=ix.getX(i);if(!drop.has(find(a)))keep.push(a,ix.getX(i+1),ix.getX(i+2));}n.geometry=g.clone();n.geometry.setIndex(keep);});return removed;
}

// Real 9N3 ivory automatic: the molded center tunnel continues behind the
// selector and carries the parking brake in a rounded recessed slot. The
// original donor had a bare carpet-mounted lever, visually misleading.
export function fitParkingBrakeConsole(root,texture){
  const shellMat=new T.MeshPhysicalMaterial({color:0xbeb19b,roughness:.77,clearcoat:.07,envMapIntensity:.13,emissive:0x8f8068,emissiveIntensity:.14,bumpMap:texture,bumpScale:.00045,side:T.DoubleSide});
  const dark=new T.MeshStandardMaterial({color:0x252725,roughness:.90,envMapIntensity:.06,side:T.DoubleSide});
  const p=[],uv=[],ix=[],N=80;const power=(x,a)=>Math.sign(x)*Math.pow(Math.abs(x),a),top=z=>.305+.044*T.MathUtils.smoothstep(z,-.075,.072);
  // Five continuous quad rings form a tapered, rounded production console.
  // No overlapping planar cap triangles at the rear or disconnected trim.
  for(let row=0;row<6;row++)for(let j=0;j<=N;j++){
    const a=j/N*2*Math.PI,ox=power(Math.cos(a),.38),oz=power(Math.sin(a),.38),zOuter=-.146+.238*oz,zInner=-.185+.157*oz;
    const width=.066+.014*T.MathUtils.smoothstep(zOuter,-.32,.035),xOuter=.008+width*ox,xInner=.035*ox;
    let x,z,y;if(row===0){x=.008+(width-.005)*ox;z=zOuter-.003*oz;y=.266;}
    else if(row===1){x=xOuter;z=zOuter;y=top(z)-.010;}
    else if(row===2){x=.008+(width-.005)*ox;z=zOuter-.005*oz;y=top(z)-.001;}
    else if(row===3){x=xInner+.004*ox;z=zInner+.004*oz;y=top(z);}
    else if(row===4){x=xInner;z=zInner;y=top(z)-.004;}
    else{x=.031*ox;z=-.185+.151*oz;y=.275;}
    p.push(x,y,z);uv.push(x*8,z*8);
  }
  for(let row=0;row<5;row++)for(let j=0;j<N;j++){const a=row*(N+1)+j,b=a+N+1;ix.push(a,a+1,b,a+1,b+1,b);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();geo.addGroup(0,4*N*6,0);geo.addGroup(4*N*6,N*6,1);
  const shell=new T.Mesh(geo,[shellMat,dark]);shell.name='Polo factory tapered ivory center tunnel parking brake housing';shell.receiveShadow=true;root.add(shell);
  const floorShape=new T.Shape();for(let j=0;j<=N;j++){const a=j/N*2*Math.PI,x=.031*power(Math.cos(a),.38),z=.151*power(Math.sin(a),.38);if(!j)floorShape.moveTo(x,z);else floorShape.lineTo(x,z);}const boot=new T.Mesh(new T.ShapeGeometry(floorShape).rotateX(-Math.PI/2),dark);boot.position.set(0,.275,-.185);boot.name='Polo dark molded parking brake recess floor';root.add(boot);
}

// The photographed ivory automatic cabin has a padded beige handbrake and
// chromed release at its forward tip. Keep the existing working pivot.
export function fitIvoryHandbrake(lever,texture,maps){
  const original=lever.children.find(n=>sourceLabel(n)==='Physical highline handbrake lever');if(!original)return;
  const leather=new T.MeshPhysicalMaterial({color:0xbeb29d,roughness:.75,clearcoat:.08,envMapIntensity:.14,emissive:0x8c7d66,emissiveIntensity:.17});original.material=leather;grainOn(original,texture,.00045);if(maps){leather.map=maps.diff;leather.color.setHex(0xf0e7d8);leather.bumpMap=null;leather.normalMap=maps.normal;leather.normalScale.set(.42,.42);leather.roughnessMap=maps.rough;}
  const padding=new T.Mesh(new T.CapsuleGeometry(.0168,.102,8,32).rotateX(Math.PI/2),leather);padding.scale.set(1.12,.86,1);padding.position.set(0,.040,.184);padding.name='Polo actual padded ivory parking-brake grip';lever.add(padding);
  const chrome=new T.MeshStandardMaterial({color:0xb9bbbb,metalness:.80,roughness:.31,envMapIntensity:.42});const button=new T.Mesh(new T.CylinderGeometry(.0075,.0085,.012,32).rotateX(Math.PI/2),chrome);button.position.set(0,.052,.255);button.name='Polo physical handbrake silver release button';lever.add(button);
}

// Reconstruct the production automatic's squat T-shaped dark grip from
// the original measured 53×69×45mm envelope. The selector pivot, shaft,
// chrome driver-side release trigger and gearbox animation stay intact.
export function fitHighlineAutomaticShiftGrip(selector,realLeather,texture){
  const old=sourceNode(selector,'Automatic selector dark genuine shift grip');if(!old)return false;
  const rings=[[.064,.010,.010],[.073,.013,.012],[.091,.014,.0135],[.103,.023,.0185],[.112,.0265,.0215],[.124,.0265,.0215],[.130,.025,.020],[.132,.022,.018],[.133,.015,.012],[.134,.001,.001]];
  const p=[],uv=[],ix=[],nc=64,sub=4,rows=(rings.length-1)*sub,signPow=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e);
  for(let row=0;row<=rows;row++){const k=Math.min(rings.length-2,Math.floor(row/sub)),t=row===rows?1:(row%sub)/sub,a=rings[k],b=rings[k+1],y=T.MathUtils.lerp(a[0],b[0],t),w=T.MathUtils.lerp(a[1],b[1],t),d=T.MathUtils.lerp(a[2],b[2],t);
    for(let col=0;col<=nc;col++){const q=2*Math.PI*col/nc,x=w*signPow(Math.cos(q),.62),z=d*signPow(Math.sin(q),.68)-.001;p.push(x,y,z);uv.push(col/nc*.49,(y-.064)/.30);if(row&&col){const i=row*(nc+1)+col;ix.push(i-nc-2,i-1,i,i-nc-2,i,i-nc-1);}}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();smoothNormals(g);
  const mat=new T.MeshPhysicalMaterial({color:realLeather?0xc9c9c9:0x353536,map:realLeather?.black||texture,normalMap:realLeather?.normal||null,roughnessMap:realLeather?.rough||null,roughness:.76,metalness:0,clearcoat:.045,clearcoatRoughness:.63,envMapIntensity:.16,side:T.DoubleSide});
  mat.normalScale.set(.52,.52);mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.80);\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo-neutral-leather-automatic-selector';
  old.removeFromParent();const grip=new T.Mesh(g,mat);grip.name='Polo real automatic T-shaped leather selector grip';grip.receiveShadow=true;selector.add(grip);return true;
}

// Driver-side physical PRNDS legend. The source lettering was misplaced
// under the bright metal and read as blank; the real six-speed automatic has
// an etched dark column with an illuminated selected range. Forward gears
// remain D while the actual transmission shifts its internal ratios.
export function fitAutomaticRangeIndicator(root,model,car){
  const old=sourceNode(model,'Automatic transmission P R N D S physical indicator');old?.removeFromParent();
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=512;const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const display=new T.Mesh(new T.PlaneGeometry(.016,.113).rotateX(Math.PI/2),new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false}));display.position.set(.047,.444,.237);display.name='Polo driver side automatic PRNDS physical illuminated range legend';root.add(display);car.interior.push(display);
  let previous='';return gear=>{const mode=gear<0?'R':gear===0?'N':'D';if(mode===previous)return;previous=mode;const c=canvas.getContext('2d');c.clearRect(0,0,128,512);c.font='bold 57px Arial';c.textAlign='center';c.textBaseline='middle';['P','R','N','D','S'].forEach((v,i)=>{c.fillStyle=v===mode?'#a92321':'#222524';c.fillText(v,55,55+i*101);if(v===mode){c.fillStyle='#c35039';c.fillRect(88,48+i*101,10,12);}});map.needsUpdate=true;};
}

// The original shell had four tiny static steering-wheel spokes separate
// from the actual rig. Their measured vertex boxes are disjoint from the
// stalks/column. Remove them so only the new three-spoke rig is visible.
export function removeDonorStaticWheelSpokes(model){
  const boxes=[[[.4101,.5117],[.8185,.8707],[.3833,.4231]],[[.1963,.2979],[.8185,.8707],[.3833,.4231]],[[.3610,.4636],[.7182,.7929],[.3544,.3905]],[[.2443,.3470],[.7182,.7929],[.3544,.3905]]];
  model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic')return;const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)return;const keep=[];for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];if(!boxes.some(b=>ids.every(id=>[p.getX(id),p.getY(id),p.getZ(id)].every((v,k)=>v>=b[k][0]&&v<=b[k][1]))))keep.push(...ids);}n.geometry=g.clone();n.geometry.setIndex(keep);});
}

// Actual glovebox has an inset opening seam and shallow matching beige latch.
// Ray-project the geometry onto the measured original dash, no floating panel.
export function fitGloveboxTrim(model){
  // Keep the actual donor dash surface, which already has a continuous
  // molded glovebox. Use exact source-space OEM trim boundaries and an inset
  // seam/latch material mask. This deliberately avoids a floating patch.
  model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||!['Highline dark textured upper dashboard','Highline ivory lower trim'].includes(n.material.name))return;
    const mat=n.material=n.material.clone();n.userData.keepLocal=true;
    mat.onBeforeCompile=shader=>{shader.vertexShader='varying vec3 poloDashPosition; varying vec3 poloGloveNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoloDashPosition=position; float side=(position.x+.44)/.25; float slopeY=-.36+.48*(position.y-.68); poloGloveNormal=normalize(normalMatrix*vec3(-.16*side,slopeY,-1.));');
      shader.fragmentShader='varying vec3 poloDashPosition; varying vec3 poloGloveNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec3 q=poloDashPosition;
        float boundary=.756+.024*pow(clamp((q.x+.44)/.42,-1.,1.),2.);
        float mask=smoothstep(-.79,-.76,q.x)*(1.-smoothstep(-.145,-.12,q.x))*smoothstep(.335,.36,q.z)*(1.-smoothstep(1.00,1.03,q.z))*smoothstep(.48,.50,q.y)*(1.-smoothstep(boundary-.0008,boundary+.0008,q.y));
        // Absolute physically consistent lower trim across original material batches.
        // The donor used two different textures and roughness maps on adjoining
        // triangles, creating conspicuous artificial islands on its glovebox.
        float micrograin=1.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.571,.458,.309)*micrograin,mask);
        // The actual automatic has a warm matte tapered recessed panel
        // below the climate controls, not glossy near-white plastic.
        // Shade only measured existing tunnel back surfaces x±.09m,
        // y=.44-.58m and z=.55-.63m, retaining lighter raised sidewalls.
        float consoleBase=smoothstep(.275,.305,q.y)*(1.-smoothstep(.615,.646,q.y))*smoothstep(-.10,-.045,q.z)*(1.-smoothstep(.715,.76,q.z))*(1.-smoothstep(.117,.147,abs(q.x-.006)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.31,.19),consoleBase*.88);
        float tunnel=smoothstep(.435,.449,q.y)*(1.-smoothstep(.565,.588,q.y))*smoothstep(.545,.565,q.z)*(1.-smoothstep(.620,.655,q.z))*(1.-smoothstep(.077,.101,abs(q.x-.006)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.345,.225),tunnel*.88);
        float halfWidth=mix(.049,.079,smoothstep(.450,.566,q.y));
        float tunnelEdge=(1.-smoothstep(.001,.0023,abs(abs(q.x-.006)-halfWidth)))*tunnel;
        diffuseColor.rgb*=1.-.22*tunnelEdge;
        vec2 box=abs(q.xy-vec2(-.380,.688))-vec2(.161,.052);
        float distance=length(max(box,vec2(0.)))+min(max(box.x,box.y),0.)-.014;
        float seam=(1.-smoothstep(.0006,.0018,abs(distance)))*mask;
        vec2 handle=abs(q.xy-vec2(-.378,.721))-vec2(.032,.004);
        float h=length(max(handle,vec2(0.)))+min(max(handle.x,handle.y),0.)-.004;
        float grip=(1.-smoothstep(0.,.0015,h))*mask;
        diffuseColor.rgb*=1.-.25*seam-.16*grip;
        float trayMask=smoothstep(-.099,-.09,q.x)*(1.-smoothstep(.108,.115,q.x))*smoothstep(.588,.595,q.z)*(1.-smoothstep(.715,.722,q.z))*smoothstep(.908,.918,q.y)*(1.-smoothstep(.962,.966,q.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.012,.012),trayMask);
      `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.82,max(mask,consoleBase));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,0.,mask);').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat panelFace=smoothstep(.590,.625,q.y)*(1.-smoothstep(.740,.755,q.y))*smoothstep(.365,.415,q.z)*(1.-smoothstep(.610,.640,q.z)); normal=normalize(mix(normal,normalize(poloGloveNormal),mask*panelFace));').replace('#include <emissivemap_fragment>' , '#include <emissivemap_fragment>\ntotalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.080,.060,.040),mask);totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.019,.013,.008),consoleBase);totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.022,.014,.009),tunnel);totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.005),trayMask);').replace('#include <opaque_fragment>', 'float gray=dot(outgoingLight,vec3(.2126,.7152,.0722));vec3 graphite=vec3(gray)*vec3(1.01,1.,.985);outgoingLight=mix(outgoingLight,graphite,.78*(1.-mask)*(1.-trayMask)*(1.-max(tunnel,consoleBase)));outgoingLight+=diffuseColor.rgb*.05*(1.-trayMask)*(1.-consoleBase);\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo-oem-glovebox-source-space';
  });
}

// Small actual Highline trim details follow measured source cabin panels.
// They are ray-projected into the existing surface rather than floating
// rectangles placed above the original geometry.
export function fitProjectedCabinDetails(root,model){
  const stats={gloveboxParts:0,pillarTweeters:0,pillarCenters:[]};root.userData.poloCabinDetails=stats;
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert(),ray=new T.Raycaster(),origin=new T.Vector3(),dir=new T.Vector3();
  const dashboard=[],pillars=[];
  model.traverse(n=>{if(!n.isMesh)return;if(n.name.includes('rollcage_01b')&&['Highline ivory lower trim','Highline dark textured upper dashboard'].includes(n.material?.name))dashboard.push(n);if(n.name==='Polo Highline inward beige headliner and A-pillar trim')pillars.push(n);});
  const projectDashPoints=(x,y)=>{origin.set(x,y,.20).applyMatrix4(root.matrixWorld);dir.set(0,0,1).transformDirection(root.matrixWorld);ray.set(origin,dir);return ray.intersectObjects(dashboard,false).map(h=>h.point.clone().applyMatrix4(inv)).filter(q=>q.z>.335&&q.z<.90);};
  const projectDash=(x,y)=>projectDashPoints(x,y)[0]||null;
  // The 3,535 regular lid probes formerly ray-tested every cabin triangle.
  // Precompute an exact 2D spatial index of the projected source triangles
  // in the panel footprint, preserving root transform and face-side rules.
  // Compare against the actual Three.js raycaster first; fall back if the
  // imported mesh ever differs. This is acceleration, not shape invention.
  const buildLidIndex=()=>{
    const x0=-.668,x1=-.147,y0=.630,y1=.775,nx=64,ny=28,
      bins=Array.from({length:nx*ny},()=>[]),q=new T.Vector3(),matrix=new T.Matrix4();let triangles=0;
    const cx=x=>T.MathUtils.clamp(Math.floor((x-x0)/(x1-x0)*nx),0,nx-1),cy=y=>T.MathUtils.clamp(Math.floor((y-y0)/(y1-y0)*ny),0,ny-1);
    for(const mesh of dashboard){
      const g=mesh.geometry,p=g.attributes.position,ix=g.index;
      if(!p)continue;
      matrix.multiplyMatrices(inv,mesh.matrixWorld);
      const vertices=new Float64Array(p.count*3);
      for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i).applyMatrix4(matrix);vertices.set([q.x,q.y,q.z],3*i);}
      const n=ix?ix.count:p.count;
      for(let i=0;i<n;i+=3){
        const ids=[i,i+1,i+2].map(k=>(ix?ix.getX(k):k)*3),[a,b,c]=ids,[ax,ay,az]=vertices.subarray(a,a+3),[bx,by,bz]=vertices.subarray(b,b+3),[dx,dy,dz]=vertices.subarray(c,c+3);
        const minX=Math.min(ax,bx,dx),maxX=Math.max(ax,bx,dx),minY=Math.min(ay,by,dy),maxY=Math.max(ay,by,dy);
        if(maxX<x0||minX>x1||maxY<y0||minY>y1||Math.max(az,bz,dz)<.335||Math.min(az,bz,dz)>.90)continue;
        const den=(by-dy)*(ax-dx)+(dx-bx)*(ay-dy);
        if(Math.abs(den)<1e-12||mesh.material.side===T.FrontSide&&den>0||mesh.material.side===T.BackSide&&den<0)continue;
        const t={ax,ay,az,bx,by,bz,dx,dy,dz,den};triangles++;
        for(let y=cy(minY);y<=cy(maxY);y++)for(let x=cx(minX);x<=cx(maxX);x++)bins[y*nx+x].push(t);
      }
    }
    const query=(x,y)=>{
      const z=[];
      for(const t of bins[cy(y)*nx+cx(x)]){const {ax,ay,az,bx,by,bz,dx,dy,dz,den}=t,
        a=((by-dy)*(x-dx)+(dx-bx)*(y-dy))/den,b=((dy-ay)*(x-dx)+(ax-dx)*(y-dy))/den,c=1-a-b;
        if(a>=-1e-8&&b>=-1e-8&&c>=-1e-8){const depth=a*az+b*bz+c*dz;if(depth>.335&&depth<.90)z.push(depth);}
      }
      z.sort((a,b)=>a-b);return z.filter((d,i)=>!i||d-z[i-1]>1e-6).map(depth=>new T.Vector3(x,y,depth));
    };
    let maxError=0,samples=0,exact=true;
    for(const x of [-.65,-.55,-.45,-.35,-.25,-.16])for(const y of [.64,.67,.70,.74]){
      const a=projectDashPoints(x,y).map(q=>q.z).filter((d,i,ar)=>!i||d-ar[i-1]>1e-6),b=query(x,y).map(q=>q.z);samples++;
      if(a.length!==b.length){exact=false;continue;}
      for(let i=0;i<a.length;i++){maxError=Math.max(maxError,Math.abs(a[i]-b[i]));if(Math.abs(a[i]-b[i])>.0003)exact=false;}
    }
    stats.gloveboxProjectionIndex={exact,triangles,samples,maxErrorM:maxError};
    return exact?query:projectDashPoints;
  };
  const projectLidPoints=buildLidIndex();

  const round=(w,h,r)=>{const sh=new T.Shape();sh.moveTo(-w/2+r,-h/2);sh.lineTo(w/2-r,-h/2);sh.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);sh.lineTo(w/2,h/2-r);sh.quadraticCurveTo(w/2,h/2,w/2-r,h/2);sh.lineTo(-w/2+r,h/2);sh.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);sh.lineTo(-w/2,-h/2+r);sh.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return sh;};
  // Rebuild the lower passenger fascia as one continuous molded shell.
  // Original meshes split the visible lid into triangles with substantially
  // different normal/material response. Reproject the OEM envelope, then
  // smooth across the material boundaries before making one actual surface.
  const panelRows=34,panelCols=100,panelP=[],panelUV=[],panelI=[];
  let panelFits=true,bridgedSamples=0,maxBridge=0;
  const at=(row,col)=>row*(panelCols+1)+col,grid=new Array((panelRows+1)*(panelCols+1));
  // Actual image rays found a second, nearer shelf surface under the lid.
  // Trace the lid from its upper edge down each column; choose a surface
  // consistent with its local measured depth trend rather than always
  // snapping to the first hit on the lower shelf. Limit continuation to
  // the narrow transition and retain the original source material there.
  for(let col=0;col<=panelCols;col++){
    const x=-.666+.517*col/panelCols,top=.756+.024*Math.pow(T.MathUtils.clamp((x+.44)/.42,-1,1),2)-.0016,bottom=.634+.007*Math.pow(Math.abs((x+.43)/.29),1.8);
    const step=(top-bottom)/panelRows;let previous=null,prior=null,continueCount=0;
    for(let row=panelRows;row>=0;row--){
      const y=bottom+step*row,hits=projectLidPoints(x,y);
      let depth=hits[0]?.z;
      if(previous!==null){
        const trend=prior===null?0:T.MathUtils.clamp(previous-prior,-step*1.4,step*1.4),expected=previous+trend;
        if(hits.length){const candidate=hits.reduce((a,b)=>Math.abs(b.z-expected)<Math.abs(a.z-expected)?b:a);depth=candidate.z;}
        if((depth===undefined||Math.abs(depth-expected)>.012)&&row<panelRows*.40&&continueCount<6){
          maxBridge=Math.max(maxBridge,depth===undefined?0:Math.abs(depth-expected));depth=expected;bridgedSamples++;continueCount++;
        }else continueCount=0;
      }
      if(depth===undefined){panelFits=false;break;}
      grid[at(row,col)]=[x,y,depth-.003];prior=previous;previous=depth;
    }
  }
  if(panelFits&&grid.every(Boolean)){
    for(const q of grid){panelP.push(...q);panelUV.push(q[0]*9,q[1]*9);}
    stats.gloveboxSheetBridgedSamples=bridgedSamples;stats.gloveboxSheetMaxBridgeM=maxBridge;
    const original=panelP.slice();
    for(let pass=0;pass<8;pass++){
      const previous=panelP.slice();
      for(let row=1;row<panelRows;row++)for(let col=1;col<panelCols;col++){
        const i=at(row,col),mean=[at(row-1,col),at(row+1,col),at(row,col-1),at(row,col+1)].reduce((n,j)=>n+previous[j*3+2],0)/4;
        panelP[i*3+2]=T.MathUtils.clamp(T.MathUtils.lerp(previous[i*3+2],mean,.58),original[i*3+2]-.003,original[i*3+2]+.006);
      }
    }
    for(let row=0;row<panelRows;row++)for(let col=0;col<panelCols;col++){const a=at(row,col),b=a+panelCols+1;panelI.push(a,b,a+1,a+1,b,b+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(panelP,3));g.setAttribute('uv',new T.Float32BufferAttribute(panelUV,2));g.setIndex(panelI);g.computeVertexNormals();
    const material=new T.MeshStandardMaterial({color:0xbfb092,roughness:.82,envMapIntensity:.18,emissive:0x93846a,emissiveIntensity:.22,side:T.DoubleSide});
    material.onBeforeCompile=shader=>{shader.vertexShader='varying vec3 panelPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanelPos=position;');shader.fragmentShader='varying vec3 panelPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 box=abs(panelPos.xy-vec2(-.380,.688))-vec2(.161,.052);
      float distance=length(max(box,vec2(0.)))+min(max(box.x,box.y),0.)-.014;
      float seam=1.-smoothstep(.0008,.0019,abs(distance));
      diffuseColor.rgb*=1.-.38*seam;
      `);};material.customProgramCacheKey=()=> 'polo-one-piece-passenger-dash-seam';
    const panel=new T.Mesh(g,material);panel.name='Polo continuous physically curved one-piece ivory passenger fascia';panel.receiveShadow=true;root.add(panel);dashboard.unshift(panel);root.updateWorldMatrix(true,true);stats.continuousGloveboxPanel=true;
  }
  const stampMap=canvasTexture(256,48,c=>{c.clearRect(0,0,256,48);c.font='bold 30px Arial';c.textBaseline='middle';c.textAlign='center';c.fillStyle='#25282a';c.fillText('AIRBAG',128,24);c.fillStyle='#646668';c.fillText('AIRBAG',128,23);});
  const inscription=new T.PlaneGeometry(.050,.009,10,4),ip=inscription.attributes.position;let supported=true;
  for(let i=0;i<ip.count;i++){const q=projectDash(-.285+ip.getX(i),.815+ip.getY(i));if(!q){supported=false;break;}ip.setXYZ(i,q.x,q.y,q.z-.0009);}
  if(supported){inscription.computeVertexNormals();const badge=new T.Mesh(inscription,new T.MeshBasicMaterial({map:stampMap,transparent:true,opacity:.65,side:T.DoubleSide,depthWrite:false}));badge.name='Polo low-contrast actual passenger airbag embossing';root.add(badge);}
  else inscription.dispose();
  const rim=round(.069,.017,.006);rim.holes.push(round(.055,.010,.004));
  const trim=new T.MeshStandardMaterial({color:0xc2b296,roughness:.83,envMapIntensity:.10,side:T.DoubleSide,emissive:0x93846a,emissiveIntensity:.18});
  const recessed=new T.MeshStandardMaterial({color:0xa5967b,roughness:.90,envMapIntensity:.05,side:T.DoubleSide,emissive:0x776a53,emissiveIntensity:.10});
  for(const [shape,name,material,lift] of [[rim,'Polo actual projected glovebox latch surround',trim,.0018],[round(.055,.010,.004),'Polo true recessed glovebox finger opening',recessed,.001],[round(.047,.004,.0015),'Polo subtle projected glovebox finger pull lip',trim,.0030]]){
    const g=new T.ShapeGeometry(shape,16),p=g.attributes.position;let valid=true;
    for(let i=0;i<p.count;i++){const x=-.378+p.getX(i),y=.721+p.getY(i)+(name.endsWith('lip')?.0025:0),q=projectDash(x,y);if(!q){valid=false;break;}p.setXYZ(i,q.x,q.y,q.z-lift);}
    if(!valid){g.dispose();continue;}g.computeVertexNormals();const m=new T.Mesh(g,material);m.receiveShadow=true;m.name=name;root.add(m);stats.gloveboxParts++;
  }
  if(!pillars.length)return stats;
  const perforated=canvasTexture(128,128,c=>{c.fillStyle='#d5cbb9';c.fillRect(0,0,128,128);c.fillStyle='#aca28e';for(let y=4,row=0;y<128;y+=6,row++)for(let x=3+(row%2)*3;x<128;x+=6){c.beginPath();c.arc(x,y,1.15,0,Math.PI*2);c.fill();}});
  const speakerMaterial=new T.MeshStandardMaterial({color:0xe0d8ca,map:perforated,roughness:.91,envMapIntensity:.10,emissive:0x9d927e,emissiveIntensity:.15,side:T.DoubleSide});
  const oldSides=new Map();for(const n of pillars){if(!oldSides.has(n.material))oldSides.set(n.material,n.material.side);n.material.side=T.DoubleSide;}
  try{for(const sign of [-1,1]){
    const project=(y,z)=>{origin.set(0,y,z).applyMatrix4(root.matrixWorld);dir.set(sign,0,0).transformDirection(root.matrixWorld);ray.set(origin,dir);for(const h of ray.intersectObjects(pillars,false)){const q=h.point.clone().applyMatrix4(inv);if(Math.abs(q.x)>.44&&q.x*sign>0)return q;}return null;};
    // The tapered pillar is not a flat rectangle. Select an actual fully
    // supported oval patch close to the measured lower pillar area, using
    // the existing source triangles rather than guessed exterior coordinates.
    const locations=[];for(let y=1.055;y<=1.225;y+=.012)for(let z=.52;z<=.91;z+=.014)locations.push([y,z]);locations.sort((a,b)=>Math.hypot(a[0]-1.105,a[1]-.795)-Math.hypot(b[0]-1.105,b[1]-.795));
    let location=null,rZ=.024,rY=.016;
    for(const scale of [1,.83,.67]){rZ=.024*scale;rY=.016*scale;for(const candidate of locations){const [y,z]=candidate;if(!project(y,z))continue;let supported=true;for(let k=0;k<8;k++){const a=k/8*Math.PI*2;if(!project(y+Math.sin(a)*rY,z+Math.cos(a)*rZ)){supported=false;break;}}if(supported){location=candidate;break;}}if(location)break;}
    if(!location)continue;
    const shape=new T.Shape();shape.absellipse(0,0,rZ,rY,0,2*Math.PI,false);const g=new T.ShapeGeometry(shape,24),p=g.attributes.position,uv=g.attributes.uv;let valid=true;
    for(let i=0;i<p.count;i++){const u=p.getX(i),v=p.getY(i),q=project(location[0]+v,location[1]+u);if(!q){valid=false;break;}p.setXYZ(i,q.x-sign*.0015,q.y,q.z);uv.setXY(i,u/(2*rZ)+.5,v/(2*rY)+.5);}
    if(!valid){g.dispose();continue;}g.computeVertexNormals();const speaker=new T.Mesh(g,speakerMaterial);speaker.name='Polo fine perforated factory A-pillar tweeter grille';speaker.receiveShadow=true;root.add(speaker);stats.pillarTweeters++;stats.pillarCenters.push({sign,y:location[0],z:location[1]});
  }}finally{for(const [material,side] of oldSides)material.side=side;}
  return stats;
}
