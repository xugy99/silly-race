import * as T from 'three';
import { WIDTH, HEIGHT } from './garage.js';

// Capture the empty bay once. Its ceiling lights and wall openings are then
// visible in paint, glass and polished alloy even as the car rotates.
export async function makeShowroom(renderer,sky,low){
  const scene=new T.Scene();
  scene.background=sky;
  const steel=new T.MeshStandardMaterial({color:0x252831,metalness:.68,roughness:.36});
  const dark=new T.MeshStandardMaterial({color:0x11151d,roughness:.74});
  const white=new T.MeshBasicMaterial({color:new T.Color(5,5.1,5.4)});
  const orange=new T.MeshBasicMaterial({color:new T.Color(4,.47,.085)});
  const cube=new T.BoxGeometry();
  function block(w,h,d,x,y,z,material){
    const mesh=new T.Mesh(cube,material);
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);scene.add(mesh);
    return mesh;
  }
  const floorTex=await new T.TextureLoader().loadAsync('./assets/concrete-diff.jpg');
  floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;
  floorTex.repeat.set(10,10);floorTex.colorSpace=T.SRGBColorSpace;
  floorTex.anisotropy=8;
  const flooring=new T.MeshStandardMaterial({
    color:0x303746,map:floorTex,roughness:.40,metalness:.22,envMapIntensity:.42
  });
  const floor=new T.Mesh(new T.PlaneGeometry(46,46),flooring);
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;
  scene.add(floor);
  block(34,.3,32,0,5.6,0,dark);
  const wall=new T.MeshStandardMaterial({color:0x1a1f29,roughness:.66});
  for(const side of [-1,1]){
    block(32,6,.25,0,2.75,side*13,wall);
    block(.3,6,27,side*15,2.75,0,dark);
    for(const x of [-12,-8,-4,0,4,8,12]){
      block(.24,5.6,.38,x,2.75,side*12.75,steel);
      block(.05,3.65,.06,x,2.76,side*12.52,side===1?steel:orange);
    }
    for(let i=0;i<11;i++){
      const y=.49+i*.395;
      block(30,.026,.09,0,y,side*12.84,dark);
    }
    for(const y of [.32,3.48,3.55])block(30,.038,.14,0,y,side*12.48,orange);
    for(const x of [1.75,4.7,8.5,12]){
      block(.96,.22,26,x*side,5.36,0,steel);
      for(const z of [-9,-3,3,9])block(.67,.045,5.6,x*side,5.22,z,white);
    }
  }
  // Steel trusses and backlit inspection panels.
  for(let z=-12;z<=12;z+=3){
    block(30,.27,.14,0,5.11,z,steel);
    block(.42,5.32,.33,-10,2.65,z,steel);
    block(.095,2.6,.07,-9.75,2.59,z,white);
    block(.11,.52,.07,-9.75,.94,z,orange);
    if(z<12){
      block(.095,3.7,2.76,-10.2,2.71,z+1.5,wall);
      for(let j=0;j<5;j++)block(.11,.043,2.8,-10.12,1.17+j*.75,z+1.5,steel);
    }
  }
  for(const x of [-4.75,4.75]){
    block(.047,.003,19,x,.002,0,orange);
    block(.022,.003,19,x+.14,.002,0,steel);
  }
  for(let i=-3;i<=3;i++){
    block(27,.002,.009,0,.001,2.7*i,steel);
    block(.009,.002,23,2.7*i,.001,0,steel);
  }
  block(.36,.69,26,-10,.34,0,steel);
  block(.14,.045,26,-9.79,.67,0,orange);
  // Recessed rails and pools of light on the walls of the inspection bay.
  for(const z of [1.5,4.5,7.5,10.5]){
    block(.06,.08,2.1,-9.74,3.93,z,white);
    block(.06,.032,2.1,-9.74,1.18,z,steel);
  }
  const wash=new T.PointLight(0x6daaff,34,10);
  wash.position.set(-6,3.6,5.5);
  const stripLight=new T.PointLight(0xff5e15,14,7);
  stripLight.position.set(-6,.72,9.8);
  scene.add(wash,stripLight);
  const fill=new T.HemisphereLight(0xdfe9ff,0x53443b,1.1);
  scene.add(fill);
  const key=new T.DirectionalLight(0xffe1cb,2.35);
  key.position.set(5,7,-4);
  key.castShadow=!low;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.3,far:25});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.009;key.shadow.bias=-.00012;
  scene.add(key);
  const rim=new T.DirectionalLight(0x98caff,1.95);rim.position.set(-6,5,1);scene.add(rim);
  const pmrem=new T.PMREMGenerator(renderer);
  const probe=pmrem.fromScene(scene,.022,.1,60);
  scene.environment=probe.texture;
  pmrem.dispose();
  scene.fog=new T.FogExp2(0x101927,.021);
  const pivot=new T.Group();scene.add(pivot);
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,opacity:.83,color:0x030406
  }));
  const mat=shadow.material;
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=1.0-smoothstep(0.34,1.0,length(vUv*2.-1.));\n#include <opaque_fragment>');
  };
  mat.defines={USE_UV:''};
  shadow.rotation.x=-Math.PI/2;
  shadow.position.y=.009;
  pivot.add(shadow);
  // Keep the paint reflections and lighting in both garage views.
  // The combined view frames the vehicle separately from the track.
  const vehicleScene=new T.Scene();
  vehicleScene.environment=scene.environment;
  const vehicleKey=key.clone();vehicleKey.castShadow=false;
  vehicleScene.add(fill.clone(),vehicleKey,rim.clone());
  const closeUp=new T.PerspectiveCamera(30,1,.1,100);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let distance,height,aim,turn=-.105,drag=null;
  const subjects=new WeakMap();
  let currentGroup=null;
  const artVersion=new WeakMap();
  const corners=[],projected=new T.Box3(),point=new T.Vector3(),transform=new T.Matrix4();
  // Fit the solid parts, excluding transparent contact shadows and hidden
  // cockpit parts. Cache the local dimensions as the user cycles tracks.
  function frameBody(group){
    if(!subjects.has(group)){
      const box=new T.Box3(),part=new T.Box3();
      group.updateWorldMatrix(true,true);
      const inverse=group.matrixWorld.clone().invert();
      group.traverseVisible(o=>{
        if(!o.isMesh || o.material.depthWrite===false)return;
        const source=o.isInstancedMesh?o:o.geometry;
        if(!source.boundingBox)source.computeBoundingBox();
        transform.multiplyMatrices(inverse,o.matrixWorld);
        box.union(part.copy(source.boundingBox).applyMatrix4(transform));
      });
      subjects.set(group,box);
    }
    const {min,max}=subjects.get(group);
    corners.length=0;
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      corners.push(new T.Vector3(x,y,z));
    }
  }
  function rotate(){
    pivot.rotation.y=turn+(motion.matches?0:.12*Math.sin(performance.now()*.00038));
  }
  const menu=document.getElementById('menu');
  const events=new AbortController();
  const {signal}=events;
  menu.addEventListener('pointerdown',event=>{
    if(!event.target.closest('#carStage') || !event.isPrimary)return;
    drag={x:event.clientX,turn};
    menu.setPointerCapture(event.pointerId);
  },{signal});
  menu.addEventListener('pointermove',event=>{
    if(drag)turn=drag.turn+(event.clientX-drag.x)*.009;
  },{signal});
  menu.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  return {
    scene,
    dispose(){
      events.abort();
      pivot.remove(currentGroup);
      scene.add(pivot);
      const resources=new Set([probe,floorTex,key.shadow]);
      scene.traverse(o=>{
        if(o.geometry)resources.add(o.geometry);
        if(o.material)resources.add(o.material);
      });
      for(const resource of resources)resource.dispose();
      scene.clear();
    },
    show(car){
      const {group,v}=car;
      const kind=car.kind==='mclaren'?'f1':car.kind;
      if(currentGroup!==group&&currentGroup?.parent===pivot)pivot.remove(currentGroup);
      currentGroup=group;
      const truck=kind==='truck',duck=kind==='duck';
      pivot.add(group);group.position.set(0,0,0);group.rotation.set(0,0,0);
      distance=kind==='pelican'?9.65:truck?16.8:duck?7.58:car.pig?8.65:car.kind==='f1'?11.2:kind==='f1'?10.65:kind==='van'?10.8:9.44;
      if (artVersion.get(group)!==group.userData.vehicleArt) {
        subjects.delete(group);
        artVersion.set(group,group.userData.vehicleArt);
      }
      frameBody(group);
      height=truck?2.49:duck?1.31:kind==='f1'?1.44:1.58;
      aim=kind==='pelican'?1.32:truck?1.47:duck?.85:car.pig?.88:kind==='van'?.84:.67;
      shadow.scale.set(v.wheelX*3.7,truck?10.6:duck?2.79:v.base+2.86,1);
    },
    renderVehicle(rect){
      if(!rect.width||!rect.height)return;
      if(pivot.parent!==vehicleScene)vehicleScene.add(pivot);
      rotate();
      closeUp.aspect=rect.width/rect.height;
      closeUp.position.set(.777*distance,height+.064*distance,-.63*distance);
      closeUp.zoom=1;
      closeUp.lookAt(0,aim,0);
      closeUp.updateProjectionMatrix();
      // Project the corners after rotation so a long truck and a tall
      // kart both fit inside the vehicle stage.
      closeUp.updateMatrixWorld();
      pivot.updateMatrix();
      transform.multiplyMatrices(closeUp.projectionMatrix,closeUp.matrixWorldInverse).multiply(pivot.matrix);
      projected.makeEmpty();
      for(const v of corners)projected.expandByPoint(point.copy(v).applyMatrix4(transform));
      const {min,max}=projected;
      closeUp.zoom=Math.min(1.84/(max.x-min.x),1.67/(max.y-min.y));
      closeUp.updateProjectionMatrix();
      closeUp.projectionMatrix.elements[8]=(min.x+max.x)*.5*closeUp.zoom;
      closeUp.projectionMatrix.elements[9]=(min.y+max.y)*.5*closeUp.zoom;
      closeUp.projectionMatrixInverse.copy(closeUp.projectionMatrix).invert();
      const y=HEIGHT-rect.bottom;
      renderer.setViewport(rect.left,y,rect.width,rect.height);
      renderer.setScissor(rect.left,y,rect.width,rect.height);
      renderer.setScissorTest(true);
      renderer.autoClear=false;
      renderer.clearDepth();
      renderer.render(vehicleScene,closeUp);
      renderer.autoClear=true;
      renderer.setScissorTest(false);
      renderer.setViewport(0,0,WIDTH,HEIGHT);
    },
    frame(camera){
      if(pivot.parent!==scene)scene.add(pivot);
      rotate();
      const radius=distance*.79;
      camera.position.set(.777*radius,height+.28,-.63*radius);
      camera.lookAt(0,aim,0);
      camera.fov=34;camera.updateProjectionMatrix();
      // Lens shift keeps the car to the right of its specs.
      camera.projectionMatrix.elements[8]=-.218;
      camera.projectionMatrix.elements[9]=-.15;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  };
}
