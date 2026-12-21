import * as T from 'three';
import { scatter } from '../shared/art.js';

// Keep beams, posts and rail fittings in small spatial batches so the
// shadow camera and mirror can discard whole sections.
export function structures(scene,material){
  const lamps=[];
  const batches=new Map(),box=new T.BoxGeometry(),axis=new T.Vector3(0,0,1);
  const metal=material??new T.MeshStandardMaterial({roughness:.51,metalness:.34,envMapIntensity:.62});
  function add(p,w,h,l,c,rotation){
    const region=Math.floor(p.x/120)+','+Math.floor(p.z/120);
    if(!batches.has(region))batches.set(region,[]);
    const q=typeof rotation==='number'?new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),rotation):rotation;
    batches.get(region).push([new T.Matrix4().compose(p,q,new T.Vector3(w,h,l)),c]);
  }
  return {
    block(p,w,h,l,c,yaw=0){add(p,w,h,l,c,yaw);},
    lamp(p,w,h,l,yaw=0,strength=1,color=0xffa34a){
      lamps.push([p.x,p.y,p.z,w,h,l,yaw,new T.Color(color).multiplyScalar(strength*2.3)]);
    },
    beam(a,b,w,h,c){
      const delta=b.clone().sub(a);
      // Keep beams level in cross section on sloped and curved spans.
      const matrix=new T.Matrix4().lookAt(b,a,T.Object3D.DEFAULT_UP);
      const q=delta.x||delta.z?new T.Quaternion().setFromRotationMatrix(matrix):
        new T.Quaternion().setFromUnitVectors(axis,delta.clone().normalize());
      add(a.clone().lerp(b,.5),w,h,delta.length()+.008,c,q);
    },
    flush(){
      scatter(scene,box,new T.MeshBasicMaterial(),lamps,false);
      for(const parts of batches.values()){
        const mesh=new T.InstancedMesh(box,metal,parts.length);
        parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c));});
        mesh.castShadow=mesh.receiveShadow=true;
        scene.add(mesh);
      }
    }
  };
}

// The foundations step into the bank. The local +Z axis points downhill
// towards the bridge or the nearest bend.
export function timberCabins(cabins,{block,beam,lamp},winter=false){
  const wood=0x703e26,cedar=0xa15029,fascia=0xe0b074,iron=0x21252b;
  for(const [i,{x,y,z,heading}] of cabins.entries()){
    const c=Math.cos(heading),s=Math.sin(heading);
    const at=(a,b,d)=>new T.Vector3(x+c*a+s*d,y+b,z+c*d-s*a);
    const box=(a,b,d,w,h,l,col)=>block(at(a,b,d),w,h,l,col,heading);
    const bar=(a,b,w,h,col)=>beam(at(...a),at(...b),w,h,col);
    const wall=winter?[wood,cedar,0x755549,0x643d2e,0xab613a][i%5]:i%2?wood:cedar;
    box(0,-.91,0,9,2.25,6.83,0x4b4742);
    box(0,2.06,0,9,3.8,7,wall);
    box(0,4,0,9.5,.23,7.6,iron);
    for(let r=0;r<15;r++){
      box(0,4.17+r*.2,0,8.94-r*.583,.214,7,wall);
      box(0,.31+r*.248,3.53,9,.035,.057,wood);
    }
    for(const side of [-1,1]){
      bar([0,7.34,0],[5.56*side,3.69,0],8.7,.32,i%2?0x562c26:0x292d31);
      if(winter){
        bar([0,7.68,0],[5.61*side,4.01,0],8.92,.43,0xe2effa);
        box(side*2.75,1.17,3.78,2.9,.14,.37,0xc6daef);
        box(side*4.59,1.05,0,.44,.16,3.5,0xdceaf8);
        box(side*4.61,2,0,.095,.085,3.28,iron);
        for(const d of [-1,1])box(side*4.56,2,1.94*d,.18,2.06,.48,i%3?0x315158:0x88372b);
        for(const x of [1.15,4.32])box(side*x,2.2,3.62,.51,2.2,.13,0x88372b);
      }
      bar([0,7.34,4.36],[5.56*side,3.69,4.36],.18,.25,fascia);
      box(side*4.4,2.1,3.56,.25,4,.18,wood);
      box(side*4.3,1,4.24,.18,5.3,.18,wood);
      box(side*4.51,2,0,.12,1.95,3.3,iron);
      for(const j of [-1,1])lamp(at(side*4.59,2,j*.79),.05,1.65,1.4,heading,.85);
      box(side*2.75,2.17,3.58,2.67,2.3,.18,iron);
      for(const j of [-1,1])for(const k of [-1,1]){
        lamp(at(side*2.75+j*.59,2.16+k*.48,3.69),1.09,.89,.05,heading,.82+.32*k);
      }
      box(side*2.75,1.03,3.71,2.89,.16,.34,fascia);
      box(side*2.83,1.38,5.56,3.36,.1,.13,wood);
      for(let k=0;k<7;k++)box(side*(1.24+.51*k),.88,5.56,.091,1,.094,wood);
      box(side*2.9,-.69,5.49,.22,2.3,.24,wood);
      for(const a of [4.18,-3.98])bar([0,7.17,a],[4.67*side,3.95,a],.16,.23,wood);
      lamp(at(side*.54,5.03,3.57),.9,1.42,.065,heading,1.45);
    }
    box(0,1.63,3.57,1.62,2.92,.16,0x362720);
    lamp(at(0,2.13,3.67),1.18,1.16,.05,heading,1.35);
    box(0,.26,4.58,9.66,.28,2.72,wood);
    for(let r=0;r<4;r++)box(0,.2-r*.22,6+.35*r,2.28,.23,.38,wood);
    box(2.64,6.32,-1.63,.86,3.66,.88,0x51443d);
    box(2.64,8.25,-1.63,1.1,.19,1.08,iron);
  }
}
