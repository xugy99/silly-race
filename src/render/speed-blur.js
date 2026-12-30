import * as T from 'three';

// Sample only this frame. The projected direction of travel gives the
// vanishing point, even when the chase camera swings out during a drift.
export function createSpeedBlur(renderer,lowfx,{hdr=false}={}){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),samples:lowfx?0:2,
    type:hdr?T.HalfFloatType:T.UnsignedByteType,colorSpace:hdr?T.LinearSRGBColorSpace:T.SRGBColorSpace
  });
  const size=new T.Vector2(),forward=new T.Vector3();
  const worldToCar=new T.Matrix4();
  const rivals=Array.from({length:7},()=>new T.Vector4());
  const uniforms={
    rivals:{value:rivals},rivalCount:{value:0},
    frameMap:{value:target.texture},depthMap:{value:target.depthTexture},
    clipToCar:{value:new T.Matrix4()},bounds:{value:new T.Vector3()},
    focus:{value:new T.Vector2()},shutter:{value:0}
  };
  const material=new T.ShaderMaterial({
    uniforms,defines:{TAPS:lowfx?3:7},depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D frameMap,depthMap;
      uniform mat4 clipToCar;
      uniform vec3 bounds;
      uniform vec2 focus;
      uniform float shutter;
      uniform vec4 rivals[7];
      uniform int rivalCount;
      void main(){
        vec3 rgb=texture2D(frameMap,st).rgb;
        float z=texture2D(depthMap,st).r;
        vec4 p=clipToCar*vec4(vec3(st,z)*2.-1.,1.);
        float depth=1./p.w;
        vec3 positionInCar=p.xyz*depth;
        vec3 local=abs(positionInCar)/bounds;
        float outside=smoothstep(1.,1.12,max(local.x,max(local.y,local.z)));
        vec2 radial=st-focus;
        float edge=smoothstep(.09,.46,length(radial));
        float amount=shutter*edge*outside*(1.-smoothstep(14.,55.,depth))/max(depth,4.);
        // Protect nearby opponents even at the outer edge of the screen.
        if(amount>.001){
          for(int i=0;i<7;i++){
            if(i>=rivalCount)break;
            vec3 delta=positionInCar-rivals[i].xyz;
            amount*=smoothstep(1.,1.35,dot(delta,delta)/rivals[i].w);
          }
        }
        if(amount>.001){
          vec2 trail=radial*min(amount,.049);
          // Both kernels have an odd tap count. Reuse the centre sample
          // already in rgb, keeping its original double weight.
          rgb+=rgb;
          for(int i=0;i<TAPS;i++){
            if(i==TAPS/2)continue;
            float f=(float(i)+.5)/float(TAPS)-.5;
            rgb+=texture2D(frameMap,st+trail*f).rgb;
          }
          rgb/=float(TAPS+1);
        }
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  return function render(scene,camera,player,ais){
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    const {group,v}=player.car;
    worldToCar.copy(group.matrixWorld).invert();
    let count=0;
    for(const ai of ais){
      if(count===rivals.length)break;
      if(!ai.car.group.visible||ai.pos.distanceToSquared(player.pos)>35*35)continue;
      const {length,width,height}=ai.car.v;
      const center=rivals[count++].set(ai.pos.x,ai.pos.y+height*.5,ai.pos.z,1).applyMatrix4(worldToCar);
      center.w=(length*length+width*width+height*height)*.25;
    }
    uniforms.rivalCount.value=count;
    uniforms.clipToCar.value.copy(worldToCar)
      .multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    uniforms.bounds.value.set(v.width*.5+.18,v.height+.24,v.length*.5+.35);
    const yaw=player.yaw+player.drift;
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw)).transformDirection(camera.matrixWorldInverse);
    if(forward.z<-.5)forward.applyMatrix4(camera.projectionMatrix);
    else forward.set(0,0,0);
    uniforms.focus.value.set(.5+forward.x*.5,.5+forward.y*.5);
    uniforms.shutter.value=Math.min(.48,Math.max(0,player.speed-12)*(lowfx ? .006 : .010));
    // Include the world in renderer.info, as well as the fullscreen quad.
    const reset=renderer.info.autoReset;
    renderer.info.autoReset=false;
    try{renderer.render(screen,ortho);}finally{renderer.info.autoReset=reset;}
  };
}
