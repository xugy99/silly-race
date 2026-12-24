import * as T from 'three';
import {canvasTexture} from '../shared/textures.js';
import {grainOn,connectedMeshBounds} from './polo2009-mesh.js';

// Remove the former donor's black harness cutouts before fitting the new
// complete upholstered front seats. No temporary duplicate mesh is needed.
export function removeLegacyHeadrestPatches(model){
  const targets=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&n.material.name==='OEM charcoal textured plastic')targets.push(n);});
  for(const n of targets){const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)continue;const keep=[];
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],m=f=>ids.reduce((sum,j)=>sum+f.call(p,j),0)/3;const x=Math.abs(m(p.getX)),y=m(p.getY),z=m(p.getZ);if(!(x>.15&&x<.60&&y>.95&&y<1.11&&z>-.30&&z<-.17))keep.push(...ids);}
    n.geometry=g.clone();n.geometry.setIndex(keep);
  }
}

// Reference Highline has a light beige cloth headliner and A-pillar covers,
// not the dark donor race-cage. Reassign only inward-facing cabin surfaces.
export function restoreHighlineHeadliner(model,texture){
  const roof=new T.MeshStandardMaterial({color:0xc5bba7,roughness:.94,envMapIntensity:.12,emissive:0x8a806d,emissiveIntensity:.15,bumpMap:texture,bumpScale:.00050});roof.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)))*vec3(1.045,1.006,.925),.35);\n#include <opaque_fragment>');};roof.customProgramCacheKey=()=> 'polo-oem-warm-cloth-pillar';
  const targets=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&n.material.name==='OEM charcoal textured plastic')targets.push(n);});
  for(const n of targets){const g=n.geometry,p=g.attributes.position,norm=g.attributes.normal,ix=g.index;if(!ix||!norm)continue;const keep=[],patch=[];
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],m=(a,f)=>ids.reduce((sum,j)=>sum+f.call(a,j),0)/3;
      const x=m(p,p.getX),y=m(p,p.getY),z=m(p,p.getZ),nx=m(norm,norm.getX),ny=m(norm,norm.getY);
      const liner=y>1.275&&Math.abs(x)<.72&&z>-1.15&&z<.95&&ny<-.18;
      const visor=y>1.340&&y<1.42&&Math.abs(x)<.475&&z>.055&&z<.265;
      const pillar=Math.abs(x)>.44&&Math.abs(x)<.80&&y>.96&&z>.42&&z<1.12&&nx*x<-.075&&ny<.3;
      (liner||pillar||visor?patch:keep).push(...ids);
    }
    if(!patch.length)continue;const g2=g.clone();g2.setIndex(patch);n.geometry=g.clone();n.geometry.setIndex(keep);const m=new T.Mesh(g2,roof);m.name='Polo Highline inward beige headliner and A-pillar trim';m.position.copy(n.position);m.quaternion.copy(n.quaternion);m.scale.copy(n.scale);m.receiveShadow=true;grainOn(m,texture,.00065);n.parent.add(m);
  }
}

