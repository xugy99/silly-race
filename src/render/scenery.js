import { NoBlending, ShaderChunk, Vector3 } from '../../three.module.js';

// Three's shadow lookup returns full light outside the shadow camera.
// Blend out over the outer fifth of its map, including the depth limits.
// Keep the original filter, bias and shadow strength in the centre.
const softShadow=ShaderChunk.shadowmap_pars_fragment.replace('return shadow;',`
  vec3 margin=min(shadowCoord.xyz,1.0-shadowCoord.xyz);
  float edge=min(min(margin.x,margin.y),margin.z);
  return mix(1.0,shadow,smoothstep(0.0,.20,edge));
`);

// A mip level averages the needles and the gaps between them. Preserve
// fine branches as their footprint shrinks, with partial pixel coverage
// on multisampled targets. Still discard empty pixels in mirrors.
const foliage=`
#if __VERSION__ >= 300
  float footprint=max(fwidth(vMapUv.x),fwidth(vMapUv.y));
  float cutoff=alphaTest*(1.0-.32*smoothstep(.003,.052,footprint));
  float band=clamp(.5*fwidth(diffuseColor.a),.015,.145);
  if(diffuseColor.a<=cutoff-band)discard;
  diffuseColor.a=smoothstep(cutoff-band,cutoff+band,diffuseColor.a);
#else
  #include <alphatest_fragment>
#endif
`;

// Use the distance from the eye so turning into a bend cannot change
// the fog on a stationary tree. Keep Three's fog modes and USE_FOG guards.
const fogVertex=ShaderChunk.fog_pars_vertex.replace('float vFogDepth','vec3 sceneryPosition');
const fogPosition=ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z','sceneryPosition = mvPosition.xyz');
const fogUniforms=ShaderChunk.fog_pars_fragment.replace('float vFogDepth','vec3 sceneryPosition');
const fogColor=ShaderChunk.fog_fragment.replaceAll('vFogDepth','length(sceneryPosition)');

function stabilize(material,shadows,low){
  const cutout=material.alphaTest>0&&!!material.map&&!material.transparent;
  if(cutout){
    material.map.anisotropy=Math.max(material.map.anisotropy,low?2:4);
    // r160 forces opaque alpha to 1 with NormalBlending. Keep depth writes
    // and use the alpha channel only for sample coverage.
    material.blending=NoBlending;
    material.alphaToCoverage=true;
  }
  const base=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'|scenery:'+Number(shadows)+':'+Number(cutout);
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    if(shadows)shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',softShadow);
    if(cutout)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',foliage);

    if(material.fog){
      shader.vertexShader=shader.vertexShader
        .replace('#include <fog_pars_vertex>',fogVertex)
        .replace('#include <fog_vertex>',fogPosition);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <fog_pars_fragment>',fogUniforms)
        .replace('#include <fog_fragment>',fogColor);
    }
  };
}

// Run after weather and road shaders are installed, on the new course objects only.
export function prepareScenery(roots,light,sun,low){
  const shadows=light.castShadow&&!low;
  const materials=new Set();
  for(const root of roots)root.traverse(object=>{
    if(!object.isMesh)return;
    for(const m of Array.isArray(object.material)?object.material:[object.material]){
      if(m.isMeshBasicMaterial||m.isMeshLambertMaterial||m.isMeshStandardMaterial)materials.add(m);
    }
  });
  for(const m of materials)stabilize(m,shadows,low);

  // Anchor the light-space pixel grid to the world. Moving the map by
  // whole texels keeps fine leaf and fence shadows from crawling.
  const {camera,mapSize}=light.shadow;
  const right=new Vector3().crossVectors(light.up,sun).normalize();
  const up=new Vector3().crossVectors(sun,right).normalize();
  const dx=(camera.right-camera.left)/mapSize.x,dy=(camera.top-camera.bottom)/mapSize.y;
  function snap(target,axis,step){
    const coord=target.dot(axis);
    target.addScaledVector(axis,Math.round(coord/step)*step-coord);
  }
  return (position,ahead)=>{
    const target=light.target.position.copy(position);
    if(ahead)target.addScaledVector(ahead,30);
    if(shadows){
      snap(target,right,dx);
      snap(target,up,dy);
    }
    light.position.copy(target).addScaledVector(sun,380);
  };
}
