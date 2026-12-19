import * as T from 'three';

import { seeded, paintTexture, scatter } from '../shared/art.js';

export function surfaceMaps() {
  const random=seeded(92);
  const map=paintTexture(512,(ctx,n)=>{
    const img=ctx.createImageData(n,n);
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const tire1=Math.exp(-((x/n-.36)**2)/.003), tire2=Math.exp(-((x/n-.64)**2)/.003);
      const variation=Math.sin(x*.035+y*.024)*5+Math.cos(x*.015-y*.051)*5;
      const aggregate=(random()-.50)*39;
      const b=65+variation+aggregate-(tire1+tire2)*7;
      const p=(y*n+x)*4;img.data[p]=b*.97;img.data[p+1]=b;img.data[p+2]=b*1.08;img.data[p+3]=255;
    }
    ctx.putImageData(img,0,0);
    ctx.fillStyle='#b9bdbd';ctx.fillRect(6,0,5,n);ctx.fillRect(n-11,0,5,n);
    ctx.lineWidth=1;
    for(let j=0;j<12;j++){
      const xx=random()*n,yy=random()*n;
      ctx.strokeStyle='rgba(20,19,22,.52)';ctx.beginPath();ctx.moveTo(xx,yy);
      ctx.lineTo(xx+7,yy+12);ctx.lineTo(xx+13,yy+26);ctx.stroke();
    }
  });
  const roughnessMap=paintTexture(256,(ctx,n)=>{
    ctx.fillStyle='#a6a6a6';ctx.fillRect(0,0,n,n);
    for(let j=0;j<26;j++) {
      const x=random()*n,y=random()*n,rad=10+random()*43;
      const q=ctx.createRadialGradient(x,y,0,x,y,rad);
      q.addColorStop(0,'rgba(22,22,22,.66)');q.addColorStop(1,'rgba(22,22,22,0)');
      ctx.fillStyle=q;ctx.fillRect(x-rad,y-rad,2*rad,2*rad);
    }
  });
  roughnessMap.colorSpace=T.NoColorSpace;
  for(const t of [map,roughnessMap]){t.wrapS=T.RepeatWrapping;t.wrapT=T.RepeatWrapping;t.anisotropy=4;}
  return {map,roughnessMap};
}
// Two crossed, cut-out planes share the same silhouette. The variations
// come from branch length, sunlit tips, tree size and the instance tint.
export function pineTexture(random) {
  return paintTexture(512,(c,n)=>{
    c.fillStyle='#392d24';
    c.fillRect(249,124,14,388);
    c.beginPath();c.moveTo(256,2);c.lineTo(263,200);c.lineTo(249,200);c.fill();
    c.lineCap='round';
    for(let i=108;i>0;i--){
      const h=i/109,y=6+399*h;
      for(const side of [-1,1]){
        const span=(12+216*h**.78)*(.5+.5*random());
        const drop=span*(.14+.23*random());
        const tint=22+random()*12-h*12;
        for(let j=0;j<38;j++){
          const t=j/38;
          const x=n/2+span*t*side;
          const yy=y+drop*(t*1.36-.45*t*t);
          const tuft=(.6+random()*.65)*(1-.63*t)*(8+36*h);
          c.lineWidth=tuft*.49;
          c.strokeStyle='hsl(143,22%,'+(tint-8)+'%)';
          c.beginPath();c.moveTo(x,yy);c.lineTo(x+side*tuft*.26,yy+tuft*.7);c.stroke();
          c.lineWidth=tuft*.28;
          c.strokeStyle='hsl(103,20%,'+(tint+t*9+random()*5)+'%)';
          c.beginPath();c.moveTo(x,yy);c.lineTo(x+side*tuft*.57,yy-tuft*random()*.67);c.stroke();
        }
      }
    }
  });
}
export function buildWoodland(scene,track,low,clearOfRoad) {
  const random=seeded(704);
  const fir=pineTexture(random);
  const trees=[];
  for(let i=0;i<track.N;i+=low?6:4){
    const side=random()<.5?-1:1;
    const origin=track.pos[i].clone().addScaledVector(track.right[i],side*(55+random()*125));
    for(let j=0;j<24;j++){
      const x=origin.x+(random()-.5)*82,z=origin.z+(random()-.5)*64;
      if(!clearOfRoad(x,z,31))continue;
      const height=6+random()*14,width=height*(.35+.24*random());
      const yaw=random()*Math.PI;
      const color=new T.Color().setHSL(.22+random()*.12,.13+random()*.22,.55+random()*.4);
      for(const a of [yaw,yaw+Math.PI/2])trees.push([x,height*.5-.22,z,width,height,1,a,color]);
    }
  }
  const mat=new T.MeshBasicMaterial({map:fir,alphaTest:.39,side:T.DoubleSide});
  scatter(scene,new T.PlaneGeometry(),mat,trees,false);
}
