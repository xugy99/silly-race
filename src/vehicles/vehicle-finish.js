import {
  CubeCamera, DepthTexture, DoubleSide, MeshDepthMaterial, OrthographicCamera,
  WebGLRenderTarget, HalfFloatType, LinearMipmapLinearFilter, WebGLCubeRenderTarget,
  LoadingManager, Matrix4, Vector3
} from 'three';

export async function loadModel(asset,anisotropy,progress,preview){
  const {GLTFLoader}=await import('../../assets/three-r160/loaders/GLTFLoader.js');
  // An outstanding carousel request must not affect track progress.
  const url=preview?asset.replace('.glb','-garage.glb'):asset;
  const {scene}=await new GLTFLoader(new LoadingManager()).loadAsync(url,progress);
  scene.traverse(node=>{
    if(!node.isMesh)return;
    for(const material of [node.material].flat()){
      for(const map of [material.map,material.normalMap,material.roughnessMap]){
        if(map)map.anisotropy=Math.min(8,anisotropy);
      }
    }
  });
  scene.updateMatrixWorld(true);
  return scene;
}

// Both liveries use the same moving reflections and close-range sun shadows.
// Each finish sets its own clearcoat and the mip level for its reflected ray.
export function reflectCoat(shader,lighting,blur){
  Object.assign(shader.uniforms,lighting);
  shader.vertexShader='varying vec3 shellPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
    shellPos=(modelMatrix*vec4(transformed,1.)).xyz;`);
  shader.fragmentShader=`
    varying vec3 shellPos;
    uniform samplerCube trackEnv;
    uniform sampler2D shellDepth;
    uniform mat4 shellMatrix;
    uniform float ground;
  `+shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
    // Small parts such as the wing mounts are narrower than a pixel
    // on the course shadow map. Sample a second map fitted to the car.
    vec3 nWorld=inverseTransformDirection(geometryNormal,viewMatrix);
    vec3 sunCoord=(shellMatrix*vec4(shellPos+nWorld*.005,1.)).xyz*.5+.5;
    float visibility=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      float z=texture2D(shellDepth,sunCoord.xy+vec2(float(i),float(j))/1024.).x;
      visibility+=smoothstep(-.0015,.00015,z-sunCoord.z);
    }
    visibility/=9.;
    reflectedLight.directDiffuse*=visibility;
    reflectedLight.directSpecular*=visibility;
    clearcoatSpecularDirect*=visibility;
    // Low down, the floor and undertray block most of the skylight.
    float openSky=.26+.74*smoothstep(.06,.69,shellPos.y-ground);
    openSky*=.82+.18*nWorld.y;
    reflectedLight.indirectDiffuse*=openSky;
    reflectedLight.indirectSpecular*=.56*openSky;
    vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    vec3 radianceCar=textureLod(trackEnv,ray,${blur}).rgb;
    vec3 brdf=EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0,
      material.clearcoatF90,material.clearcoatRoughness);
    clearcoatSpecularIndirect=brdf*min(radianceCar,vec3(3.5))*openSky;
  `);
}

export function reflectionProbe(renderer,scene,group,coats,sun,finish){
  if(!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return;
  const target=new WebGLCubeRenderTarget(256,{
    type:HalfFloatType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter
  });
  const probe=new CubeCamera(.16,3800,target);
  const shadow=new WebGLRenderTarget(1024,1024,{depthTexture:new DepthTexture(1024,1024)});
  const view=new OrthographicCamera(-3.3,3.3,3.3,-3.3,1,9);
  view.layers.set(6);
  const depth=new MeshDepthMaterial({side:DoubleSide,colorWrite:false});
  const lighting={
    trackEnv:{value:target.texture},shellDepth:{value:shadow.depthTexture},
    shellMatrix:{value:new Matrix4()},ground:{value:0}
  };
  for(const m of coats){
    finish(m,lighting);
  }
  // Render one face per frame. Refresh all six on the grid and after cuts.
  // The car never samples a render target while it is being written.
  let face=0;
  const last=new Vector3(1e5,0,0);
  return position=>{
    const jump=last.distanceToSquared(position)>625;
    const previous=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    const visible=group.visible,override=scene.overrideMaterial;
    try{
      renderer.shadowMap.autoUpdate=false;
      view.position.copy(position).addScaledVector(sun,5);
      view.lookAt(position);
      renderer.setRenderTarget(shadow);
      scene.overrideMaterial=depth;
      renderer.render(scene,view);
      scene.overrideMaterial=override;
      lighting.shellMatrix.value.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
      lighting.ground.value=position.y;
      group.visible=false;
      probe.position.copy(position);probe.position.y+=.82;
      if(jump)probe.update(renderer,scene);
      else{
        probe.updateMatrixWorld();
        renderer.setRenderTarget(target,face);
        renderer.render(scene,probe.children[face]);
        face=(face+1)%6;
      }
      last.copy(position);
    }finally{
      scene.overrideMaterial=override;
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate=auto;group.visible=visible;
    }
  };
}
