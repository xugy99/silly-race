import * as T from 'three';

// Extra views share the main camera's last shadow map. Keep the driver's
// car out of its own camera, including the first-person arms and dashboard.
function capture(renderer,scene,view,target,car) {
  const previous=renderer.getRenderTarget();
  const update=renderer.shadowMap.autoUpdate;
  const visible=car?.visible;
  try {
    renderer.shadowMap.autoUpdate=false;
    if(car)car.visible=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,view);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate=update;
    if(car)car.visible=visible;
  }
}

// Camera mounted above the rear axle. The reverse view is flipped on the
// screen so a car overtaking on the left appears on the driver's left.
export function makeMirror(low){
  const size=low?320:640;
  const target=new T.WebGLRenderTarget(size,size/4);
  const view=new T.PerspectiveCamera(29,4,.12,4600);
  const ortho=new T.OrthographicCamera(-1,1,1,-1,.1,2);
  ortho.position.z=1;
  const overlay=new T.Scene();
  const warn=new T.Vector2();
  const bezel=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{rear:{value:target.texture},warn:{value:warn}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D rear;
      uniform vec2 warn;
      void main(){
        vec2 p=(st-.5)*vec2(4.,1.);
        vec2 d=abs(p)-vec2(1.82,.32);
        float edge=length(max(d,vec2(0.)))+min(max(d.x,d.y),0.)-.178;
        if(edge>0.)discard;
        vec3 col=texture2D(rear,vec2(1.-st.x,st.y)).rgb;
        col*=vec3(.94,1.,1.06)*(1.12-.19*dot(p*vec2(.5,1.),p*vec2(.5,1.)));
        col+=vec3(.035,.05,.06)*smoothstep(.68,.97,st.y);
        if(edge>-.061)col=vec3(.009,.012,.018);
        if(edge>-.014)col=vec3(.09,.102,.117);
        if(edge>-.055 && edge<-.02 && abs(p.x)>1.84 && abs(p.y)<.27){
          col=mix(col,vec3(3.,.45,.01),p.x<0.?warn.x:warn.y);
        }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  overlay.add(new T.Mesh(new T.PlaneGeometry(2,2),bezel));
  const aim=new T.Vector3(),delta=new T.Vector3(),viewport=new T.Vector4();
  let last=-Infinity;
  return function draw(renderer,scene,player,rivals,grade,now,width,top){
    const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw);
    if(now-last>=(low?100:50)){
      view.position.copy(player.pos);
      const rear=player.car.v.wheelRZ;
      view.position.x+=sin*rear;
      view.position.z+=cos*rear;
      view.position.y+=1.29-grade*rear;
      view.lookAt(aim.set(sin,-grade-.07,cos).add(view.position));
      capture(renderer,scene,view,target,player.car.group);
      player.car.sideMirrors?.(target.texture);
      last=now;
    }
    // Polo has a full physical in-cabin mirror using this same target.
    if(player.car.kind==='polo2009')return;
    warn.set(0,0);
    for(const ai of rivals){
      delta.subVectors(ai.pos,player.pos);
      const back=sin*delta.x+cos*delta.z,side=cos*delta.x-sin*delta.z;
      if(back< -2 || back>9 || Math.abs(side)<1.25 || Math.abs(side)>5)continue;
      if(side<0)warn.x=1;
      else warn.y=1;
    }
    const clear=renderer.autoClear;
    renderer.getViewport(viewport);
    renderer.autoClear=false;
    const offset=player.car.kind==='mazda6'?viewport.z*.125:0;
    renderer.setViewport((viewport.z-width)/2+offset,viewport.w-top-width/4,width,width/4);
    renderer.render(overlay,ortho);
    renderer.setViewport(viewport);
    renderer.autoClear=clear;
  };
}

function reflectCamera(camera,view,level,forward,projection){
  camera.updateMatrixWorld();
  view.copy(camera,false);
  view.position.y=2*level-camera.position.y;
  view.up.set(0,1,0).applyQuaternion(camera.quaternion);
  view.up.x*=-1;view.up.z*=-1;
  camera.getWorldDirection(forward);
  forward.y*=-1;
  view.lookAt(forward.add(view.position));
  view.updateMatrixWorld();
  projection.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
}

// Only pay for the reflected view on the lake approach and crossing.
export function lakeReflection(renderer,scene,water,car){
  const view=new T.PerspectiveCamera(),forward=new T.Vector3();
  const target=new T.WebGLRenderTarget(640,320);
  const u=water.material.uniforms;
  u.reflection.value=target.texture;
  let last=-Infinity;
  return (camera,index,time)=>{
    u.visibleFrom.value.copy(camera.position);
    u.amount.value=T.MathUtils.smoothstep(index,135,168)*(1-T.MathUtils.smoothstep(index,390,424));
    if(!u.amount.value || (time>=last && time-last<.045))return;
    reflectCamera(camera,view,water.position.y,forward,u.reflectionVP.value);
    water.visible=false;
    try{capture(renderer,scene,view,target,car);}
    finally{water.visible=true;}
    last=time;
  };
}

// The city is level. Render the architecture from below its road plane,
// then project the capture onto the asphalt with micro-normal distortion.
// Use the saved projection until the next refresh so it stays fixed in space.
export function wetAsphalt(road,city,level){
  const target=new T.WebGLRenderTarget(640,360);
  const view=new T.PerspectiveCamera();
  const projection=new T.Matrix4();
  const forward=new T.Vector3();
  const active={value:1};
  road.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{reflectedCity:{value:target.texture},reflectionVP:{value:projection},reflectionOn:active});
    shader.vertexShader='uniform mat4 reflectionVP; varying vec4 reflectedPos;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      reflectedPos=reflectionVP*modelMatrix*vec4(transformed,1.);`);
    shader.fragmentShader='uniform sampler2D reflectedCity; uniform float reflectionOn; varying vec4 reflectedPos;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(reflectionOn>.5 && reflectedPos.w>0.){
        vec2 st=reflectedPos.xy/reflectedPos.w*.5+.5;
        vec2 border=smoothstep(vec2(0.),vec2(.045),min(st,1.-st));
        vec2 grain=vec2(0.);
        #ifdef USE_NORMALMAP
          grain=texture2D(normalMap,vNormalMapUv).rg-.5;
        #endif
        float dist=length(vViewPosition);
        float falloff=1.-smoothstep(24.,92.,dist);
        vec2 offset=vec2(.009,.112)*grain;
        vec2 blur=vec2(.0008,.009)*(.45+roughnessFactor);
        vec3 image=texture2D(reflectedCity,st+offset).rgb*.42;
        image+=texture2D(reflectedCity,st+offset+blur).rgb*.21;
        image+=texture2D(reflectedCity,st+offset-blur).rgb*.21;
        image+=texture2D(reflectedCity,st+offset+blur*2.7).rgb*.08;
        image+=texture2D(reflectedCity,st+offset-blur*2.7).rgb*.08;
        float wet=.27+.22*(1.-roughnessFactor);
        outgoingLight=outgoingLight*.83+image*wet*falloff*border.x*border.y;
      }
      #include <opaque_fragment>`);
  };
  // Only the buildings and lighting belong to the reflection layer.
  const scene=city.parent;
  city.traverse(object=>object.layers.enable(2));
  scene.traverse(object=>{if(object.isLight)object.layers.enable(2);});
  let last=-Infinity;
  return {
    reflect(renderer,camera,now,hide){
      if(now-last<40)return;
      reflectCamera(camera,view,level,forward,projection);
      view.layers.set(2);
      capture(renderer,scene,view,target,hide);
      last=now;
    },
    mainView(enabled){active.value=Number(enabled);},
    dispose(){target.dispose();}
  };
}
