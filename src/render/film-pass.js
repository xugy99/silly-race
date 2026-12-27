import * as T from 'three';

// Use the two camera poses and scene depth to estimate a short exposure.
// The moving subject stays sharp. Reset the shutter across edits.
export function filmPass(renderer,course,{sun=null,glare=true,sharp=false,lightweight=false,roadTrack=null}={}){
  if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return null;
  const drive=Boolean(sun);
  // A short daylight exposure keeps the ruts in bright snow legible.
  const exposure=drive?(course.snow&&!course.night?.002:.007):.012;
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:2
  });
  const uniforms={
    sunUV:{value:new T.Vector3(0,0,-1)},
    frameMap:{value:target.texture},depthMap:{value:target.depthTexture},
    prev:{value:new T.Matrix4()},inv:{value:new T.Matrix4()},subject:{value:new T.Vector3()},
    axis:{value:new T.Vector2()},roadPlane:{value:new T.Vector4()},bounds:{value:new T.Vector3()},texel:{value:new T.Vector2()},
    shutter:{value:0},grainTime:{value:0},night:{value:course.night?1:0},snow:{value:course.snow?1:0}
  };
  const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const material=new T.ShaderMaterial({
    defines:{...(drive?{DRIVE:1}:{}),...(lightweight?{LIGHTWEIGHT:1}:{}),...(roadTrack?{ROAD_PLANE:1}:{})},uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D frameMap,depthMap;
      uniform mat4 prev,inv;
      uniform vec3 subject,bounds,sunUV;
      uniform vec2 axis,texel;
      uniform vec4 roadPlane;
      uniform float shutter,grainTime,night,snow;
      float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
      #ifdef DRIVE
      // Recover surface positions in world space. Short samples darken only
      // nearby creases, not silhouettes against the sky or distant hills.
      float contactShade(vec3 p,float dist){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        if(dist>55.)return 1.;
        float radius=clamp(.28/dist,.002,.034);
        vec2 stepUV=vec2(texel.x/texel.y,1.)*radius;
        vec2 dir=vec2(.83,.56);
        float cover=0.;
        for(int i=0;i<10;i++){
          dir=mat2(-.737,.676,-.676,-.737)*dir;
          vec2 tap=st+stepUV*dir*(.13+float(i)*.096);
          vec4 w=inv*vec4(vec3(tap,texture2D(depthMap,tap).r)*2.-1.,1.);
          vec3 d=w.xyz/w.w-p;
          float len=max(length(d),.001);
          cover+=max(0.,dot(n,d)/len-.13)*(1.-smoothstep(.04,.85,len));
        }
        return 1.-min(.42,cover*.125)*(1.-smoothstep(25.,55.,dist));
      }
      vec3 sunlight(){
        if(sunUV.z<0. || any(greaterThan(abs(sunUV.xy-.5),vec2(.5))))return vec3(0.);
        vec2 delta=(st-sunUV.xy)*vec2(texel.y/texel.x,1.);
        float r=length(delta);
        float visible=0.;
        // Test the actual sun disc so the gantry and pines can block it.
        for(int i=0;i<5;i++){
          float a=6.283*float(i)/5.;
          vec2 pos=sunUV.xy+vec2(cos(a),sin(a))*texel*3.;
          visible+=smoothstep(2.,7.,texture2D(frameMap,pos).r)*.2;
        }
        // Short, depth-masked rays appear where sunlight passes through
        // the pines. Keep the wheel and dark parts of the road readable.
        float rays=0.;
        if(r<.49){
          float jitter=noise(gl_FragCoord.xy);
          for(int i=0;i<12;i++){
            vec2 uv=mix(st,sunUV.xy,(float(i)+jitter)*.075);
            float clearSky=smoothstep(.99991,.999998,texture2D(depthMap,uv).r);
            rays+=clearSky*smoothstep(.44,1.6,texture2D(frameMap,uv).r);
          }
        }
        rays*=.0085*(1.-smoothstep(.05,.49,r));
        return vec3(1.,.45,.14)*(rays+visible*(.24*exp(-5.*r)+.68*exp(-19.*r)));
      }
      #endif
      void main(){
        float depth=texture2D(depthMap,st).r;
        vec4 world=inv*vec4(vec3(st,depth)*2.-1.,1.);
        float viewDepth=1./world.w;
        world*=viewDepth;
        vec4 last=prev*world;
        vec2 ray=(st-.5-last.xy/max(.01,last.w)*.5)*shutter;
        vec3 offset=world.xyz-subject;
        vec3 local=vec3(dot(offset.xz,axis.yx*vec2(1.,-1.)),offset.y,dot(offset.xz,axis));
        vec3 q=abs(local)/bounds;
        float outside=smoothstep(.98,1.18,max(max(q.x,q.y),q.z));
        #ifdef ROAD_PLANE
        // The car's protection box also covers the asphalt beneath it.
        // Only pixels above the local road plane belong to that mask.
        float height=dot(roadPlane.xyz,world.xyz)+roadPlane.w;
        outside=mix(1.,outside,smoothstep(.045,.17,height));
        #endif
        ray*=outside*min(1.,.023/max(length(ray),.00001));
        float grain=noise(gl_FragCoord.xy+grainTime*47.);
        vec3 color=texture2D(frameMap,st).rgb*2.;
        #ifdef LIGHTWEIGHT
        for(int i=0;i<3;i++){
          vec2 tap=st+ray*((float(i)+grain)/3.-.5);
        #else
        for(int i=0;i<6;i++){
          vec2 tap=st+ray*((float(i)+grain)/6.-.5);
        #endif
          color+=texture2D(frameMap,tap).rgb;
        }
        #ifdef LIGHTWEIGHT
        color*=.2;
        #else
        color*=.125;
        // Small, horizontal haloes bleed off lamps and bright reflections.
        vec3 bloom=vec3(0.);
        for(int i=1;i<=4;i++){
          float r=float(i);
          vec2 tap=texel*vec2(r*r*1.35,mod(r,2.)-0.5);
          vec3 a=texture2D(frameMap,st+tap).rgb;
          vec3 b=texture2D(frameMap,st-tap).rgb;
          bloom+=(max(a-.74,0.)+max(b-.74,0.))*(5.-r);
        }
        #ifdef DRIVE
        color*=contactShade(world.xyz,viewDepth);
        color+=sunlight();
        #endif
        color+=bloom*(.004+.014*night);
        #endif
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 rgb=gl_FragColor.rgb;
        float l=dot(rgb,vec3(.2126,.7152,.0722));
        #ifdef DRIVE
        vec2 edge=st-.5;
        rgb=mix(vec3(l),rgb,1.08);
        rgb+=vec3(.033,.004,-.024)*smoothstep(.36,.95,l);
        rgb+=vec3(-.008,.006,.014)*(1.-l);
        rgb*=1.-.28*dot(edge,edge);
        gl_FragColor=vec4(rgb+(grain-.5)*.005,1.);
        #else
        rgb=mix(vec3(l),rgb,1.055);
        rgb+=vec3(-.02,.007,.024)*(1.-l)+vec3(.036,.009,-.015)*l*(1.-snow);
        rgb=(rgb-.44)*1.075+.44;
        gl_FragColor=vec4(rgb+(grain-.5)*.018,1.);
        #endif
      }`
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  const vp=new T.Matrix4(),size=new T.Vector2();
  const roadPoint=new T.Vector3(),roadNormal=new T.Vector3();
  let lastShot=-1;
  function expose(scene,camera,hero,shot,dt){
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x||target.height!==size.y){
      target.setSize(size.x,size.y);uniforms.texel.value.set(1/size.x,1/size.y);
      lastShot=-1;
    }
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    uniforms.inv.value.copy(vp).invert();
    if(drive&&glare){
      const uv=uniforms.sunUV.value.copy(sun).transformDirection(camera.matrixWorldInverse);
      if(uv.z<0){
        uv.applyMatrix4(camera.projectionMatrix);
        uv.set(uv.x*.5+.5,uv.y*.5+.5,1);
      }else uv.z=-1;
    }
    const continuous=lastShot===shot && hero.pos.distanceToSquared(uniforms.subject.value)<625;
    uniforms.shutter.value=continuous&&!sharp?Math.min(1,exposure/Math.max(dt,.001)):0;
    uniforms.grainTime.value+=dt;
    uniforms.subject.value.copy(hero.pos);
    const {kind,v}=hero.car;
    uniforms.bounds.value.set(kind==='pelican'?1.65:v.wheelX+.44,
      kind==='truck'?3.6:kind==='pelican'?2.75:2.15,kind==='truck'?4.8:v.base*.5+1.25);
    uniforms.axis.value.set(Math.sin(hero.yaw),Math.cos(hero.yaw));
    if(roadTrack){
      const i=roadTrack.sToIdx(hero.s);
      roadTrack.trackPose(hero.s,0,roadPoint);
      roadNormal.crossVectors(roadTrack.right[i],roadTrack.tan[i]).normalize();
      uniforms.roadPlane.value.set(roadNormal.x,roadNormal.y,roadNormal.z,-roadNormal.dot(roadPoint));
    }
    renderer.render(screen,ortho);
    uniforms.prev.value.copy(vp);lastShot=shot;
  }
  expose.setSharp=value=>{sharp=!!value;};
  return expose;
}
