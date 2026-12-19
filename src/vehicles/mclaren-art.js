import {cockpit} from './mclaren-cockpit.js';
import {
  BoxGeometry, CircleGeometry, TorusGeometry, CubeCamera, DepthTexture, DoubleSide, MeshDepthMaterial,
  OrthographicCamera, WebGLRenderTarget, HalfFloatType, LinearMipmapLinearFilter, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, WebGLCubeRenderTarget,
  Box3, BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Vector3 } from 'three';

const asset = './assets/vehicle-previews/mclaren-mcl39.glb';


function displayMesh(source, matrix, geometry=source.geometry) {
  const mesh = new Mesh(geometry, source.material);
  mesh.name=source.material.name;
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(matrix);
  mesh.castShadow = true;
  if(!mesh.name.startsWith('wheel_'))mesh.layers.enable(6);
  mesh.receiveShadow = true;
  return mesh;
}

function splitAxle(node, alignment) {
  const point = new Vector3();
  const result = [new Group(),new Group()];
  node.traverse(source => {
    if (!source.isMesh) return;
    const geo = source.geometry;
    const positions = geo.attributes.position;
    const indices = geo.index;
    const count = indices?.count ?? positions.count;
    const world = new Matrix4().multiplyMatrices(alignment, source.matrixWorld);
    const transformedX = i => point.fromBufferAttribute(positions,i).applyMatrix4(world).x;
    const sides = [[],[]];
    for (let i=0;i<count;i+=3) {
      const a=indices?.getX(i)??i, b=indices?.getX(i+1)??i+1, c=indices?.getX(i+2)??i+2;
      const side = transformedX(a)+transformedX(b)+transformedX(c) < 0 ? 0 : 1;
      sides[side].push(a,b,c);
    }
    for (const [side, part] of sides.entries()) {
      if (!part.length) continue;
      const half = new BufferGeometry();
      for (const [key, attribute] of Object.entries(geo.attributes)) half.setAttribute(key,attribute);
      half.setIndex(part);
      half.boundingBox=new Box3();
      for (const index of part) half.boundingBox.expandByPoint(point.fromBufferAttribute(positions,index));
      result[side].add(displayMesh(source,world,half));
    }
  });
  if (result.some(group=>!group.children.length)) throw new Error('Incomplete McLaren axle');
  return result;
}

// The front tires in the MCL39 file already lean in by 2.5 degrees.
// Factor that out of the geometry so it stays fixed while the hub spins.
function fitWheel(car,old,art,winglet) {
  const pivot=old.parent;
  const tire=art.children.find(o=>o.name.endsWith('_tire'));
  const bounds=new Box3();
  const {index,attributes}=tire.geometry;
  const vertex=new Vector3();
  for(let i=0;i<index.count;i++){
    bounds.expandByPoint(vertex.fromBufferAttribute(attributes.position,index.getX(i)).applyMatrix4(tire.matrix));
  }
  const center=bounds.getCenter(new Vector3());
  const lean=old.userData.front?Math.sign(center.x)*2.5*Math.PI/180:0;
  const shift=new Matrix4().makeTranslation(-center.x,-center.y,-center.z);
  pivot.position.copy(center);
  const pad=car.pads.find(p=>p.parent===pivot);
  pad.position.y=.013-center.y;
  if(winglet){
    // The aero blade follows the steering upright, never the tread.
    for(const mesh of winglet.children)mesh.matrix.premultiply(shift);
    pivot.add(winglet);
  }
  const unlean=new Matrix4().makeRotationZ(-lean).multiply(shift);
  for(const mesh of art.children)mesh.matrix.premultiply(unlean);
  // Axial distance stays still under spin. Use it for circumferential
  // wear bands that remain legible when tread grain blurs at speed.
  const tread=new BufferAttribute(new Float32Array(attributes.position.count),1);
  for(let i=0;i<tread.count;i++){
    tread.setX(i,vertex.fromBufferAttribute(attributes.position,i).applyMatrix4(tire.matrix).x);
  }
  tire.geometry.setAttribute('tread',tread);
  art.userData={...old.userData,radius:(bounds.max.z-bounds.min.z)*.5};
  art.rotation.set(old.rotation.x,0,lean,'ZXY');
  pivot.add(art);
  pivot.remove(old);
  car.spinners[car.spinners.indexOf(old)]=art;
}

