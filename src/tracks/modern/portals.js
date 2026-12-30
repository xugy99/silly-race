import * as T from 'three';
import {canvasTexture} from '../../shared/textures.js';

// Section through the portal, in metres. Sweep each folded steel member
// along the profile rather than placing a sign between two vertical poles.
export function rail(path,thickness,depth){
  const positions=[],indices=[];
  path.forEach(([x,y],i)=>{
    const [a,b]=path[Math.max(0,i-1)],[c,d]=path[Math.min(i+1,path.length-1)];
    const k=thickness*.5/Math.hypot(c-a,d-b);
    for(const [side,z] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
      positions.push(x+(b-d)*k*side,y+(c-a)*k*side,z*depth*.5);
    }
    if(i)for(let j=0;j<4;j++){
      const p=4*i+j,q=4*i+(j+1)%4;
      indices.push(p-4,q-4,p,p,q-4,q);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  const result=g.toNonIndexed();result.computeVertexNormals();g.dispose();
  return result;
}

function fascia(key,label,accent){
  return canvasTexture(1024,144,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#344568');gradient.addColorStop(.6,'#101934');gradient.addColorStop(1,'#172850');
    c.fillStyle=gradient;c.fillRect(0,0,w,h);
    if(key==='orbit'){
      c.fillStyle='#f9f6ea';c.textAlign='center';
      c.font='italic 1000 99px sans-serif';c.fillText(label.toUpperCase(),562,110,608);
      c.strokeStyle=c.fillStyle;c.lineWidth=6;
      c.beginPath();c.ellipse(176,70,43,43,0,0,Math.PI*2);c.stroke();
      c.beginPath();c.ellipse(176,70,79,14,-.54,0,2*Math.PI);c.stroke();
      c.fillStyle='#ff3943';
      for(let i=0;i<3;i++)for(let j=0;j<4;j++)if((i+j)%2)c.fillRect(886+33*i,6+33*j,33,33);
      return;
    }
    c.save();c.transform(1,0,-.43,1,32,0);
    c.fillStyle=key==='cape'?'#1344b6':'#da1032';c.fillRect(129,9,401,126);
    for(let j=0;j<3;j++){
      c.fillStyle=j===0?'#ffffff':'#'+accent.toString(16).padStart(6,'0');
      c.fillRect(46+25*j,31,15,82);
    }
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)if((i+j)%2)c.fillRect(886+28*i,32+j*28,28,28);
    c.restore();
    c.fillStyle='#ffffff';c.textAlign='center';
    c.font='italic 1000 78px sans-serif';c.fillText('SILLY RACE',330,99,365);
    c.font='italic 1000 44px sans-serif';c.fillText(label.toUpperCase(),710,65,298);
    c.font='bold 26px sans-serif';c.fillText('CHAMPIONSHIP',710,104,273);
  });
}

// The Cape split spans the first right hander. The two steel ribs have
// the same section as the start structure but carry no start signals.
export function coastalSplit({track,place,batch,hw},block,light){
  const i=track.sToIdx(405),a=track.yaw[i],w=hw+3.4;
  const pt=(x,y,z=0)=>place(i,x,y).addScaledVector(track.tan[i],-z);
  const half=[[-w,-1.2],[-w,1.45],[-w+.45,2.68],[-w+2.74,5.94],[-w+3.62,6.66],[-w+5.2,7.04],[0,7.27]];
  const profile=half.concat(half.slice(0,-1).reverse().map(([x,y])=>[-x,y]));
  const frame=batch('split ribs',rail(profile,.91,.48),{shadow:true});
  const core=batch('split soffit',rail(profile,.74,1.61));
  const edge=batch('split lighting',rail(profile,.083,.08),{material:new T.MeshBasicMaterial()});
  for(const z of [-1,1])frame(pt(0,0,z),1,1,1,a,0xc5dcf6);
  core(pt(0,-.06),1,1,1,a,0x1c3f63);
  edge(pt(0,-.32,1.27),1,1,1,a,0x42f5ff);
  for(const side of [-1,1]){
    block(pt(side*w,.68),1.6,2.54,3,a,0x637c97);
    for(const z of [-.54,.54])light(pt(side*3.5,6.64,z),2.24,.09,.24,a,0x74f7ff);
  }
  block(pt(0,7.32),12.65,1.94,2.69,a,0x122846);
  const map=canvasTexture(1024,160,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    g.addColorStop(0,'#0647b3');g.addColorStop(.66,'#05256b');g.addColorStop(1,'#061439');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.textAlign='center';c.fillStyle='#fff';
    c.font='italic 1000 98px sans-serif';c.fillText('SILLY RACE',508,96,710);
    c.font='italic 800 31px sans-serif';c.fillText('E X T R E M E    C I R C U I T',501,139,694);
    c.transform(1,0,-.64,1,0,0);
    for(let j=0;j<3;j++){
      c.fillStyle=j?'#75e3ff':'white';c.fillRect(118+j*37,29,21,98);
      c.fillStyle=j?'#ffce22':'#fe9328';c.fillRect(905+j*37,29,21,98);
    }
  });
  const panel=batch('cape split',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map})});
  panel(pt(0,7.32,1.36),12.44,1.81,1,a);
}

