import * as T from 'three';

// Build in millimetres, then mount the whole assembly on the sprung tub.
export function part(parent,geometry,material,x=0,y=0,z=0) {
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
export function surface(color,roughness=.55,metalness=.12,map=null) {
  return new T.MeshStandardMaterial({color,roughness,metalness,map,envMapIntensity:.52});
}
export function canvas(width,height) {
  const image=document.createElement('canvas');
  image.width=width;image.height=height;
  const map=new T.CanvasTexture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const ctx=image.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';
  return {map,ctx};
}

export function tube(parent,points,radius,mat) {
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return part(parent,new T.TubeGeometry(path,20,radius,10),mat);
}

// Sections from the forearm to the first knuckle. Offsets are relative
// to the centre of the rim or lever, in the same mm as the driver rig.
function gauntlet(){
  const rows=[
    [45,-94,79,45,35],[39,-78,70,44,33],[31,-63,59,43,32],
    [25,-54,53,42,29],[21,-47,48,40,28],[17,-39,43,38,26],
    [12,-32,38,38,28],[10,-20,33,40,27],[9,-8,29,41,26],
    [8,7,24,42,25],[7,20,20,42,23],[4,34,15,40,21],
    [1,46,10,37,17],[0,53,5,33,13],[0,56,3,24,8],[0,57,2,5,3]
  ];
  const points=rows.map(row=>new T.Vector3(...row.slice(0,3)));
  const centers=new T.CatmullRomCurve3(points);
  const radii=new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(row[3],row[4],0)));
  const pos=[],uv=[],indices=[],color=[],columns=56;
  for(let i=0;i<=72;i++){
    const {x,y,z}=centers.getPoint(i/72);
    const size=radii.getPoint(i/72);
    for(let j=0;j<=columns;j++){
      const u=j/columns,a=2*Math.PI*(u-.5);
      const t=y+4.5*Math.sin(a*2.4)+2*Math.cos(a*4+y*.08);
      const fold=Math.sin(t*.39)*Math.exp(-(((t+41)/20)**2))*3.2
        +2*Math.sin(t*.49)*Math.exp(-(((t-20)/13)**2))
        +.57*Math.sin(a*11+y*.14)+.31*Math.sin(19*a-1.1*y);
      const sx=Math.sin(a),sz=Math.cos(a);
      pos.push(x+(size.x+fold)*sx,y+sx*2.5,z+(size.y+fold)*sz);
      uv.push(u,1-(342-4*y)/768);
      const crease=Math.exp(-(((t+36)/3.5)**2))*.45;
      const shade=(.72+.28*sz)*(.96+.1*fold-crease);
      color.push(shade,shade,shade);
      const k=i*(columns+1)+j;
      if(i&&j)indices.push(k-columns-2,k-columns-1,k,k-columns-2,k,k-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.computeVertexNormals();
  return g;
}

// The thumb narrows at the joint and bends around the inner edge of the
// wheel. Taper the end into the suede grip rather than capping a cylinder.
function thumb(hand,m,mat){
  const path=new T.CatmullRomCurve3([
    [-5,-24,32],[-20,-6,30],[-32,17,24],[-41,37,18],[-42,52,10],[-37,59,0],[-32,57,-8]
  ].map(p=>new T.Vector3(...p)));
  const geometry=new T.TubeGeometry(path,36,1,20);
  const {position,uv}=geometry.attributes;
  const v=new T.Vector3(),center=new T.Vector3();
  const color=[];
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),a=uv.getY(i);
    if(i%21===0)path.getPointAt(u,center);
    const joint=Math.exp(-(((u-.6)/.046)**2));
    const tip=T.MathUtils.smoothstep(u,.74,1);
    const radius=(14+7*(1-u)**3-.9*joint+Math.sin(u*51+3*a)*.5)*(1-tip);
    v.fromBufferAttribute(position,i).sub(center).multiplyScalar(radius).add(center);
    position.setXYZ(i,v.x,v.y,v.z);uv.setXY(i,u*1.6,a);
    const shade=(.98-.3*joint)*(1-.9*T.MathUtils.smoothstep(u,.62,.77));
    color.push(shade,shade,shade);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.computeVertexNormals();
  mat.vertexColors=true;
  const pad=part(hand,geometry,mat);
  const seam=tube(hand,[[-18,-7,48],[-33,12,40],[-45,32,31],[-51,47,23],[-50,54,17]],.8,m.trim);
  return [pad,seam];
}

export function glove(parent,side,m,back,thumbMaterial){
  const grip=new T.Group(),hand=new T.Group();
  grip.name=side>0?'Right glove':'Left glove';
  parent.add(grip);grip.add(hand);hand.scale.x=side;
  back.vertexColors=true;
  const skin=part(hand,gauntlet(),back);
  const fingers=[];
  for(let j=0;j<4;j++){
    const y=48-j*21;
    const finger=tube(hand,[[21,y-6,22],[30,y,11],[25,y,-12],[6,y+1,-25],[-15,y+1,-17],[-21,y,-6]],10.7,j?m.trim:m.cloth);
    finger.geometry.translate(-21,6-y,-22);
    finger.position.set(21,y-6,22);
    fingers.push(finger);
  }
  const thumbParts=thumb(hand,m,thumbMaterial);
  tube(hand,[[43,-13,24],[46,1,13],[42,15,8],[37,32,6]],6,m.trim);
  const binding=part(hand,new T.CylinderGeometry(43,44,9,44),m.trim,39,-80,71);
  binding.rotation.set(-.51,0,.34);
  binding.scale.z=.86;
  const seam=new T.CylinderGeometry(55,35,1,40,36);
  const {position,uv}=seam.attributes;
  for(let i=0;i<position.count;i++){
    const x=uv.getX(i),y=uv.getY(i);
    const fold=1+.045*Math.sin(y*43+x*13)*Math.sin(y*16+x*6.28)+.018*Math.cos(70*y+25*x);
    position.setX(i,position.getX(i)*fold);position.setZ(i,position.getZ(i)*fold);
    uv.setXY(i,x*3.6,y*3.1);
  }
  seam.computeVertexNormals();
  const sleeve=part(parent,seam,m.cloth);
  return {grip,sleeve,fingers,skin,thumbParts,wrist:new T.Vector3(side*39,-79,70)};
}
