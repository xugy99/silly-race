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
    shader.fragmentShader=`
      uniform sampler2D powder;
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
      float ice=max(.028,1.49*r+.64*scuff-.275+.37*grooves+.21*chips);
      float loose=smoothstep(.36,.92,abs(uv.x)+.062*sin(uv.y*.59)+.41*(crust.r-.56)+chips*.19);
      vec3 compacted=vec3(.86,.94,1.04)*ice;
      diffuseColor.rgb*=mix(compacted,crust*1.09,loose);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.37+.48*ice+.32*loose,.39,.93);
    `);
  };
  return road;
}

export function snowfall(scene,low){
  const rnd=seeded(413),count=low?850:2600;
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
        gl_PointSize=clamp((12.+position.y*24.)/max(d,1.),1.,4.);
        fade=smoothstep(1.,4.,d)*(1.-smoothstep(16.,29.,length(p)));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        float a=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.95,.98,1.,.61*a*fade);
      }`
  });
  const flakes=new T.Points(geometry,material);
  flakes.frustumCulled=false;flakes.layers.set(1);scene.add(flakes);
  return (t,visible=true)=>{flakes.visible=visible;material.uniforms.clock.value=t;};
}
