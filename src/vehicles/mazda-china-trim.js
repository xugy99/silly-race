import * as T from 'three';

// 07/08 FAW sedan uses the cast five-spoke 16-inch alloy shown in the period
// dealer photographs. This changes the rim only, not tire radius or suspension.
export function chinaAlloyWheel(side){
  const parts=[];
  function part(geometry,color){
    const g=geometry.index?geometry.toNonIndexed():geometry;
    parts.push({g,color:new T.Color(color)});
    if(g!==geometry)geometry.dispose();
  }
  const align=g=>g.rotateZ(-Math.PI/2*side);
  // Cast bead and barrel, a turned outer lip and the open interior.
  const profile=[[.196,-.086],[.211,-.086],[.216,-.080],[.216,.085],[.215,.095],
    [.208,.101],[.200,.098],[.193,.085],[.193,-.074],[.196,-.086]];
  part(align(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64)),0xc2c4c5);
  const rotor=align(new T.CylinderGeometry(.143,.143,.012,48));rotor.translate(side*.018,0,0);
  part(rotor,0x727578);
  const shape=new T.Shape();
  shape.moveTo(.042,-.020);shape.quadraticCurveTo(.079,-.026,.124,-.033);
  shape.lineTo(.194,-.032);shape.quadraticCurveTo(.200,0,.194,.032);
  shape.lineTo(.124,.033);shape.quadraticCurveTo(.079,.026,.042,.020);shape.closePath();
  for(let i=0;i<5;i++){
    const spoke=new T.ExtrudeGeometry(shape,{depth:.020,bevelEnabled:true,bevelThickness:.006,bevelSize:.004,bevelSegments:2,steps:1,curveSegments:5});
    spoke.rotateZ(i*Math.PI*2/5+Math.PI/2).rotateY(side*Math.PI/2);
    spoke.translate(side*.063,0,0);
    part(spoke,0xc5c7c8);
    const ridge=new T.Shape();
    ridge.moveTo(.054,-.007);ridge.lineTo(.181,-.012);ridge.lineTo(.193,0);ridge.lineTo(.181,.012);
    ridge.lineTo(.054,.007);ridge.closePath();
    const rib=new T.ExtrudeGeometry(ridge,{depth:.005,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:1,curveSegments:1,steps:1});
    rib.rotateZ(i*Math.PI*2/5+Math.PI/2).rotateY(side*Math.PI/2);rib.translate(side*.088,0,0);
    part(rib,0xd0d1d1);

  }
  const hub=align(new T.CylinderGeometry(.057,.067,.026,40));hub.translate(side*.083,0,0);part(hub,0xbec0c1);
  const cap=align(new T.CylinderGeometry(.031,.033,.007,32));cap.translate(side*.099,0,0);part(cap,0xa5a7a7);
  for(let i=0;i<5;i++){
    const a=(i+.5)*Math.PI*2/5,bolt=align(new T.CylinderGeometry(.008,.009,.010,6));
    bolt.translate(side*.100,.048*Math.cos(a),.048*Math.sin(a));part(bolt,0xb9bdc0);
  }
  const emblem=new T.TorusGeometry(.019,.0015,8,32).rotateY(Math.PI/2);emblem.translate(side*.103,0,0);part(emblem,0xe0e2e3);
  const wingPoints=[[-.016,.004],[0,-.006],[.016,.004]].map(([y,z])=>new T.Vector3(side*.103,z,y));
  part(new T.TubeGeometry(new T.CatmullRomCurve3(wingPoints),16,.0017,6,false),0xe3e4e5);
  const positions=[],normals=[],colors=[];
  for(const {g,color} of parts){
    const p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(color.r,color.g,color.b);
    }
    g.dispose();
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  result.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  result.computeBoundingSphere();
  return result;
}

