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

// Sections run from cuff to knuckles. The fingers wrap behind the grip.
export function glove(wheel,side,fabric,trim,thread) {
  const hand=new T.Group();
  hand.scale.x=side;
  const sections=[
    [162,-73,65,34,25],[160,-63,60,34,25],[157,-43,49,31,23],
    [156,-28,41,35,24],[155,-5,30,36,24],[154,16,23,35,23],
    [153,26,17,32,20],[152,31,11,27,12],[152,32,7,20,7]
  ];
  const position=[],uv=[],indices=[];
  for(const [i,[x,y,z,rx,rz]] of sections.entries())for(let j=0;j<=32;j++){
    const a=2*Math.PI*j/32;
    position.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a));
    uv.push(j/32,i/8);
    const k=i*33+j;
    if(i&&j)indices.push(k-34,k-33,k,k-34,k,k-1);
  }
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(position,3));
  skin.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  skin.setIndex(indices);skin.computeVertexNormals();
  part(hand,skin,fabric);
  // Suede reinforcement on the outside of the palm.
  const patch=part(hand,new T.SphereGeometry(1,20,16),trim,182,-12,35);
  patch.scale.set(9,38,15);
  patch.rotation.x=-.42;
  for(const offset of [-.63,.67]) {
    const seam=sections.map(([x,y,z,rx,rz])=>[x+rx*Math.sin(offset),y,z+rz*Math.cos(offset)]);
    tube(hand,seam,1.1,trim);
  }
  const fingers=[];
  for(let j=0;j<4;j++){
    const y=22-19*j;
    const finger=tube(hand,[[166,y-9,29],[175,y,11],[171,y+3,-7],[151,y+5,-17],[138,y+5,-11]],10,j===0?fabric:trim);
    if(j<2){
      finger.geometry.translate(-166,9-y,-29);
      finger.position.set(166,y-9,29);
      fingers.push(finger);
    }
  }
  tube(hand,[[146,-27,43],[133,-15,36],[125,5,29],[118,19,23],[117,28,15]],14,fabric);
  const thumb=part(hand,new T.SphereGeometry(14,16,12),fabric,117,28,15);
  thumb.scale.set(.98,1,.96);
  tube(hand,[[131,-14,49],[119,7,41],[113,20,34]],1.25,trim);
  tube(hand,[[142,0,51],[154,-7,55],[168,0,49]],2,thread);
  tube(hand,[[142,-7,54],[154,-14,58],[168,-7,52]],1.7,thread);
  const cuff=part(hand,new T.CylinderGeometry(34,38,25,32),trim,162,-64,61);
  cuff.rotation.x=-.48;
  part(cuff,new T.CylinderGeometry(36,36,4,32),fabric,0,7,0);
  // Pivot at the grip. The cuff and forearm follow the wrist as it flexes.
  const grip=new T.Group();
  grip.name=side>0?'Right glove':'Left glove';
  grip.position.set(150*side,0,0);
  wheel.add(grip);grip.add(hand);hand.position.x=-150*side;
  const wrist=new T.Vector3(12*side,-67,62);
  return {grip,wrist,fingers};
}
