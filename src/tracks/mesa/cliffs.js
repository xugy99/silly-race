import * as T from 'three';
import { seeded } from '../../shared/art.js';
import { stoneMaterial } from './surface.js';

const tau=Math.PI*2;
const wallColumns=coarse=>coarse?36:96;
const {lerp,smoothstep}=T.MathUtils;

// Each wall follows a fractured footprint. Hard beds stand proud of softer
// layers. The same joints run up through several beds before changing course.
function outcrop(random,radius,height,depth,far){
  const cols=wallColumns(far);
  const rings=[],positions=[],uv=[],colors=[];
  const toe=Math.min(height*.28,radius*.29);
  const joints=Array.from({length:15},()=>[random(),.002+.016*random(),.04+.17*random()]);
  const seams=Array.from({length:4},()=>random()*tau);
  const noise=(a,y)=>.073*Math.sin(a*4+seams[0]+y)+.046*Math.sin(a*9+seams[1]-y*.71)
    +.025*Math.sin(a*19+seams[2]+y*3)+.011*Math.sin(a*37+seams[3]+y*9);
  const cliff=.34+random()*.24;
  const lean=random()*.12-.06;
  const exponent=3+random()*5;
  const phase=random()*tau;
  rings.push([-2,1,.49],[toe*.15,.86,.72],[toe*.49,.69,.85],[toe,cliff+.07,.76]);
  let y=toe;
  while(y<height-1){
    const top=Math.min(height,y+1.4+random()*6.7);
    const r=cliff+random()*.027-.047*y/height;
    const shade=.59+random()*.52;
    rings.push([y+.13,r-.003,shade*.61],[y+.38,r,shade*.85],
      [lerp(y,top,.75),r+.002,shade],[top,r+.005,shade*1.08]);
    y=top;
  }
  rings.push([y+.2,cliff-.07,.93],[y+.4,0,.94]);
  const repeat=Math.max(2,Math.round(radius*tau*cliff/11));
  for(const [j,[h,scale,shade]] of rings.entries()){
    const t=h/height,apron=1-smoothstep(h,0,toe);
    for(let i=0;i<=cols;i++){
      const u=(i%cols)/cols,a=tau*u,dx=Math.cos(a),dz=Math.sin(a);
      const corner=(Math.abs(dx)**exponent+Math.abs(dz)**exponent)**(-1/exponent);
      let crack=0;
      for(const [point,w,d] of joints){
        const distance=Math.abs(u-point+.003*Math.sin(t*9+point*37));
        crack+=d*Math.exp(-(Math.min(distance,1-distance)**2)/(w*w));
      }
      const rough=noise(a,t);
      const indent=Math.min(.29,crack);
      const erosion=(rough*.74-indent)*(1-.58*apron);
      const chip=.009*Math.sin(37*a+j*.48)+.008*Math.sin(20*a+j*.9);
      const ledge=.027*Math.floor(Math.sin(7*a+.038*j+phase)+.6*Math.sin(16*a+phase));
      const step=Math.floor(1.67*Math.sin(5*a+phase)+.75*Math.sin(11*a+phase));
      const relief=t*(.017*Math.sin(a*3+phase)+.009*Math.sin(a*11)+.013*step*smoothstep(t,.6,1));
      const offset=erosion+(chip+ledge)*Math.min(1,40/radius);
      const r=scale?T.MathUtils.clamp(scale*lerp(corner,1,apron)+offset,.08,1.11):0;
      const level=h+height*relief*(scale?1:0)+.32*Math.sin(13*a+2*t)*r;
      positions.push(radius*(dx*r+lean*t),level,radius*dz*r*depth);
      uv.push(i/cols*repeat+.07*Math.sin(3*a+t),level/10+.07*Math.cos(4*a));
      const ao=Math.max(.19,1-3.3*indent+rough*1.52+chip*7+ledge*2);
      const tint=shade*ao*(.89+.12*Math.sin(a*21+phase+t)+.06*Math.cos(j+a*13));
      colors.push(tint,tint*(.86+.16*shade),tint*(.84+.16*shade));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const indices=[];
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<cols;i++){
    const a=j*(cols+1)+i,b=a+cols+1;
    indices.push(a,b,a+1,b,b+1,a+1);
  }
  g.setIndex(indices);g.computeVertexNormals();
  // Weld the lighting across the texture seam.
  const normal=g.attributes.normal;
  for(let j=0;j<rings.length;j++){
    const a=j*(cols+1),b=a+cols;
    const n=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,n.x,n.y,n.z);normal.setXYZ(b,n.x,n.y,n.z);
  }
  return g;
}