export function cutOriginalRear(geometry){
  const attrs=Object.entries(geometry.attributes),data=Object.fromEntries(attrs.map(([name])=>[name,[]]));
  const get=(attr,i,k)=>k===0?attr.getX(i):k===1?attr.getY(i):k===2?attr.getZ(i):attr.getW(i);
  const count=geometry.attributes.position.count;
  for(const [name,attr] of attrs)for(let i=0;i<count;i++)for(let k=0;k<attr.itemSize;k++)data[name].push(get(attr,i,k));
  const p=()=>data.position;
  const xyz=i=>p().slice(i*3,i*3+3);
  let next=count;
  function intersection(a,b,t){
    for(const [name,attr] of attrs){
      const v=data[name],size=attr.itemSize;
      for(let k=0;k<size;k++)v.push(T.MathUtils.lerp(v[a*size+k],v[b*size+k],t));
      if(name==='normal'){
        const off=next*size,normal=new T.Vector3(v[off],v[off+1],v[off+2]).normalize();
        v[off]=normal.x;v[off+1]=normal.y;v[off+2]=normal.z;
      }
    }
    return next++;
  }
  // A convex cutting volume. Keep every polygon outside it, only discard its interior.
  const planes=[q=>q[0]+.79,q=>.79-q[0],q=>q[1]-.25,q=>.545-q[1],q=>q[2]-1.72];
  const ix=geometry.index,out=[];
  const add=poly=>{for(let i=2;i<poly.length;i++)out.push(poly[0],poly[i-1],poly[i]);};
  for(let i=0;i<ix.count;i+=3){
    let poly=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if(planes.some(fn=>poly.every(v=>fn(xyz(v))<0))){add(poly);continue;}
    for(const fn of planes){
      if(poly.length<3)break;
      const ins=[],outs=[];
      for(let k=0;k<poly.length;k++){
        const a=poly[k],b=poly[(k+1)%poly.length],fa=fn(xyz(a)),fb=fn(xyz(b));
        if(fa>=0)ins.push(a);else outs.push(a);
        if((fa>=0)!==(fb>=0)){
          const q=intersection(a,b,fa/(fa-fb));ins.push(q);outs.push(q);
        }
      }
      add(outs);poly=ins;
    }
  }
  const result=new T.BufferGeometry();
  for(const [name,attr] of attrs)result.setAttribute(name,new T.Float32BufferAttribute(data[name],attr.itemSize));
  result.setIndex(out);result.computeBoundingSphere();
  return result;
}