// Production Highline's padded beige leather front seats: build independently
// from the retained shell, using the measured seat envelope and actual trim.
// A closed rounded loft gives smooth rear shells, pronounced shoulder support,
// neutral leather, individual headrest rods and real recessed seams.
export function fitHighlineSeatbacks(root,model,texture,car,preview,realLeather){
  // The actual 2008 China Highline has broad smooth leather side bolsters and
  // perforated center inserts (Sina Auto launch photographs, 11 Dec 2007).
  // Keep rails/belts, replace only the low-poly upholstered front seat panels.
  const old=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&n.material.name==='Highline warm ivory leather')old.push(n);});
  for(const n of old){const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)continue;const keep=[];
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],m=f=>ids.reduce((sum,j)=>sum+f.call(p,j),0)/3,x=Math.abs(m(p.getX)),y=m(p.getY),z=m(p.getZ);const front=x>.05&&x<.67&&y>.275&&z>-.36&&z<.46;const rear=x<.70&&y>.25&&z<-.37&&z>-1.20;if(!(front||rear))keep.push(...ids);}
    n.geometry=g.clone();n.geometry.setIndex(keep);
  }
  const oversize=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&n.material.name==='OEM charcoal textured plastic')oversize.push(n);});for(const n of oversize){const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)continue;const keep=[];for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];const inside=ids.every(id=>{const x=Math.abs(p.getX(id)),y=p.getY(id),z=p.getZ(id);return ((x>.063&&x<.177)||(x>.520&&x<.635))&&y>.296&&y<.484&&z>-.132&&z<.125;});if(!inside)keep.push(...ids);}n.geometry=g.clone();n.geometry.setIndex(keep);}
  const grainMaterial=new T.MeshPhysicalMaterial({color:0xc0b59f,roughness:.48,metalness:0,clearcoat:.20,clearcoatRoughness:.53,map:texture,bumpMap:texture,bumpScale:.00058,envMapIntensity:.31,emissive:0x9e917b,emissiveIntensity:.17,vertexColors:true});
  const warm=mat=>{mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','vec3 neutralLeather=vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)))*vec3(1.12,1.045,.89);outgoingLight=mix(outgoingLight,neutralLeather,.66);\n#include <opaque_fragment>');};mat.customProgramCacheKey=()=> 'polo-warm-genuine-leather';};warm(grainMaterial);
  const perforations=canvasTexture(1024,1024,c=>{
    c.fillStyle='#d8d8d8';c.fillRect(0,0,1024,1024);
    // Staggered shallow perforation openings and very fine surrounding raised
    // leather grain; each texture row covers ~3mm on a seat insert.
    let seed=1829;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const im=c.getImageData(0,0,1024,1024);for(let i=0;i<im.data.length;i+=4){const v=Math.round(216+rand()*10);im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}c.putImageData(im,0,0);
    for(let y=5,row=0;y<1024;y+=8,row++)for(let x=4+(row%2)*4;x<1024;x+=8){c.fillStyle='#b3b3b3';c.beginPath();c.arc(x,y,1.30,0,2*Math.PI);c.fill();c.strokeStyle='#e6e6e6';c.lineWidth=.45;c.beginPath();c.arc(x,y,1.55,0,Math.PI);c.stroke();}
  });perforations.wrapS=perforations.wrapT=T.RepeatWrapping;perforations.anisotropy=8;
  const perforated=grainMaterial.clone();perforated.color.setHex(0xc0b6a2);perforated.map=perforations;perforated.bumpMap=perforations;perforated.bumpScale=.00048;perforated.roughness=.58;perforated.clearcoat=.11;warm(perforated);
  if(realLeather){
    // Diffuse texture is sRGB; scanned normal and roughness are linear.
    // Warm ivory OEM tint is applied to the white hide, not to normal data.
    grainMaterial.map=realLeather.diff;grainMaterial.bumpMap=null;grainMaterial.normalMap=realLeather.normal;grainMaterial.normalScale.set(.68,.68);grainMaterial.roughnessMap=realLeather.rough;grainMaterial.color.setHex(0xffffff);grainMaterial.roughness=.76;grainMaterial.clearcoat=.09;grainMaterial.envMapIntensity=.23;grainMaterial.emissiveIntensity=.07;
    perforated.map=realLeather.holes;perforated.bumpMap=null;perforated.normalMap=realLeather.punched;perforated.normalScale.set(.71,.71);perforated.roughnessMap=realLeather.rough;perforated.color.setHex(0xffffff);perforated.roughness=.84;perforated.clearcoat=.06;perforated.envMapIntensity=.19;perforated.emissiveIntensity=.07;
  }
  const seamMat=new T.MeshStandardMaterial({color:0xa59379,roughness:.82,envMapIntensity:.11});
  const chrome=new T.MeshStandardMaterial({color:0xb6b8b6,metalness:.86,roughness:.30,envMapIntensity:.5});chrome.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.75);\n#include <opaque_fragment>');};chrome.customProgramCacheKey=()=>'polo-seat-rod-neutral';
  const black=new T.MeshStandardMaterial({color:0x35312a,roughness:.8});
  const red=new T.MeshStandardMaterial({color:0x9b201b,roughness:.58,envMapIntensity:.12});
  const power=(x,n)=>Math.sign(x)*Math.pow(Math.abs(x),n);
  function backPos(cx,t,a){
    const y=.36+.705*t,base=.245-.045*t+.023*Math.sin(Math.PI*t),round=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.13),width=base*round;
    const s=Math.sin(a),c=Math.cos(a),center=-.105-.160*t;
    const wing=s>0?.095*Math.exp(-Math.pow((Math.abs(c)-.72)/.24,2))*Math.sin(Math.PI*t)*s:0;
    const recessed=s>0?-.011*Math.exp(-Math.pow((Math.abs(c)-.45)/.075,2))*Math.sin(Math.PI*t)*s:0;
    const crease=s>0?.0022*Math.sin(t*38+Math.cos(a)*8)*Math.exp(-Math.pow((t-.26)/.19,2))*Math.abs(c)*Math.sin(Math.PI*t):0;
    return new T.Vector3(cx+width*power(c,.58),y,center+(.076-.011*t)*round*power(s,.55)+wing+recessed+crease);
  }
  function cushionPos(cx,t,a){const z=-.068+.512*t,round=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.13),s=Math.sin(a),c=Math.cos(a),w=(.246-.019*t)*round;
    // The OEM cushion has two continuously raised side pads, a depressed
    // pelvis pocket, and a softly inflated anterior thigh support. Preserve
    // its measured envelope; vary the surface contour instead of adding trim.
    const top=Math.max(0,s),ac=Math.abs(c),blend=Math.sin(Math.PI*t),
      wing=.093*Math.exp(-Math.pow((ac-.75)/.255,2))*Math.pow(blend,.82)*top,
      insertSeam=-.014*Math.exp(-Math.pow((ac-.45)/.085,2))*blend*top,
      pelvis=-.017*Math.exp(-Math.pow((t-.28)/.23,2))*Math.exp(-Math.pow(ac/.47,4))*top*blend,
      thigh=.018*Math.exp(-Math.pow((t-.80)/.23,2))*Math.exp(-Math.pow(ac/.68,4))*top*blend,
      crease=.0026*Math.sin(t*52+ac*14)*Math.exp(-Math.pow((ac-.72)/.19,2))*Math.exp(-Math.pow((t-.43)/.27,2))*top*blend;
    return new T.Vector3(cx+w*power(c,.55),.368+(.081-.009*t)*round*power(s,.55)+wing+insertSeam+pelvis+thigh+crease,z);}
  function headPos(cx,t,a){const y=1.095+.153*t,round=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.13);return new T.Vector3(cx+.117*round*power(Math.cos(a),.48),y,-.267+.051*round*power(Math.sin(a),.52));}
  function loft(cx,fn,nY,nA,central,flip=false,capEnds=false){const positions=[],tex=[],colors=[],sets=[[],[]],idx=[];let circumference=0,length=0,last=fn(cx,.5,0);for(let j=1;j<=64;j++){const next=fn(cx,.5,j*Math.PI/32);circumference+=next.distanceTo(last);last=next;}last=fn(cx,0,Math.PI/2);for(let i=1;i<=32;i++){const next=fn(cx,i/32,Math.PI/2);length+=next.distanceTo(last);last=next;}
    for(let i=0;i<=nY;i++)for(let j=0;j<=nA;j++){const a=j/nA*Math.PI*2,v=fn(cx,i/nY,a);positions.push(...v.toArray());tex.push(j/nA*circumference/.30,i/nY*length/.30);const c=Math.cos(a),f=Math.sin(a),t=i/nY,ao=f>0?1-.10*Math.exp(-Math.pow((Math.abs(c)-.45)/.10,2))*Math.sin(Math.PI*t):1;colors.push(ao,ao,ao);}
    for(let i=0;i<nY;i++)for(let j=0;j<nA;j++){const a=i*(nA+1)+j,b=a+nA+1,t=(i+.5)/nY,k=(j+.5)/nA*2*Math.PI,g=central(t,k)?1:0;sets[g].push(...(flip?[a,a+1,b,a+1,b+1,b]:[a,b,a+1,a+1,b,b+1]));}
    if(capEnds)for(const row of [0,nY]){const center=new T.Vector3();for(let j=0;j<nA;j++)center.add(new T.Vector3().fromArray(positions,(row*(nA+1)+j)*3));center.multiplyScalar(1/nA);const ci=positions.length/3;positions.push(...center.toArray());tex.push(.5,.5);colors.push(1,1,1);for(let j=0;j<nA;j++){const a=row*(nA+1)+j,b=a+1,reverse=(row===nY)!==flip;sets[0].push(...(reverse?[ci,b,a]:[ci,a,b]));}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));idx.push(...sets[0],...sets[1]);g.setIndex(idx);g.addGroup(0,sets[0].length,0);if(sets[1].length)g.addGroup(sets[0].length,sets[1].length,1);g.computeVertexNormals();return g;
  }
  function pipe(points,r=.00085){const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*2,r,6,false),seamMat);m.receiveShadow=true;root.add(m);car.interior.push(m);}
  const edges=t=>[Math.PI*(.335+.042*t),Math.PI*(.665-.042*t)];
  function panelSeams(cx,fn,t0,t1,dir){for(const side of [0,1]){const points=[];for(let i=0;i<=40;i++){const t=t0+(t1-t0)*i/40,q=fn(cx,t,edges(t)[side]);q[dir]+=.0008;points.push(q);}pipe(points,.00075);}
    for(const t of[t0,t1]){const points=[],angles=edges(t);for(let i=0;i<=25;i++){const a=angles[0]+(angles[1]-angles[0])*i/25,q=fn(cx,t,a);q[dir]+=.0008;points.push(q);}pipe(points,.00073);}}
  function insertPanel(cx,fn,name,central,flip=false,capEnds=false){const high=new T.Mesh(loft(cx,fn,64,80,central,flip,capEnds),[grainMaterial,perforated]);high.name=name;high.receiveShadow=true;if(preview){root.add(high);return;}
    const low=new T.Mesh(loft(cx,fn,18,28,()=>false,flip,capEnds),grainMaterial);low.receiveShadow=true;const lod=new T.LOD();lod.name=name+' detail levels';lod.addLevel(high,0);lod.addLevel(low,4.2);root.add(lod);}
  const inside=(t,a)=>a>edges(t)[0]&&a<edges(t)[1];
  for(const cx of [-.344,.354]){
    insertPanel(cx,backPos,'Polo genuine perforated leather backrest and side bolsters',(t,a)=>t>.10&&t<.67&&inside(t,a));
    panelSeams(cx,backPos,.10,.67,'z');for(const a of [Math.PI*.12,Math.PI*.88]){const pts=[];for(let i=0;i<=32;i++){const q=backPos(cx,.12+.80*i/32,a);q.x+=Math.cos(a)*.0008;pts.push(q);}pipe(pts,.00065);}
    insertPanel(cx,cushionPos,'Polo genuine perforated leather seat cushion and rounded bolsters',(t,a)=>t>.14&&t<.88&&inside(t,a),true);panelSeams(cx,cushionPos,.14,.88,'y');
    const transverse=[];for(let i=0;i<=32;i++){const a=edges(.49)[0]+(edges(.49)[1]-edges(.49)[0])*i/32,p=cushionPos(cx,.49,a);p.y+=.0007;transverse.push(p);}pipe(transverse,.00065);
    for(const a of [Math.PI*1.23,Math.PI*1.77]){const points=[];for(let i=0;i<=28;i++){const q=backPos(cx,.10+.82*i/28,a);q.z-=.0008;points.push(q);}pipe(points,.00055);}
    const pocket=[];for(let i=0;i<=26;i++){const q=backPos(cx,.36,Math.PI*1.20+.60*Math.PI*i/26);q.z-=.0012;pocket.push(q);}pipe(pocket,.0006);
    const head=new T.Mesh(loft(cx,headPos,36,64,()=>false),grainMaterial);head.name='Polo genuine smooth leather adjustable headrest';head.receiveShadow=true;root.add(head);
    for(const a of [0,Math.PI]){const stitch=[];for(let i=0;i<=28;i++){const q=headPos(cx,.08+.84*i/28,a);q.x+=Math.cos(a)*.0008;stitch.push(q);}pipe(stitch,.00055);}
    for(const dx of [-.077,.077]){const rod=new T.Mesh(new T.CylinderGeometry(.0075,.0075,.075,20),chrome);rod.position.set(cx+dx,1.084,-.267);root.add(rod);const collar=new T.Mesh(new T.CylinderGeometry(.014,.015,.009,20),black);collar.position.set(cx+dx,1.048,-.267);root.add(collar);}
    const inner=cx-Math.sign(cx)*.25,buckle=new T.Mesh(new T.BoxGeometry(.035,.054,.041),black);buckle.position.set(inner,.423,-.058);buckle.rotation.z=.08*Math.sign(cx);root.add(buckle);const release=new T.Mesh(new T.BoxGeometry(.025,.006,.024),red);release.position.set(inner,.451,-.058);root.add(release);
  }
  // The actual game ray hit the retained donor black shell at z=-.930,
  // y=.468 across the new rear upholstered seam. Remove only those cabin
  // faces lying inside the real rear seat envelope; retain belt anchors.
  model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic')return;const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)return;const keep=[];
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],m=f=>ids.reduce((sum,j)=>sum+f.call(p,j),0)/3,x=Math.abs(m(p.getX)),y=m(p.getY),z=m(p.getZ);if(!(x<.65&&y>.405&&y<.58&&z> -1.10&&z<-.85))keep.push(...ids);}n.geometry=g.clone();n.geometry.setIndex(keep);});
  // The 2008 China Highline introduced a genuine 60/40 rear split and leather.
  // Use contiguous gently padded bench and two independent backrest sections.
  function rearBack(cx,w,t,a){const y=.30+.71*t,r=1-.045*Math.pow(2*t-1,6),s=Math.sin(a),c=Math.cos(a);return new T.Vector3(cx+w*r*power(c,.45),y,-.965-.18*t+.090*r*power(s,.58));}
  function rearCushion(cx,w,t,a){const z=-1.085+.625*t,r=1-.04*Math.pow(2*t-1,6),s=Math.sin(a),c=Math.cos(a);return new T.Vector3(cx+w*r*power(c,.43),.38+.105*r*power(s,.57),z);}
  const rearParts=[[-.263,.391],[.393,.265]];for(const [cx,w] of rearParts){const back=(x,t,a)=>rearBack(x,w,t,a),base=(x,t,a)=>rearCushion(x,w,t,a);insertPanel(cx,back,'Polo split rear leather backrest',(t,a)=>t>.12&&t<.82&&inside(t,a),false,true);insertPanel(cx,base,'Polo split rear leather seat bench',(t,a)=>t>.14&&t<.84&&inside(t,a),true,true);panelSeams(cx,back,.12,.82,'z');panelSeams(cx,base,.14,.84,'y');}
  // The three original rear latch components are now partially buried by the
  // properly padded rear bench. Replace exactly their measured boxes with
  // visible black housings and red release buttons at the real belt anchors.
  const oldLatchBoxes=[[-.190,-.124,.435,.493,-.843,-.745],[-.122,-.044,.433,.488,-.854,-.753],[.084,.144,.445,.499,-.837,-.740]];
  model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic')return;const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)return;const keep=[];for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];if(!oldLatchBoxes.some(b=>ids.every(id=>p.getX(id)>=b[0]&&p.getX(id)<=b[1]&&p.getY(id)>=b[2]&&p.getY(id)<=b[3]&&p.getZ(id)>=b[4]&&p.getZ(id)<=b[5])))keep.push(...ids);}n.geometry=g.clone();n.geometry.setIndex(keep);});
  for(const x of [-.158,-.083,.113]){const buckle=new T.Mesh(new T.BoxGeometry(.034,.044,.040),black);buckle.position.set(x,.500,-.798);buckle.rotation.x=.18;root.add(buckle);const release=new T.Mesh(new T.BoxGeometry(.024,.006,.021),red);release.position.set(x,.523,-.798);root.add(release);}
  for(const cx of [-.43,.43]){const h=(x,t,a)=>{const q=headPos(x,t,a);q.y-=.055;q.z-=.82;q.x=cx+(q.x-cx)*.81;return q;};const m=new T.Mesh(loft(cx,h,28,40,()=>false),grainMaterial);m.name='Polo rear outer adjustable leather headrest';root.add(m);for(const dx of [-.054,.054]){const rod=new T.Mesh(new T.CylinderGeometry(.0065,.0065,.060,16),chrome);rod.position.set(cx+dx,1.027,-1.088);root.add(rod);}}
}

