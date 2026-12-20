import * as T from 'three';
import { paintTexture, seeded } from '../shared/art.js';

export function packedSnow(){
  const rnd=seeded(772);
  const map=paintTexture(768,(ctx,n)=>{
    ctx.fillStyle='#d2e2ef';ctx.fillRect(0,0,n,n);
    // Pale crushed powder over darker ice. Long score lines and shallow tread marks.
    for(let i=0;i<14500;i++){
      ctx.fillStyle=i%2?'#f9feff36':'#8199b51e';
      ctx.fillRect(rnd()*n,rnd()*n,1+5*rnd(),1+27*rnd());
    }
    for(const x of [61,159,403,511,703]){
      for(let j=0;j<14;j++){
        ctx.fillStyle=j%3?'#63809d27':'#ffffff61';
        ctx.fillRect(x+rnd()*24,0,1+2*rnd(),n);
      }
      ctx.strokeStyle='#5a749328';ctx.lineWidth=2;
      for(let y=0;y<n;y+=8){
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+11,y+4);ctx.lineTo(x+24,y);ctx.stroke();
      }
    }
    for(let i=0;i<58000;i++){
      ctx.fillStyle=i%2?'#ffffff99':'#425f9133';
      ctx.fillRect(rnd()*n,rnd()*n,1+rnd()*2,1+rnd()*2);
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;
  return map;
}

export function snowfall(scene,low){
  const rnd=seeded(413),count=low?1300:4800;
  const coords=new Float32Array(count*3);
  for(let i=0;i<coords.length;i++)coords[i]=rnd();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(coords,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:{value:0}},
    vertexShader:`
      uniform float clock; varying float fade;
      void main(){
        vec3 span=vec3(58.,24.,58.);
        vec3 p=position*span+vec3(1.2*clock+sin(clock+position.z*12.),-(1.9+position.x)*clock,clock*.46);
        p=mod(p-cameraPosition+span*.5,span)-span*.5;
        vec4 v=viewMatrix*vec4(cameraPosition+p,1.);
        float d=-v.z;
        gl_PointSize=clamp((28.+position.y*37.)/max(d,1.),1.,7.);
        fade=smoothstep(1.,4.,d)*(1.-smoothstep(16.,29.,length(p)));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        float a=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.95,.98,1.,.91*a*fade);
      }`
  });
  const flakes=new T.Points(geometry,material);
  flakes.frustumCulled=false;flakes.layers.set(1);scene.add(flakes);
  return (t,visible=true)=>{flakes.visible=visible;material.uniforms.clock.value=t;};
}