function addPiece(chassis,g,mat,name){
  const m=new T.Mesh(g,mat);m.name=name;m.castShadow=true;m.receiveShadow=true;m.layers.enable(6);chassis.add(m);return m;
}
export function chinaSideTrim(chassis,paint,reference){
  const body=new T.Mesh(reference,new T.MeshBasicMaterial({side:T.DoubleSide}));body.updateMatrixWorld(true);
  const ray=new T.Raycaster();
  const chrome=new T.MeshStandardMaterial({color:0xb9bec0,metalness:.55,roughness:.36,envMapIntensity:.45});
  const dark=new T.MeshStandardMaterial({color:0x38393b,roughness:.75});
  for(const side of [-1,1]){
    const direction=new T.Vector3(-side,0,0);
    function hit(y,z){ray.set(new T.Vector3(side*1.5,y,z),direction);return ray.intersectObject(body,false).find(k=>side*k.point.x>.67)?.point.x;}
    // A flush painted replacement for the US-market elongated side reflector.
    const pos=[],idx=[],nz=24,ny=5;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nz;i++){
      const z=T.MathUtils.lerp(-1.992,-1.798,i/nz),y=T.MathUtils.lerp(.534,.609,j/ny);
      const low=hit(.530,z),high=hit(.613,z);
      const sampled=low!=null&&high!=null?T.MathUtils.lerp(low,high,(y-.530)/.083):side*T.MathUtils.lerp(.793,.834,i/nz);
      pos.push(sampled+side*.0015,y,z);
    }
    for(let j=0;j<ny;j++)for(let i=0;i<nz;i++){
      const a=j*(nz+1)+i,b=a+1,c=a+nz+1,d=c+1;
      if(side>0)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c);
    }
    const patch=new T.BufferGeometry();patch.setAttribute('position',new T.Float32BufferAttribute(pos,3));patch.setIndex(idx);patch.computeVertexNormals();
    addPiece(chassis,patch,paint,'FAW flush painted front fender panel');
    for(const [from,to] of [[-.76,.14],[.17,1.02]]){
      const points=[];
      for(let i=0;i<=20;i++){
        const z=T.MathUtils.lerp(from,to,i/20),y=.570+.013*(z+.76)/1.78;
        const x=hit(y,z);if(x!=null)points.push(new T.Vector3(side*Math.min(Math.abs(x)+.004,.881),y,z));
      }
      if(points.length<3)continue;
      const curve=new T.CatmullRomCurve3(points);
      addPiece(chassis,new T.TubeGeometry(curve,32,.007,8,false),dark,'FAW door protection molding');
      const edge=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(side*Math.min(Math.abs(p.x)+.004,.886),p.y+.005,p.z)));
      addPiece(chassis,new T.TubeGeometry(edge,32,.0026,6,false),chrome,'FAW door molding silver accent');
    }
  }
  body.material.dispose();
}
const rearCross=[2.333,2.333,2.328,2.320,2.310,2.290,2.260,2.230,2.20,2.14,1.94];
function rearZ(x,y){
  const u=T.MathUtils.clamp(Math.abs(x)/.08,0,9.99999),i=Math.floor(u);
  const z=T.MathUtils.lerp(rearCross[i],rearCross[i+1],u-i);
  return z-.075*(1-T.MathUtils.smoothstep(y,.25,.49));
}
const rearDepthCache=new Map(),rearNormalCache=new Map();
export function chinaRearFascia(chassis,paint,reference){
  const geo=reference.clone(),rp=geo.attributes.position,ri=geo.index,indices=[];
  for(let i=0;i<ri.count;i+=3){const a=ri.getX(i),b=ri.getX(i+1),c=ri.getX(i+2);
    if([a,b,c].every(k=>rp.getZ(k)>1.65&&rp.getY(k)<.60))indices.push(a,b,c);}
  geo.setIndex(indices);
  const body=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));body.updateMatrixWorld(true);
  const ray=new T.Raycaster(),direction=new T.Vector3(0,0,-1);
  function depth(x,y){
    const z=rearZ(x,y),edge=Math.max(T.MathUtils.smoothstep(Math.abs(x),.755,.79),T.MathUtils.smoothstep(y,.472,.545));
    if(!edge)return z;
    const k=reference.attributes.position.count+':'+x.toFixed(4)+':'+y.toFixed(4);
    if(rearDepthCache.has(k))return rearDepthCache.get(k);
    ray.set(new T.Vector3(x,y,3),direction);
    const hit=ray.intersectObject(body,false).find(h=>h.point.z>1.7);
    const value=hit?T.MathUtils.lerp(z,hit.point.z,edge):z;
    if(hit)rearNormalCache.set(k,(hit.normal??hit.face.normal).clone());rearDepthCache.set(k,value);return value;
  }
  const bumperPos=[],bumperIdx=[],nx=128,ny=26;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const x=T.MathUtils.lerp(-.79,.79,i/nx);
    const lower=.305+.032*(1-Math.pow(Math.abs(x)/.79,2))+.012*Math.exp(-((Math.abs(x)-.485)**2)/.005);
    const y=T.MathUtils.lerp(lower,.551,j/ny);
    bumperPos.push(x,y,depth(x,y)+.0015);
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;bumperIdx.push(a,b,c,b,d,c);
  }
  const bumper=new T.BufferGeometry();bumper.setAttribute('position',new T.Float32BufferAttribute(bumperPos,3));
  bumper.setIndex(bumperIdx);bumper.computeVertexNormals();
  const bp=bumper.attributes.position,bn=bumper.attributes.normal,vec=new T.Vector3();
  for(let i=0;i<bp.count;i++){
    const x=bp.getX(i),y=bp.getY(i),k=reference.attributes.position.count+':'+x.toFixed(4)+':'+y.toFixed(4);
    const normal=rearNormalCache.get(k);if(!normal)continue;
    const blend=Math.max(T.MathUtils.smoothstep(Math.abs(x),.755,.79),T.MathUtils.smoothstep(y,.472,.545));
    vec.fromBufferAttribute(bn,i).lerp(normal,blend).normalize();bn.setXYZ(i,vec.x,vec.y,vec.z);
  }
  bn.needsUpdate=true;
  addPiece(chassis,bumper,paint,'FAW sedan smooth rear bumper');
  const exhaustSteel=new T.MeshStandardMaterial({color:0xc3c5c5,metalness:.82,roughness:.28,envMapIntensity:.66});
  const pipeBore=new T.MeshStandardMaterial({color:0x151719,metalness:.10,roughness:.82});
  for(const side of [-1,1]){
    const tube=new T.LatheGeometry([[.038,-.115],[.050,-.115],[.050,.040],[.048,.048],
      [.042,.048],[.038,.040],[.038,-.115]].map(p=>new T.Vector2(...p)),48).rotateX(Math.PI/2);
    tube.scale(1.21,.82,1);tube.translate(side*.485,.314,2.223);
    addPiece(chassis,tube,exhaustSteel,'FAW chrome oval exhaust outlet');
    const inner=new T.CylinderGeometry(.037,.037,.006,40).rotateX(Math.PI/2);
    inner.scale(1.21,.82,1);inner.translate(side*.485,.314,2.141);
    addPiece(chassis,inner,pipeBore,'FAW dark exhaust interior');
  }
  const red=new T.MeshPhysicalMaterial({color:0x971319,metalness:.10,roughness:.31,clearcoat:.64,clearcoatRoughness:.22,envMapIntensity:.40});
  for(const side of [-1,1]){
    const cx=side*.607,cy=.389,w=.204,h=.028;
    const pos=[],ind=[],nx=48,ny=8;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const y=cy+h*(j/ny-.5),r=.011;
      const inset=r-Math.sqrt(Math.max(0,r*r-Math.max(0,Math.abs(y-cy)-(h/2-r))**2));
      const x=cx+T.MathUtils.lerp(-w/2+inset,w/2-inset,i/nx);
      pos.push(x,y,depth(x,y)+.010);
    }
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;ind.push(a,b,c,b,d,c);
    }
    const reflector=new T.BufferGeometry();reflector.setAttribute('position',new T.Float32BufferAttribute(pos,3));reflector.setIndex(ind);reflector.computeVertexNormals();
    addPiece(chassis,reflector,red,'FAW low rear reflector');
  }
  body.material.dispose();geo.dispose();
}