export function portal(ctx,block,light,face,accent){
  const {key,course,track,place,batch,scene,hw,signals,livePreview}=ctx;
  const rally=!livePreview&&['mesa','forest','blossom'].includes(key);
  const i=track.sToIdx(livePreview?67:rally?96:key==='city'?102:90);
  const a=track.yaw[i],w=hw+3.2;
  const at=(x,y,z=0)=>place(i,x,y).addScaledVector(track.tan[i],-z);
  const steel=0x455878,dark=0x141f37;
  const box=(x,y,z,b,h,d,color)=>block(at(x,y,z),b,h,d,a,color);
  const led=(x,y,z,b,h,d,color)=>light(at(x,y,z),b,h,d,a,color);
  const signalX=rally?-hw-2.35:0;
  const y=rally?4.1:5.67;
  if(rally){
    // Rally starts have an open view of the valley. A marshal pylon
    // carries the light array beside the barrier.
    box(-hw-3,2,0,.51,6,.6,steel);
    box(signalX,5.68,0,4.6,2,.48,dark);
    face(at(signalX,5.68,.26),4.51,1,1,a);
    led(signalX,4.76,.26,4.48,.11,.12,accent);
  }else{
    const path=key==='cape'?[[-w,-1],[-w,2],[-w+.7,4.2],[-w+2.6,6.5],[-w+4.5,7.28],[0,7.5]]:
      key==='alpine'?[[-w,-1],[-w+.5,2],[-w+3.8,7.2],[0,7.2]]:
      key==='orbit'?[[-w,-1],[-w,4],[-w+2.4,7],[0,7]]:
      [[-w,-1],[-w,4.43],[-w+2.85,7.15],[0,7.15]];
    const profile=path.concat(path.slice(0,-1).reverse().map(([x,y])=>[-x,y]));
    if(key==='neon'){
      const cross=batch('stage lattice',new T.BoxGeometry(.085,1,.1).rotateZ(.79));
      for(const side of [-1,1]){
        for(let j=0;j<6;j++)cross(at(w*side,.6+j*1.2),1.7,1.7,5,a+(j%2?Math.PI:0),steel);
        for(const dx of [-.62,.62])box(w*side+dx,3.25,0,.2,9,1.3,dark);
        for(let j=-1;j<=1;j++)for(let k=0;k<2;k++)led(w*side+j*.39,7.35-k*.45,.82,.32,.35,.1,0xfffaff);
      }
      for(let j=-w;j<w;j++)cross(at(j,7.14),1.53,1.53,6,a,steel);
      for(const h of [6.58,7.73])box(0,h,0,w*2+.9,.19,1.35,steel);
    }else{
      const shell=batch('folded portal',rail(profile,1.56,1.86),{shadow:true});
      const trim=batch('portal cladding',rail(profile,1.05,1.94));
      const seam=batch('portal seam',rail(profile,.085,2.01),{material:new T.MeshBasicMaterial()});
      shell(at(0,0),1,1,1,a,key==='cape'?0xe2f3ff:steel);
      trim(at(0,-.08),1,1,1,a,key==='cape'?0x32568b:dark);
      seam(at(0,-.44),1,1,1,a,accent);
      if(key==='alpine')box(0,8.03,0,2*w-7.5,.24,2.3,0xf6fcff);
    }
    const b=key==='neon'?w*1.48:w*1.61;
    box(0,7.17,0,b+.38,2.06,2.16,steel);
    const screen=batch('event fascia',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map:fascia(key,course.name,accent)})});
    screen(at(0,7.17,1.1),b,1.91,1,a);
    face(at(0,7.17,-1.1),b,1.85,1,a+Math.PI);
    for(const side of [-1,1])for(const x of [3.1,5.4])led(side*x,6.12,.73,1.55,.1,.6,0xebfaff);
    if(key==='city'){
      for(const side of [-1,1]){
        box(side*w*1.76,3.85,0,1.35,9.1,4.43,steel);
        led(side*w*1.76,4.53,2.27,.17,5.95,.15,0xffedc9);
      }
      // Unify the viewing gallery and the timing board. Set people
      // back behind the handrail, with clear space above the start.
      const span=w*1.84;
      box(0,8.13,0,span*2,.31,5.1,dark);
      box(0,9.43,-.74,span*2,2.46,2.2,0x5882aa);
      for(let k=-8;k<=8;k++){
        const x=k*span/8;
        box(x,9.43,0,.13,2.46,4.96,steel);
        if(k===8)continue;
        led(x+span/16,10.37,0,span*.079,.11,4.93,0xffedcc);
        if(k%5!==0)ctx.spectators(at(x+span/16,9.01,1.67),span*.122,1.57,1,a,0x9eb4ca);
      }
      box(0,8.98,2.51,span*2,.078,.08,0xc2d4e8);
      led(0,8.32,2.54,span*2,.075,.06,0x88caff);
      box(0,10.81,0,w*3.89,.33,5.45,steel);
    }
  }
  box(signalX,y,0,3.64,.83,.67,0x0c1322);
  const lamps=new T.SphereGeometry(.216,10,7);
  for(let j=0;j<5;j++){
    const mat=new T.MeshBasicMaterial({color:0x19ff84});signals.push(mat);
    for(const side of [-1,1]){
      const lens=new T.Mesh(lamps,mat);
      lens.position.copy(at(signalX+(j-2)*.66,y,side*.31));
      lens.name='start signal';scene.add(lens);
    }
  }
}
