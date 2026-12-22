import * as T from 'three';

// The distant ridge wraps around the valley. Project from a fixed centre
// so that a climb, a turn and a rear-view mirror all see the same skyline.
export function ridge(scene,texture,{time,weather}){
  function panel(name){
    const map=texture('alpine/'+name+'.webp');
    map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
    return {value:map};
  }
  const snow=weather==='snow',night=time==='night',dusk=time==='dusk';
  const tint=night?[.023,.047,.106]:snow?[.70,.77,.86]:dusk?[1.1,.61,.43]:[1,1.02,1.04];
  const mat=new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{
      valley:panel('valley'),range:panel('vista'),glacier:panel('glacier'),
      tint:{value:new T.Vector3(...tint)},
      mist:{value:scene.fog.color},haze:{value:snow?.54:night?.32:dusk?.17:.018},
      skyFade:{value:night||snow||dusk?.65:.87}
    },
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform sampler2D valley,range,glacier;
      uniform vec3 tint,mist;
      uniform float haze,skyFade;
      // The wrap of each panel lies behind the viewer when it is visible,
      // keeping texture derivatives continuous through the joins.
      vec3 ridgePanel(sampler2D photo,float angle,float height){
        float x=mod(angle+1.5,3.)-1.5;
        float weight=1.-smoothstep(.46,.54,abs(x));
        return texture2D(photo,vec2(.5+.92*x,height)).rgb*weight;
      }
      void main(){
        vec3 ray=normalize(direction);
        vec3 origin=cameraPosition-vec3(220.,75.,-470.);
        // Intersect the view ray with a mountain range 5 km away.
        float b=dot(origin,ray);
        vec3 p=origin+ray*(sqrt(max(0.,b*b+25000000.-dot(origin,origin)))-b);
        float v=.18+1.73*atan(p.y,length(p.xz));
        // Stretch only the last strip of blue into the weather sky.
        v-=.63*max(0.,v-.87);
        float u=.14+atan(p.x,p.z)*.47746483;
        vec3 peaks=ridgePanel(valley,u-.5,v)+ridgePanel(range,u-1.5,v)+ridgePanel(glacier,u-2.5,v);
        peaks=mix(peaks,vec3(dot(peaks,vec3(.28,.6,.12))),.29);
        peaks=pow(peaks,vec3(1.12))*tint;
        float fog=haze+(1.-haze)*.21*(1.-smoothstep(.0,.41,v));
        float alpha=smoothstep(-.08,.08,v)*(1.-smoothstep(skyFade,1.,v));
        gl_FragColor=vec4(mix(peaks,mist,fog),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.SphereGeometry(3000,64,32),mat);
  mesh.frustumCulled=false;
  mesh.renderOrder=-10;
  scene.add(mesh);
}