// Project each door switch bezel onto the actual sill/armrest, so the
// details remain physically attached to the original cabin rather than
// a floating screen-space decoration.
export function fitHighlineDoorPanels(root,model,car,texture,realLeather){
  // Actual high-trim front door: smooth black upper sill / beige lower shell,
  // recessed chrome handle, horizontal dark grip, four window controls and
  // lower pockets. Replace only the original cabin-facing coarse door faces.
  const old=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&['Highline ivory lower trim','Highline dark textured upper dashboard'].includes(n.material.name))old.push(n);});
  // Original source's door upholstery is four separate geometrically connected
  // components (two front doors × upper/lower). Remove those entire components
  // rather than clipping large triangles and leaving jagged overlapping scraps.
  for(const n of old){const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)continue;const {find,bounds}=connectedMeshBounds(g);
    const drop=new Set();for(const [k,b] of bounds){const lateral=b.min[0]>.575||b.max[0]<-.575;const front=b.min[2]>-.23&&b.min[2]<-.15&&b.max[2]>.78;const rear=b.min[2]<-1.17&&b.min[2]>-1.34&&b.max[2]>-.34&&b.max[2]<-.26;const lower=n.material.name==='Highline ivory lower trim'&&b.min[1]<.36&&b.max[1]>.80&&b.max[1]<.9;const upper=n.material.name==='Highline dark textured upper dashboard'&&b.min[1]>.78&&b.min[1]<.85&&b.max[1]>.93;if(lateral&&(front||rear)&&(lower||upper))drop.add(k);}
    const keep=[];for(let i=0;i<ix.count;i+=3){const a=ix.getX(i);if(!drop.has(find(a)))keep.push(a,ix.getX(i+1),ix.getX(i+2));}n.geometry=g.clone();n.geometry.setIndex(keep);
  }

  // The original donor contains an unrelated black handle protrusion at the
  // upper front sill; remove just the measured local patch, not the window.
  model.traverse(n=>{if(!n.isMesh||!n.name.includes('rollcage_01b')||n.material.name!=='OEM charcoal textured plastic')return;const g=n.geometry,p=g.attributes.position,ix=g.index;if(!ix)return;const keep=[];for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],m=f=>ids.reduce((sum,j)=>sum+f.call(p,j),0)/3,x=Math.abs(m(p.getX)),y=m(p.getY),z=m(p.getZ);if(!(x>.60&&x<.71&&y>.875&&y<.944&&z>.358&&z<.527))keep.push(...ids);}n.geometry=g.clone();n.geometry.setIndex(keep);});
  const beige=new T.MeshPhysicalMaterial({color:0xc2b49b,roughness:.77,clearcoat:.06,envMapIntensity:.14,emissive:0x9d896d,emissiveIntensity:.20,map:texture,bumpMap:texture,bumpScale:.0006,side:T.DoubleSide});
  beige.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)))*vec3(1.18,1.045,.81),.55);\n#include <opaque_fragment>');};beige.customProgramCacheKey=()=> 'polo-warm-ivory-molded-door';
  const upper=new T.MeshStandardMaterial({color:0x383a3b,roughness:.78,envMapIntensity:.12,emissive:0x514f49,emissiveIntensity:.17,map:texture,bumpMap:texture,bumpScale:.0007,side:T.DoubleSide});
  if(realLeather){upper.map=realLeather.softTrim;upper.bumpMap=null;upper.normalMap=realLeather.normal;upper.normalScale.set(.42,.42);upper.color.setHex(0xffffff);upper.envMapIntensity=.28;upper.emissiveIntensity=.12;upper.roughness=.78;}
  upper.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.78);\n#include <opaque_fragment>');};upper.customProgramCacheKey=()=> 'polo-neutral-charcoal-door-soft-plastic';
  const accent=new T.MeshStandardMaterial({color:0x292928,roughness:.72,envMapIntensity:.14,side:T.DoubleSide});
  const metal=new T.MeshStandardMaterial({color:0xa5a6a5,roughness:.28,metalness:.7,envMapIntensity:.45,side:T.DoubleSide});metal.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.70);\n#include <opaque_fragment>');};metal.customProgramCacheKey=()=>'polo-door-metal-neutral';
  const button=new T.MeshStandardMaterial({color:0x323435,roughness:.76,envMapIntensity:.08,side:T.DoubleSide});button.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.86);\n#include <opaque_fragment>');};button.customProgramCacheKey=()=> 'polo-neutral-door-controls';
  function stockX(y,z){return .666-.032*Math.exp(-Math.pow((y-.64)/.10,2))-.036*Math.exp(-Math.pow((y-.87)/.085,2))-.024*Math.exp(-Math.pow((y-.655)/.079,2)-Math.pow((z-.26)/.26,4))+.019*Math.pow((z-.27)/.57,2);}
  function add(n){n.receiveShadow=true;root.add(n);car.interior.push(n);return n;}
  const labelMap=canvasTexture(128,128,c=>{c.clearRect(0,0,128,128);c.strokeStyle='#c3c2b7';c.lineWidth=6;c.beginPath();c.moveTo(29,87);c.lineTo(38,41);c.lineTo(94,41);c.lineTo(101,87);c.closePath();c.stroke();});
  const labelMat=new T.MeshBasicMaterial({map:labelMap,transparent:true,depthWrite:false,side:T.DoubleSide});
  function rounded(w,h,r){const s=new T.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);s.closePath();return s;}
  for(const side of [-1,1]){
    for(const top of [false,true]){const p=[],uv=[],ix=[],ny=20,nz=36;for(let j=0;j<=nz;j++)for(let i=0;i<=ny;i++){const z=-.202+1.048*j/nz,border=.849+.010*(z-.05),sill=.974-.026*Math.pow((z-.29)/.56,2);const y=(top?border:.303)+(top?sill-border:border-.303)*i/ny;const x=side*stockX(y,z);p.push(x,y,z);uv.push(z*7,y*7);}for(let j=0;j<nz;j++)for(let i=0;i<ny;i++){const a=j*(ny+1)+i,b=a+ny+1;const y=(p[3*a+1]+p[3*(b+1)+1])*.5,z=(p[3*a+2]+p[3*(b+1)+2])*.5;if(top&&Math.pow((z-.405)/.053,6)+Math.pow((y-.889)/.019,6)<1)continue;ix.push(a,b,a+1,a+1,b,b+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const m=new T.Mesh(g,top?upper:beige);m.name='Polo Highline molded '+(top?'dark upper':'beige lower')+' door panel';// coarse shell still visible from exterior, do not hide with cabin detail
      root.add(m);m.receiveShadow=true;}
    for(const top of [false,true]){const p=[],uv=[],ix=[],ny=18,nz=30;for(let j=0;j<=nz;j++)for(let i=0;i<=ny;i++){const z=-1.227+.949*j/nz,border=.846+.008*(z+.70),sill=.974-.032*Math.pow((z+.72)/.51,2);const y=(top?border:.312)+(top?sill-border:border-.312)*i/ny;const x=side*(.675-.035*Math.exp(-Math.pow((y-.86)/.09,2))-.021*Math.exp(-Math.pow((y-.63)/.10,2))+.013*Math.pow((z+.75)/.50,2));p.push(x,y,z);uv.push(z*7,y*7);}for(let j=0;j<nz;j++)for(let i=0;i<ny;i++){const a=j*(ny+1)+i,b=a+ny+1;ix.push(a,b,a+1,a+1,b,b+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const m=new T.Mesh(g,top?upper:beige);m.name='Polo Highline molded rear door '+(top?'dark upper':'beige lower')+' trim';m.receiveShadow=true;root.add(m);}
    function yzpart(z,y,w,h,depth,r,mat,x){const g=new T.ExtrudeGeometry(rounded(w,h,r),{depth,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:3,curveSegments:8,steps:1}).rotateY(-side*Math.PI/2);const mesh=new T.Mesh(g,mat);mesh.position.set(side*x,y,z);return add(mesh);}
    // The true production chrome door latch sits inside a molded recess.
    // Keep the factory handle lever inside the original door-sill envelope.
    const handleX=stockX(.889,.405),outerHandle=rounded(.128,.057,.015),innerHandle=rounded(.098,.038,.012);outerHandle.holes.push(innerHandle);
    const rim=new T.Mesh(new T.ExtrudeGeometry(outerHandle,{depth:.006,bevelEnabled:true,bevelThickness:.0016,bevelSize:.0016,bevelSegments:3,curveSegments:16,steps:1}).rotateY(-side*Math.PI/2),accent);rim.name='Polo OEM recessed charcoal door latch surround';rim.position.set(side*(handleX+.004),.889,.405);add(rim);
    const cavityShape=rounded(.103,.041,.012),cavity=new T.Mesh(new T.ShapeGeometry(cavityShape,20).rotateY(-side*Math.PI/2),new T.MeshStandardMaterial({color:0x141718,roughness:.91,side:T.DoubleSide}));cavity.position.set(side*(handleX+.016),.889,.405);cavity.name='Polo true dark door latch pocket';add(cavity);
    const innerRing=rounded(.103,.041,.012);innerRing.holes.push(rounded(.094,.035,.010));const walls=new T.Mesh(new T.ExtrudeGeometry(innerRing,{depth:.017,bevelEnabled:false,curveSegments:16,steps:1}).rotateY(-side*Math.PI/2),accent);walls.position.set(side*(handleX+.016),.889,.405);walls.name='Polo recessed door latch pocket sidewalls';add(walls);
    const lever=new T.Shape();lever.moveTo(-.039,-.006);lever.quadraticCurveTo(-.044,-.001,-.036,.004);lever.lineTo(.025,.009);lever.quadraticCurveTo(.038,.008,.038,.001);lever.quadraticCurveTo(.035,-.009,.026,-.009);lever.lineTo(-.039,-.006);lever.closePath();
    const latch=new T.Mesh(new T.ExtrudeGeometry(lever,{depth:.006,bevelEnabled:true,bevelSize:.0018,bevelThickness:.0018,bevelSegments:3,steps:1,curveSegments:20}).rotateY(-side*Math.PI/2),metal);latch.name='Polo OEM curved metallic opening lever recessed in the door';latch.position.set(side*(handleX+.005),.889,.405);add(latch);
    // Contemporary LHD Highline uses a separate rounded dark lock/mirror
    // control cluster adjacent to the recessed driver's chrome latch.
    if(side===1){
      const y=.890,z=.518,x=stockX(y,z);
      const control=yzpart(z,y,.067,.048,.005,.010,accent,x+.001);control.name='Polo actual driver-side door lock and mirror control surround';
      const knobGeo=new T.CylinderGeometry(.0115,.0122,.009,48,2).rotateZ(Math.PI/2),kp=knobGeo.attributes.position;
      for(let i=0;i<kp.count;i++){const angle=Math.atan2(kp.getY(i),kp.getZ(i)),radius=Math.hypot(kp.getY(i),kp.getZ(i));if(radius>.009){const f=1+.032*Math.cos(angle*24);kp.setY(i,kp.getY(i)*f);kp.setZ(i,kp.getZ(i)*f);}}knobGeo.computeVertexNormals();
      const knob=new T.Mesh(knobGeo,button);knob.position.set(x-.009,y,z+.015);knob.name='Polo actual rotary mirror selector with ridged dark rim';add(knob);
      const slot=new T.Mesh(new T.BoxGeometry(.003,.014,.003),metal);slot.position.set(x-.014,y,z+.015);slot.rotation.x=.4;slot.name='Polo subtle mirror selector index';add(slot);
      const labels=canvasTexture(128,96,c=>{c.clearRect(0,0,128,96);c.fillStyle='#aaa9a4';c.textAlign='center';c.font='bold 16px Arial';c.fillText('L',29,19);c.fillText('0',64,13);c.fillText('R',99,19);});
      const face=new T.Mesh(new T.PlaneGeometry(.034,.031).rotateY(-Math.PI/2),new T.MeshBasicMaterial({map:labels,transparent:true,depthWrite:false,side:T.DoubleSide}));face.position.set(x-.006,y+.003,z+.015);face.name='Polo factory mirror selector L 0 R legends';add(face);
      for(const d of [-1,1]){const lock=yzpart(z-.018,y+d*.011,.018,.014,.004,.003,button,x-.005);lock.name='Polo actual central door locking rocker';}
      car.group.userData.poloDriverDoorControls={mirrorSelector:1,lockRockers:2};
    }

    // The long pull/armrest is a curved padded ledge, not a bulky door block.
    const grip=yzpart(.26,.645,.355,.050,.025,.020,beige,stockX(.645,.26)-.002);grip.name='Polo molded ivory padded door armrest';
    // Hollow physical grab pocket: the beige ledge has a real opening and the
    // black tray floor sits 12mm beneath it. Do not place a black block on top.
    const outer=rounded(.066,.285,.011),opening=rounded(.041,.213,.008);outer.holes.push(opening);
    const ledge=new T.Mesh(new T.ExtrudeGeometry(outer,{depth:.008,bevelEnabled:true,bevelThickness:.0018,bevelSize:.0018,steps:1,bevelSegments:3}).rotateX(-Math.PI/2),beige);ledge.position.set(side*.579,.682,.262);ledge.name='Polo molded door grip open beige surround';add(ledge);
    const pocketFloor=new T.Mesh(new T.ShapeGeometry(rounded(.041,.213,.008),24).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x171918,roughness:.93,side:T.DoubleSide}));pocketFloor.position.set(side*.579,.672,.262);pocketFloor.name='Polo recessed physical door grip dark floor';add(pocketFloor);
    const blackRim=rounded(.044,.217,.009);blackRim.holes.push(rounded(.037,.207,.007));const inner=new T.Mesh(new T.ExtrudeGeometry(blackRim,{depth:.012,bevelEnabled:false,steps:1,curveSegments:12}).rotateX(-Math.PI/2),accent);inner.position.set(side*.579,.672,.262);inner.name='Polo black recessed door grip interior walls';add(inner);
    yzpart(.12,.409,.41,.055,.006,.021,accent,stockX(.409,.12)-.002);
    yzpart(.12,.397,.39,.031,.008,.013,beige,stockX(.409,.12)-.009);
    // The 2009 photograph shows a fine perforated grille molded into the
    // lower front door trim, with a softly rectangular contour, not a speaker disk.
    const map=canvasTexture(256,256,c=>{c.fillStyle='#9a907e';c.fillRect(0,0,256,256);for(let y=4;y<256;y+=7)for(let x=4;x<256;x+=7){c.fillStyle='#4f4b42';c.beginPath();c.arc(x+(y%14===4?2.5:0),y,1.7,0,2*Math.PI);c.fill();}});const gg=new T.ShapeGeometry(rounded(.113,.137,.019),24);const p=gg.attributes.position,uv=gg.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/.113+.5,p.getY(i)/.137+.5);gg.rotateY(-side*Math.PI/2);const speakerMat=new T.MeshStandardMaterial({map,color:0xd0c5b1,roughness:.88,side:T.DoubleSide});speakerMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)))*vec3(1.16,1.04,.84);\n#include <opaque_fragment>');};speakerMat.customProgramCacheKey=()=> 'polo-ivory-speaker-grille';const grille=new T.Mesh(gg,speakerMat);grille.position.set(side*(stockX(.475,.51)-.004),.475,.51);grille.name='Polo front door fine perforated speaker grille';add(grille);
    // Rear door's reference photo has black diagonal grab strap and chrome latch.
    yzpart(-.393,.887,.100,.041,.013,.012,accent,.615);yzpart(-.389,.889,.070,.015,.006,.006,metal,.599);const rearGrip=yzpart(-.524,.728,.044,.239,.024,.017,accent,.628);rearGrip.rotation.x=side*.37;
    if(side===1){for(let i=0;i<2;i++)for(let j=0;j<2;j++){const x=.567+i*.017,z=.326+j*.028;const sw=new T.Mesh(new T.BoxGeometry(.014,.006,.028),button);sw.position.set(x,.686,z);add(sw);const lbl=new T.Mesh(new T.PlaneGeometry(.009,.015).rotateX(-Math.PI/2),labelMat);lbl.position.set(x,.690,z);add(lbl);}}
  }
}