// The base colour map packs papaya paint, carbon and decals together.
// Preserve the original art and vary the optical finish across that map.
function lacquer(material,lighting) {
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_physical_fragment>',`
        float paint=smoothstep(.07,.4,diffuseColor.r-max(diffuseColor.b,diffuseColor.g));
        float carbon=1.-smoothstep(.009,.09,max3(diffuseColor.rgb));
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.5,.81,.34),paint);
        metalnessFactor*=1.-paint*.85;
        roughnessFactor=clamp(.076+roughnessFactor+.12*carbon,.18,.8);
        #include <lights_physical_fragment>
        material.clearcoat*=1.-carbon*.56;
        material.clearcoatRoughness+=.09*carbon;
        material.specularColor*=mix(.82,.47,carbon);`);
    if(!lighting)return;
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
      vec3 radianceCar=textureLod(trackEnv,ray,.45+1.42*carbon).rgb;
      vec3 brdf=EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0,
        material.clearcoatF90,material.clearcoatRoughness);
      clearcoatSpecularIndirect=brdf*min(radianceCar,vec3(3.5))*openSky;
    `);
  };
  material.customProgramCacheKey=()=>lighting?'track-paint':'garage-paint';
  material.needsUpdate=true;
}

// Keep the original normal, metal and roughness maps. The paint gets a
// second, smooth specular layer. The carbon and rubber stay more diffuse.
function finish(car,model){
  const paint=new Set(['main_body','rear_wing','front_wing','halo','mirror','cam_tbone_misc','front_wheel_windlet']);
  const coats=[],rubber=[];
  const materials=new Map();
  // The two wheel halves share materials but are no longer body children.
  for(const root of [model,...car.spinners.map(w=>w.parent)])root.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.name)return;
    const m=mesh.material;
    if(materials.has(m)){mesh.material=materials.get(m);return;}
    materials.set(m,m);
    if(paint.has(m.name)){
      const clear=new MeshPhysicalMaterial();
      MeshStandardMaterial.prototype.copy.call(clear,m);
      clear.defines.PHYSICAL='';
      clear.clearcoat=.94;clear.clearcoatRoughness=.136;
      clear.roughness=1.08;clear.metalness=.64;clear.envMapIntensity=.49;
      clear.color.setRGB(1.12,.98,.94);
      clear.normalScale.multiplyScalar(.73);
      lacquer(clear);
      materials.set(m,clear);
      mesh.material=clear;
      coats.push(clear);
    }else if(m.name.endsWith('_tire')){
      m.envMapIntensity=.67;
      m.normalScale.set(.46,.46);
      m.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float tread; varying float across;\n'+
          shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nacross=tread;');
        shader.fragmentShader='varying float across;\n'+
          shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float grain=sin(across*230.)*.39+sin(across*137.)*.21;
            grain+=sin(across*1009.)*.4*(1.-smoothstep(.0004,.003,fwidth(across)));
            float wear=1.-smoothstep(.064,.142,abs(across));
            diffuseColor.rgb*=1.+wear*(.52+.38*grain);
            roughnessFactor=clamp(.39+.75*roughnessFactor-wear*(.056+.06*grain),.31,.87);`);

      };
      rubber.push(m);
    }else{
      m.envMapIntensity=.63;
      if(m.name==='suspensions')m.roughness=2.4;
      if(m.name==='exthaust'){
        // Blacken the cut end of the exhaust. Leave the heat tint on its lip.
        const outlet=new Mesh(new CircleGeometry(.056,48),new MeshBasicMaterial({color:0x060508}));
        outlet.position.set(0,.471,2.404);
        const lip=new Mesh(new TorusGeometry(.057,.003,8,48),
          new MeshStandardMaterial({color:0x8d8179,metalness:.82,roughness:.29}));
        outlet.add(lip);
        car.chassis.add(outlet);
      }
    }
  });
  car.helmet.material.color.set(0xff6709);
  car.helmet.material.envMapIntensity=.62;
  car.helmet.scale.set(.89,.95,1.08);
  car.helmet.position.set(0,.861,-.187);
  // Under braking the central rear LED cluster brightens. It follows the
  // sprung chassis, including pitch and roll, independently of wheel spin.
  const light=new MeshBasicMaterial({color:0x480609});
  const panel=new Mesh(new BoxGeometry(.109,.178,.038),new MeshStandardMaterial({color:0x161516}));
  const end=new Box3();
  for(const part of model.children){
    if(part.material.name==='main_body'){
      part.geometry.computeBoundingBox();
      end.copy(part.geometry.boundingBox).applyMatrix4(part.matrix);
    }
  }
  panel.position.set(0,.336,end.max.z-.015);
  panel.scale.setScalar(.72);
  const lens=new BoxGeometry(.024,.025,.012);
  for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
    const led=new Mesh(lens,light);
    led.position.set(i*.031,j*.032,.023);
    panel.add(led);
  }
  car.chassis.add(panel);
  // Narrow rear lamps mounted on the two vertical wing endplates.
  const strip=new BoxGeometry(.016,.119,.007);
  for(const side of [-1,1]){
    const lamp=new Mesh(strip,light);
    lamp.position.set(.56*side,.77,2.501);
    car.chassis.add(lamp);
  }
  for(const pad of car.pads){
    if(pad.parent===car.group)pad.scale.set(1.22,1.16,1);
    else pad.scale.set(1.43,1.38,1);
  }
  car.setBrakeLights=brake=>light.color.setRGB(brake?8:.21,brake ? .029 : .002,.001);
  car.updateFinish=(speed,load)=>{
    car.helmet.rotation.z=-.088*load.roll;
    car.helmet.rotation.x=.066*load.load;
    // A rotating tire's fine surface detail averages out at speed.
    const spin=Math.min(1,speed/42);
    for(const m of rubber)m.normalScale.setScalar(.46-.39*spin);
  };
  let capture;
  car.trackReflections=(renderer,scene,sun)=>capture??=reflectionProbe(renderer,scene,car.group,coats,sun);
}

function reflectionProbe(renderer,scene,group,coats,sun){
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
    m.envMapIntensity=.49;
    lacquer(m,lighting);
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

export async function fitMcLaren(car, anisotropy, progress) {
  const {GLTFLoader}=await import('../../assets/three-r160/loaders/GLTFLoader.js');
  const {scene}=await new GLTFLoader().loadAsync(asset,progress);
  scene.traverse(node=>{
    if(!node.isMesh)return;
    for(const material of [node.material].flat()){
      for(const map of [material.map,material.normalMap,material.roughnessMap]){
        if(map)map.anisotropy=Math.min(8,anisotropy);
      }
    }
  });
  scene.updateMatrixWorld(true);
  const front = scene.getObjectByName('front_tire_8');
  const rear = scene.getObjectByName('rear_tire_7');
  if (!front || !rear || !car.chassis) throw new Error('Missing McLaren body or axle rig');
  const rotate = new Matrix4().makeRotationY(Math.PI);
  const frontBox = new Box3().setFromObject(front,true).applyMatrix4(rotate);
  const rearBox = new Box3().setFromObject(rear,true).applyMatrix4(rotate);
  const frontZ = frontBox.getCenter(new Vector3()).z;
  const rearZ = rearBox.getCenter(new Vector3()).z;
  const scale = (car.v.wheelRZ-car.v.wheelFZ)/(rearZ-frontZ);
  if (!(scale > .8 && scale < 1.2)) throw new Error('Unexpected McLaren wheelbase');
  const align = new Matrix4().makeTranslation(
    0, -scale * Math.min(frontBox.min.y,rearBox.min.y), car.v.wheelFZ-scale*frontZ
  ).multiply(new Matrix4().makeScale(scale,scale,scale)).multiply(rotate);
  const body = new Group();
  body.name = 'McLaren-textured-chassis';
  let blades;
  scene.traverse(source => {
    if (!source.isMesh) return;
    for (let p=source.parent;p;p=p.parent) if (p===front||p===rear) return;
    if(source.material.name==='front_wheel_windlet'){blades=splitAxle(source,align);return;}
    body.add(displayMesh(source,new Matrix4().multiplyMatrices(align,source.matrixWorld)));
  });
  if (!body.children.some(mesh=>mesh.material.map)) throw new Error('McLaren livery missing');
  const mounts = [];
  for (const [node,isFront] of [[front,true],[rear,false]]) {
    const wheels=car.spinners.filter(spinner=>spinner.userData.front===isFront).sort((a,b)=>a.parent.position.x-b.parent.position.x);
    if (wheels.length!==2) throw new Error('Unexpected F1 wheel rig');
    const art = splitAxle(node,align);
    for (const [i,old] of wheels.entries()) mounts.push({old,art:art[i],winglet:isFront?blades[i]:null});
  }

  for (const part of car.bodyArt) part.visible=false;
  car.chassis.add(body);
  for(const {old,art,winglet} of mounts)fitWheel(car,old,art,winglet);
  cockpit(car);
  finish(car,body);
  car.group.userData.vehicleArt='mclaren';
}
