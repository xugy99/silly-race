import * as T from 'three';

// LA7W Reflex Silver: a moderately diffuse aluminium-flake basecoat under
// transparent factory clearcoat. Preserve track colour and softened real
// reflections, without mirror-like whole-panel reflections or a luminance
// floor that makes paint look white. The only affected material is the Polo.
const profile={id:'C',color:0xb3b7b9,metal:.57,rough:.38,coat:.57,coatRough:.28,env:.56,neutral:.90,baseMip:'3.30',coatMip:'2.60',skyBounce:'.72',baseBlend:'.24',coatBlend:'.28'};
function paintShader(shader,probe){
  shader.vertexShader='varying vec3 poloPaintLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoloPaintLocal=position;');
  shader.fragmentShader='varying vec3 poloPaintLocal;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    vec3 flakes=floor(poloPaintLocal*1250.);
    float noise=fract(sin(dot(flakes,vec3(127.1,311.7,74.7)))*43758.5453);
    float resolved=1.-smoothstep(.35,1.7,length(fwidth(poloPaintLocal))*1250.);
    roughnessFactor=clamp(roughnessFactor+(noise-.5)*.036*resolved,.27,.53);
  `).replace('#include <opaque_fragment>',`float poloSilver=dot(outgoingLight,vec3(.2126,.7152,.0722));outgoingLight=mix(outgoingLight,vec3(poloSilver)*vec3(.995,1.,1.012),${profile.neutral});\n#include <opaque_fragment>`);
  if(!probe)return;
  shader.uniforms.poloPaintEnvironment=probe.texture;shader.uniforms.poloPaintEnvironmentReady=probe.ready;shader.uniforms.poloPaintTrack=probe.track;
  shader.fragmentShader='uniform samplerCube poloPaintEnvironment;uniform float poloPaintEnvironmentReady;uniform float poloPaintTrack;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    vec3 baseRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
    vec3 coatRay=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    vec3 baseRadiance=textureLod(poloPaintEnvironment,baseRay,${profile.baseMip}).rgb;
    vec3 coatRadiance=textureLod(poloPaintEnvironment,coatRay,${profile.coatMip}).rgb;
    baseRadiance=mix(baseRadiance,vec3(dot(baseRadiance,vec3(.2126,.7152,.0722))),.78);
    coatRadiance=mix(coatRadiance,vec3(dot(coatRadiance,vec3(.2126,.7152,.0722))),.63);
    float up=clamp(inverseTransformDirection(geometryNormal,viewMatrix).y,0.,1.);
    float skyLuma=clamp(dot(textureLod(poloPaintEnvironment,vec3(0.,1.,0.),4.5).rgb,vec3(.2126,.7152,.0722)),0.,1.0);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*(1.-metalnessFactor)*skyLuma*${profile.skyBounce}*mix(.77,1.34,up)*poloPaintEnvironmentReady*poloPaintTrack;
    vec3 baseBRDF=EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,material.roughness);
    vec3 coatBRDF=EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0,material.clearcoatF90,material.clearcoatRoughness);
    reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,baseBRDF*min(baseRadiance,vec3(2.2))*.72,poloPaintEnvironmentReady*${profile.baseBlend});
    clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,coatBRDF*min(coatRadiance,vec3(2.3))*.78,poloPaintEnvironmentReady*${profile.coatBlend});
  `);
}
export function configurePoloSilverMetallic(material){
  material.color.setHex(profile.color);material.metalness=profile.metal;material.roughness=profile.rough;material.clearcoat=profile.coat;material.clearcoatRoughness=profile.coatRough;material.envMapIntensity=profile.env;material.emissive.setHex(0x000000);material.emissiveIntensity=0;
  material.onBeforeCompile=shader=>paintShader(shader,null);material.customProgramCacheKey=()=> 'polo-la7w-soft-'+profile.id;
}

// Actual local showroom/track reflectance, not a baked photograph. The single
// shared cube probe updates ONE small face on a timed budget. Skip all probe
// rendering in the cockpit or when effects are explicitly disabled.
export function installPoloMetallicEnvironment(car,materials){
  let target,probe,face=0,completed=0,last=-Infinity,activeScene,refreshing=true;const origin=new T.Vector3(),previousOrigin=new T.Vector3(1e8,0,0),captureCenter=new T.Vector3(1e8,0,0);
  const stats={faces:0,ready:false,paintMaterials:materials.size};car.group.userData.poloPaintProbe=stats;
  const texture={value:null},ready={value:0},track={value:0};
  car.updateLocalPaintEnvironment=(renderer,scene,mode,now)=>{
    if(mode==='cockpit'||!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return;
    track.value=mode==='garage'?0:1;
    if(!target){
      target=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});probe=new T.CubeCamera(.15,2200,target);texture.value=target.texture;
      for(const material of materials){material.onBeforeCompile=shader=>paintShader(shader,{texture,ready,track});material.customProgramCacheKey=()=> 'polo-la7w-soft-track-v4';material.needsUpdate=true;}
    }
    const chase=mode==='chase',interval=chase?900:mode==='garage'?105:85;
    if(now-last<interval)return;
    car.group.getWorldPosition(origin);origin.y+=.82;
    if(scene!==activeScene||previousOrigin.distanceToSquared(origin)>90000){
      completed=face=0;refreshing=true;ready.value=0;stats.ready=false;activeScene=scene;
    }
    // Cars several metres from the camera do not need a new full-scene
    // environment every second. Revisit the actual nearby environment after
    // 120 m and retain the previous coherent cube while advancing six faces.
    if(chase&&!refreshing){
      if(captureCenter.distanceToSquared(origin)<14400)return;
      refreshing=true;completed=face=0;
    }else if(!chase)refreshing=true;
    const prevTarget=renderer.getRenderTarget(),oldShadow=renderer.shadowMap.autoUpdate,visible=car.group.visible;
    try{renderer.shadowMap.autoUpdate=false;car.group.visible=false;probe.position.copy(origin);probe.updateMatrixWorld(true);renderer.setRenderTarget(target,face);renderer.render(scene,probe.children[face]);}
    finally{renderer.setRenderTarget(prevTarget);renderer.shadowMap.autoUpdate=oldShadow;car.group.visible=visible;}
    face=(face+1)%6;completed=Math.min(6,completed+1);stats.faces++;if(completed===6){ready.value=1;stats.ready=true;refreshing=false;captureCenter.copy(origin);}last=now;previousOrigin.copy(origin);
  };
}
