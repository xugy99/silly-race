import * as T from 'three';
import { seeded } from '../shared/art.js';

// The ribbon supplies the driving line as vertex colour. Layer a second,
// finer pass of tyre scuffs over it and blend loose powder at the edges.
export function packedSnow(texture,powder,normalMap){
  const road=new T.MeshStandardMaterial({
    map:texture('alpine/snow.webp'),normalMap,normalScale:new T.Vector2(.32,.32),
    roughness:.62,vertexColors:true,envMapIntensity:.24
  });
  road.onBeforeCompile=shader=>{
    shader.uniforms.powder={value:powder};
    shader.vertexShader='attribute float iceMask; varying float vIce;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvIce=iceMask;');
    shader.fragmentShader=`
      uniform sampler2D powder;
      varying float vIce;
      float grit(vec2 cell){
        vec3 p=fract(cell.xyx*vec3(.11369,.12137,.13693));
        p+=dot(p,p.yzx+19.19);
        return fract((p.x+p.y)*p.z);
      }
      // Broken grooves from studs, about 2 cm apart. Fade them before
      // they get smaller than a screen pixel at the far end of the road.
      float scratches(vec2 p){
        vec2 cell=floor(p);
        float s=mix(grit(cell),grit(cell+vec2(0.,1.)),smoothstep(.0,1.,fract(p.y)));
        return (s-.5)*(1.-smoothstep(.6,1.8,fwidth(p.x)));
      }
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=vMapUv;
      float drift=.022*sin(uv.y*.69)+.049*sin(uv.y*.22);
      vec2 grainUV=uv*vec2(2.35,2.02);
      vec3 crust=texture2D(powder,grainUV).rgb;
      float r=texture2D(map,uv+vec2(drift,0.),-1.45).r;
      float scuff=texture2D(map,vec2(uv.x*1.37-drift,uv.y*.62+.3),-1.2).r;
      float grooves=scratches(vec2((uv.x+drift*.46)*298.,uv.y*1.54));
      float chips=scratches(uv*vec2(142.,68.)+scuff*.85);
      float rut=max(.19,1.18*r+.48*scuff-.07+.24*grooves+.13*chips);
      float loose=smoothstep(.36,.92,abs(uv.x)+.062*sin(uv.y*.59)+.41*(crust.r-.56)+chips*.19);
      vec3 compacted=mix(crust*1.04,vec3(.88,.94,1.0)*rut,.48);
      vec3 frozen=vec3(.72,.84,.94)*max(.18,r*.91+scuff*.28);
      diffuseColor.rgb*=mix(mix(compacted,crust*1.09,loose),frozen,smoothstep(.1,.9,vIce));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(.66+.22*loose+.1*rut,.66,.96),.32,smoothstep(.1,.9,vIce));
    `);
  };
  return road;
}

export function snowfall(scene,low){
  const rnd=seeded(413),count=low?3300:10000;
  const coords=new Float32Array(count*3);
  for(let i=0;i<coords.length;i++)coords[i]=rnd();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(coords,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:{value:0}},
    vertexShader:`
      uniform float clock; varying float fade;
      void main(){
        vec3 span=vec3(50.,25.,50.);
        vec3 p=position*span+vec3(1.8*clock+1.7*sin(clock*.8+position.z*12.),-(1.8+position.x*1.5)*clock,clock*.72);
        p=mod(p-cameraPosition+span*.5,span)-span*.5;
        vec4 v=viewMatrix*vec4(cameraPosition+p,1.);
        float d=-v.z;
        gl_PointSize=clamp((44.+position.y*88.)/max(d,1.),2.2,14.);
        fade=smoothstep(.6,2.1,d)*(1.-smoothstep(19.,29.,length(p)));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        float a=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.97,.99,1.,.91*a*fade);
      }`
  });
  const flakes=new T.Points(geometry,material);
  flakes.name='snowfall';flakes.frustumCulled=false;flakes.layers.set(1);scene.add(flakes);
  return (t,visible=true)=>{flakes.visible=visible;material.uniforms.clock.value=t;};
}