// Distant escarpments are wide, stepped ridgelines with gullies cut
// through their slopes. Keep the ring closed even behind the start.
function rim(scene,material,low){
  const count=low?540:1080,rows=16;
  const p=[],uv=[],color=[],index=[];
  for(let i=0;i<=count;i++){
    const a=tau*(i%count)/count;
    const relief=Math.sin(9*a)+.47*Math.sin(22*a)+.19*Math.sin(58*a);
    const h=115+26*relief+7*Math.floor(relief*2);
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      const wash=Math.sin(51*a+3*t)+.64*Math.sin(111*a-2*t)+.27*Math.cos(291*a+t);
      const r=854+184*t+11*wash+64*Math.cos(6*a)+6*Math.sin(t*17);
      p.push(370+r*Math.cos(a),-8+h*t+4*wash,-120+r*Math.sin(a));
      uv.push(200*i/count,t*7);
      const c=.37+.12*wash+.075*Math.sin(j*2)+.06*Math.cos(617*a+t*29);
      color.push(c,c*1.28,c*1.62);
      if(i<count&&j<rows){
        const k=i*(rows+1)+j;
        index.push(k,k+rows+1,k+1,k+1,k+rows+1,k+rows+2);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(index);g.computeVertexNormals();
  scene.add(new T.Mesh(g,material));
}

export function buildCliffs(scene,track,low,rocks){
  const random=seeded(610);
  const wall=stoneMaterial('cliff',0xcf9986);
  // The distant skyline needs silhouettes and large changes in light.
  // Skip per-pixel normal and environment samples on these faces.
  const distant=new T.MeshLambertMaterial({map:wall.map,color:wall.color,vertexColors:true});
  rim(scene,distant,low);
  const sites=[],debris=seeded(1903);
  function place(x,z,r,h,depth,far=false){
    if(!track.farFromTrack(x,z,12+r*1.19))return;
    if(sites.some(s=>Math.hypot(x-s.x,z-s.z)<.65*(r+s.r)))return;
    sites.push({x,z,r});
    const mesh=new T.Mesh(outcrop(random,r,h,depth,far||low),far?distant:wall);
    mesh.position.set(x,0,z);
    mesh.rotation.y=random()*tau;
    mesh.castShadow=mesh.receiveShadow=!far;
    scene.add(mesh);
    if(far)return;
    // Sample the actual triangles of the three lowest bands. A loose
    // block always intersects the slope, even in a deeply cut gully.
    const {attributes,index}=mesh.geometry;
    const cols=wallColumns(low);
    const p=new T.Vector3(),v=new T.Vector3();
    mesh.updateMatrix();
    for(let i=0;i<(low?68:206);i++){
      const k=3*Math.floor(debris()*cols*6);
      const a=debris(),b=(1-a)*debris();
      p.set(0,0,0);
      for(const [j,w] of [a,b,1-a-b].entries()){
        p.addScaledVector(v.fromBufferAttribute(attributes.position,index.getX(k+j)),w);
      }
      p.applyMatrix4(mesh.matrix);
      const size=r*(.013+.094*debris()**3);
      if(!track.farFromTrack(p.x,p.z,10+size*1.6))continue;
      rocks.push([p.x,p.y,p.z,size,size*(.55+debris()),size*.82,debris()*tau,0xffd4b0]);
    }
  }
  // Broad gateway, thin butte at the first right, then the paired
  // walls around the second crest. Leave the infield basin open.
  for(const site of [
    [-78,-77,53,45,.86],[77,-133,52,49,.92],[-52,-294,32,59,.8],
    [57,-423,66,55,.8],[205,-469,71,49,.65],[148,-244,54,48,.73],
    [605,-611,49,78,.87],[644,-464,44,61,.96],[717,-543,47,64,.8],
    [828,-382,44,75,.86],[413,-81,50,47,.84],[567,147,68,66,.75],
    [322,256,51,64,.72],[66,45,40,62,.91]
  ])place(...site);
  const layout=seeded(421);
  for(let i=0;i<track.N;i+=16){
    const side=layout()<.5?-1:1;
    const r=21+layout()*36;
    const open=i>312&&i<450;
    const p=track.pos[i].clone().addScaledVector(track.right[i],side*(r*1.3+(open?116:23)+layout()*83));
    place(p.x,p.z,r,11+layout()*42,.63+layout()*.37);
  }
  for(let i=0;i<58;i++){
    const a=tau*i/58,d=580+layout()*210;
    place(370+Math.cos(a)*d,-120+Math.sin(a)*d,66+layout()*83,34+layout()*56,.8,true);
  }
}
