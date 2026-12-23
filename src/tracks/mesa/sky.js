import * as T from 'three';
import { texture } from './surface.js';

export function mesaSky(scene,key,sun,dusk,low){
  const old=scene.getObjectByName('sky');
  if(old)scene.remove(old);
  const fill=scene.children.find(o=>o.isHemisphereLight);
  fill.color.set(0xb8d5ff);
  fill.groundColor.set(0x927c79);
  fill.intensity=dusk?1.29:1.35;
  sun.set(.89,dusk ? .46 : .86,-.32).normalize();
  key.color.set(dusk?0xffcd92:0xffe3bd);
  key.intensity=dusk?3.9:3.55;
  key.castShadow=!low;
  scene.fog=new T.FogExp2(dusk?0xaf9fa0:0xa3b3c9,.00126);
  scene.background=scene.fog.color;
  const clouds=texture('sky');
  clouds.wrapT=T.ClampToEdgeWrapping;
  const sky=new T.Mesh(new T.SphereGeometry(3500,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{clouds:{value:clouds},sun:{value:sun},dusk:{value:dusk},haze:{value:scene.fog.color}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D clouds;
      uniform vec3 sun,haze;
      uniform bool dusk;
      void main(){
        vec3 d=normalize(ray);
        float angle=atan(d.z,d.x)-atan(sun.z,sun.x);
        vec2 uv=vec2(.596+angle*.159155,asin(max(0.,d.y))*1.06);
        vec3 c=texture2D(clouds,uv).rgb;
        float facing=max(0.,dot(d,sun));
        c=pow(c,vec3(1.33))*(dusk?vec3(.94,.87,.89):vec3(.95,1.,1.13));
        c+=vec3(1.,.67,.32)*(pow(facing,18.)*.36+pow(facing,480.)*.9+8.*smoothstep(.9998,.99994,facing));
        gl_FragColor=vec4(mix(haze,c,smoothstep(-.04,.13,d.y)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.name='sky';sky.frustumCulled=false;sky.renderOrder=10;
  scene.add(sky);
}