// A cabin-only molded hatch header covers the inward-facing bare silver bar
// observed by real race-camera ray at [-.263, 1.337, -1.483] source metres.
// We project onto metal only, not the rear glass, and retain exterior paint.
export function fitRearHatchTrim(root,model,car,texture){
  root.updateWorldMatrix(true,true);const targets=[];root.traverse(n=>{if(!n.isMesh||n.material.name!=='Polo China 2009 OEM silver metallic'||!/^rollcage_01a-material\.?002/.test(n.name))return;n.geometry.computeBoundingBox();const b=n.geometry.boundingBox;if(b.min.z < -1.35&&b.max.y>1.25)targets.push(n);});
  const inv=root.matrixWorld.clone().invert(),ray=new T.Raycaster(),start=new T.Vector3(),direction=new T.Vector3(0,0,-1).transformDirection(root.matrixWorld);
  const mat=new T.MeshStandardMaterial({color:0x908a7d,roughness:.92,envMapIntensity:.08,emissive:0x756d5c,emissiveIntensity:.16,map:texture,bumpMap:texture,bumpScale:.0002,side:T.DoubleSide});
  const nx=64,ny=18,grid=[],pos=[],uv=[],ix=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const x=-.64+1.28*i/nx,y=1.27+.115*j/ny;start.set(x,y,-1.0).applyMatrix4(root.matrixWorld);ray.set(start,direction);const hit=ray.intersectObjects(targets,false).find(h=>{const p=h.point.clone().applyMatrix4(inv);return p.z< -1.35&&p.z> -1.70;});grid.push(hit?hit.point.clone().applyMatrix4(inv):null);}
  // Refer the trim to the measured shell rather than fitting each polygon.
  // Smooth only nearby samples on the same surface, preserving the glass opening.
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const q=grid[j*(nx+1)+i];if(!q){pos.push(0,0,0);uv.push(0,0);continue;}let z=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-2;dx<=2;dx++){if(i+dx<0||i+dx>nx||j+dy<0||j+dy>ny)continue;const v=grid[(j+dy)*(nx+1)+i+dx];if(v&&Math.abs(v.z-q.z)<.025){z+=v.z;n++;}}pos.push(q.x,q.y,Math.max(z/n,q.z)+.005);uv.push(q.x*4,q.y*4);}
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;const q=[grid[a],grid[a+1],grid[b],grid[b+1]];if(q.some(p=>!p)||Math.max(...q.map(p=>p.z))-Math.min(...q.map(p=>p.z))>.028)continue;ix.push(a,b,a+1,a+1,b,b+1);}
  if(ix.length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const cover=new T.Mesh(g,mat);cover.name='Polo molded interior rear hatch header';cover.receiveShadow=true;root.add(cover);car.interior.push(cover);}
}

