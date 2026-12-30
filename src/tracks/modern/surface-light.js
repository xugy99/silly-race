import {texture} from './relief.js';
import * as T from 'three';

// Occlusion under each chassis in road space. The road itself receives
// the light falloff, so the shadow follows crests and never floats over a kerb.
export function surfaceLight(material,{urban,key,gravel,snow,LOWFX,ais=[],streetLights}){
  const poses=Array.from({length:8},()=>new T.Vector4());
  const sizes=poses.map(()=>new T.Vector3());
  const count={value:0};
  // Nearest real lamp heads, in track order, on either side of the
  // junction at station zero. No extra light passes or screen textures.
  const lamps=Array.from({length:urban?6:0},()=>new T.Vector4());
  const lampCount={value:0};
  function update(driver,subject){
    if(urban&&streetLights.length){
      const station=subject?.idx??0;
      const i=streetLights.findIndex(l=>l.idx>=station);
      const n=streetLights.length;
      lampCount.value=Math.min(lamps.length,n);
      for(let j=0;j<lampCount.value;j++){
        lamps[j].copy(streetLights[((i<0?0:i)+j+n-1)%n].point);
      }
    }
    count.value=0;
    function add(car){
      if(!car?.group?.visible||count.value===poses.length)return;
      const i=count.value++,p=car.group.position,yaw=car.group.rotation.y;
      poses[i].set(p.x,p.z,Math.cos(yaw),Math.sin(yaw));
      sizes[i].set(car.v.width*.5,car.v.length*.5,p.y);
    }
    add(driver?.car);
    for(const ai of ais)add(ai.car);
  }
  // The lane paint UV wraps every 14 metres (5 on packed snow). Keep
  // aggregate scale independent of the lane width and vary the wear over
  // several markings so the surface does not repeat in locked steps.
  if(!LOWFX)material.aggregate=texture(snow?'alpine/powder.webp':gravel?'gravel-diff.jpg':'lakeside/tarmac.webp');
  const grit=LOWFX?'':`
    vec2 laneUV=vMapUv*vec2(${snow?'2.1,.78':gravel?'2.95,3.45':'3.82,3.65'});
    float stone=texture2D(aggregate,laneUV).g;
    float bed=texture2D(aggregate,laneUV*vec2(.63,.085)+.32).g;
    float verge=abs(vMapUv.x-.5)*2.;
    float paths=abs(fract(3.65*vMapUv.x+.037*sin(vMapUv.y*2.2)+.12*bed)-.5);
    float wear=smoothstep(.17,.49,paths);
    float shoulder=smoothstep(.74,.98,verge+.08*(bed-.25));
    float grain=${snow?'(stone-.56)*.57+(bed-.56)*.9':
      gravel?'(stone-.16)*2.74+(bed-.16)*3.24':'(stone-.079)*2.31+(bed-.079)*2.57'};
    float weight=${gravel?'1.':'1.-smoothstep(.22,.6,diffuseColor.g)'};
    float swept=1.+clamp(grain,-.39,.56)*(.81+shoulder*.59)-${gravel?'.19':'.079'}*wear;
    diffuseColor.rgb*=mix(1.,swept,weight);
    ${gravel&&!snow?`
      float loose=smoothstep(.76,.95,verge+.29*(stone-bed));
      float gravelBed=texture2D(aggregate,laneUV*vec2(3.74,3.15)).r;
      diffuseColor.rgb*=mix(1.,clamp(.51+2.51*gravelBed,.56,1.66),loose);
    `:''}
    diffuseColor.rgb*=mix(vec3(1.),${gravel?'vec3(.74,.71,.76)':'vec3(.82,.85,.92)'},shoulder*weight);
  `;
  const reflection=urban?`
    vec3 eyeRay=roadPoint-cameraPosition;
    float dist=max(.1,length(eyeRay.xz));
    vec2 axis=eyeRay.xz/dist;
    float ripple=0.;
    #ifdef USE_NORMALMAP
      ripple=texture2D(normalMap,vNormalMapUv).r-.5;
    #endif
    for(int j=0;j<6;j++){
      if(j>=lampCount)break;
      vec3 ray=lamps[j].xyz-roadPoint;
      float forward=dot(ray.xz,axis);
      if(forward<0.||forward>56.)continue;
      float offset=dot(ray.xz,vec2(-axis.y,axis.x));
      float width=.51+.043*forward;
      float lateral=(offset+(2.1+.18*forward)*ripple)/width;
      // A rough reflection broadens along the line of sight. Its
      // centre is where the reflected eye ray reaches the fixture.
      float slope=(dist*ray.y+forward*eyeRay.y)/(.84+dist*.61+forward*.64);
      float lobe=1./(1.+lateral*lateral+slope*slope);
      vec3 hue=${key==='neon'?'mix(vec3(.058,.48,1.),vec3(1.,.035,.37),lamps[j].w)':'vec3(1.,.58,.29)'};
      outgoingLight+=hue*lobe*lobe*(1.-smoothstep(26.,56.,forward))*${key==='neon'?'.37':'.13'};
    }`:'';
  material.customProgramCacheKey=()=> 'extreme-surface-'+key+'-'+LOWFX;
  material.onBeforeCompile=shader=>{
    if(!LOWFX){
      shader.uniforms.aggregate={value:material.aggregate};
      shader.fragmentShader='uniform sampler2D aggregate;\n'+shader.fragmentShader
        .replace('#include <map_fragment>','#include <map_fragment>\n'+grit)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.14*grain-.052*wear+.09*shoulder,.58,1.);
        `);
    }
    if(urban){
      shader.uniforms.lamps={value:lamps};
      shader.uniforms.lampCount=lampCount;
      shader.fragmentShader='uniform vec4 lamps[6];uniform int lampCount;\n'+shader.fragmentShader;
    }
    Object.assign(shader.uniforms,{bodyPose:{value:poses},bodySize:{value:sizes},bodyCount:count});
    shader.vertexShader='varying vec3 roadPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroadPoint=position;');
    shader.fragmentShader=`
      uniform vec4 bodyPose[8];
      uniform vec3 bodySize[8];
      uniform int bodyCount;
      varying vec3 roadPoint;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight-=reflectedLight.directSpecular*.72;
      ${reflection}
      float contact=0.;
      for(int i=0;i<8;i++){
        if(i>=bodyCount)break;
        vec4 pose=bodyPose[i];vec3 size=bodySize[i];
        vec2 delta=roadPoint.xz-pose.xy;
        if(dot(delta,delta)>18.)continue;
        vec2 q=abs(vec2(dot(delta,vec2(pose.z,-pose.w)),dot(delta,pose.wz)))/size.xy;
        float height=abs(roadPoint.y-size.z);
        float d=length(max(q-vec2(.72,.69),0.));
        float chassis=1.-smoothstep(.06,.41+height*.23,d);
        float tyre=1.-smoothstep(.025,.24,length((q-vec2(.88,.65))*vec2(.92,1.38)));
        float bounce=.24*(1.-smoothstep(.12,.81,d));
        contact=max(contact,min(1.,.71*chassis+tyre+bounce)*(1.-smoothstep(.14,1.45,height)));
      }
      outgoingLight*=mix(vec3(1.),vec3(.076,.102,.165),contact);
      #include <opaque_fragment>
    `);
  };
  return update;
}