// Keep the actual source floor shape, trace its connected main cabin shell and
// reassign only upward-facing footwell faces. Separate pedal components and
// rails are deliberately excluded. The scanned pile tile is a true 0.6m.
export function fitHighlineCarpet(model,maps){
  if(!maps)return 0;const mat=new T.MeshStandardMaterial({color:0xffffff,map:maps.diff,normalMap:maps.normal,roughnessMap:maps.rough,roughness:.96,metalness:0,envMapIntensity:.07,emissive:0x5b5245,emissiveIntensity:.07,side:T.DoubleSide});mat.normalScale.set(.48,.48);mat.name='Polo OEM gray-brown scanned short-pile footwell carpet';
  const targets=[];model.traverse(n=>{if(n.isMesh&&n.name.includes('rollcage_01b')&&n.material.name==='OEM charcoal textured plastic')targets.push(n);});let assigned=0;
  for(const n of targets){const g=n.geometry,p=g.attributes.position,normal=g.attributes.normal,ix=g.index;if(!ix||!normal)continue;const {find,bounds}=connectedMeshBounds(g);
    const floor=new Set(),mats=new Set(),rearMats=new Set();for(const [k,b] of bounds){const shell=b.min[0]<-.50&&b.max[0]>.50&&b.min[2]<-.70&&b.max[2]>.70&&b.min[1]<.28;const matLike=b.min[1]>.22&&b.max[1]<.28&&(b.max[0]-b.min[0])>.12&&(b.max[2]-b.min[2])>.12&&b.min[2]>.20&&b.max[2]<.59;const frontMat=(b.min[0]>.10||b.max[0]<-.10)&&(b.max[0]-b.min[0])>.43&&(b.max[0]-b.min[0])<.53&&b.min[1]>.23&&b.min[1]<.25&&b.max[1]>.29&&b.max[1]<.31&&b.min[2]>.28&&b.min[2]<.31&&b.max[2]>.98&&b.max[2]<1.03;const rearMat=(b.min[0]>.10||b.max[0]<-.10)&&(b.max[0]-b.min[0])>.45&&(b.max[0]-b.min[0])<.52&&b.min[1]>.25&&b.max[1]<.27&&b.min[2]>-.61&&b.min[2]<-.57&&b.max[2]>-.19&&b.max[2]<-.14;if(frontMat||rearMat)mats.add(k);if(rearMat)rearMats.add(k);if(shell||matLike)floor.add(k);}
    const keep=[],patch=[];for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),ids=[a,ix.getX(i+1),ix.getX(i+2)],avg=(at,f)=>ids.reduce((v,k)=>v+f.call(at,k),0)/3;const x=avg(p,p.getX),y=avg(p,p.getY),z=avg(p,p.getZ),ny=avg(normal,normal.getY);const isCarpet=mats.has(find(a))&&ny>.35||floor.has(find(a))&&Math.abs(x)<.68&&y>.16&&y<.42&&z>-.75&&z<.98&&ny>.25;(isCarpet?patch:keep).push(...ids);}
    if(!patch.length)continue;const copy=g.clone();copy.setIndex(patch);const cp=copy.attributes.position;for(const i of new Set(patch))if(rearMats.has(find(i)))cp.setY(i,cp.getY(i)+.006);cp.needsUpdate=true;const uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/.6;uv[i*2+1]=p.getZ(i)/.6;}copy.setAttribute('uv',new T.BufferAttribute(uv,2));const m=new T.Mesh(copy,mat);m.name='Polo physical carpet face patch';m.position.copy(n.position);m.quaternion.copy(n.quaternion);m.scale.copy(n.scale);m.receiveShadow=true;n.parent.add(m);n.geometry=g.clone();n.geometry.setIndex(keep);assigned+=patch.length/3;
  }return assigned;
}
