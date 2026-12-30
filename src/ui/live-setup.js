import {arcade,modern} from '../edition.mjs';
import * as T from 'three';
import {corners,groundBicycle,createSightQuery,fitPreviewCamera} from './preview-placement.mjs';
import {loadCourse} from './garage.js';

// Measure the visible silhouette once per pose, in camera space. Lens shift
// keeps the tires above the selector without moving or scaling the model.
function compose(camera,group,page){
  const [x,y,width,height]=modern
    ? (page==='setup'?[.5,.489,.537,.475]:page==='title'?[.64,.58,.58,.6]:[.73,.57,.49,.48])
    : ({
    title:[.755,.69,.47,.48],main:[.674,.70,.37,.43],
    garage:[.686,.51,.56,.535],track:[.68,.53,.49,.46],
    options:[.752,.61,.44,.46],graphics:[.75,.63,.42,.4]
  })[page]??[.77,.644,.427,.48];
  const extent=new T.Box2(),v=new T.Vector3(),m=new T.Matrix4();
  const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  group.traverseVisible(o=>{
    const a=o.geometry?.attributes.position;
    if(!o.isMesh||!a||o.material?.isShadowMaterial)return;
    m.multiplyMatrices(projection,o.matrixWorld);
    const step=Math.max(1,Math.floor(a.count/1200));
    for(let i=0;i<a.count;i+=step)extent.expandByPoint(v.fromBufferAttribute(a,i).applyMatrix4(m));
  });
  if(extent.isEmpty())return;
  const size=extent.getSize(new T.Vector2()),mid=extent.getCenter(new T.Vector2());
  const zoom=Math.min(2*width/size.x,2*height/size.y,3);
  const e=camera.projectionMatrix.elements;
  e[0]*=zoom;e[5]*=zoom;
  e[8]=(mid.x+e[8])*zoom+1-2*x;e[9]=(mid.y+e[9])*zoom+2*y-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// One renderer, one active world and at most one preparing world. Car ownership
// stays with the garage cache. Never dispose vehicle resources with scenery.
export function makeLiveSetup(renderer, status, stage, {createLighting,createCourseWorld,postcards=[],rivals}) {
  let active=null, requested=null, running=null, stopped=false, car=null, elapsed=0;
  let carLoading=false, orbit=0, drag=null,staged=null, lastValid=null, failed=null;
  let rival=null,rivalRequest=null;
  function showRival(page,subject){
    if(!rivals||(page!=='title'&&page!=='main'))return;
    const kind=car.kind==='manta'?'comet':'manta';
    if(rivalRequest!==kind){
      if(rival)rivals.release(rival);
      rival=null;rivalRequest=kind;
      rivals.load(kind).then(model=>{
        if(stopped||rivalRequest!==kind||rival)rivals.release(model);
        else rival=model;
      }).catch(error=>console.warn('Menu rival unavailable',error));
    }
    if(!rival)return;
    const front=page==='title',group=rival.group;
    const pose=active.track.trackPose(subject.s+(front?-4.8:14),front?3.5:-1.6,group.position);
    group.rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ');
    active.scene.add(group);
  }
  const events=new AbortController(),signal=events.signal;
  stage?.addEventListener('pointerdown',event=>{
    if(stage.closest('[data-page]')?.dataset.page==='track3d'||!event.isPrimary)return;
    drag={x:event.clientX,orbit};stage.setPointerCapture(event.pointerId);event.stopPropagation();
  },{signal});
  stage?.addEventListener('pointermove',event=>{if(drag)orbit=drag.orbit+(event.clientX-drag.x)*.006;},{signal});
  stage?.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  const motion={roll:0,load:0};
  const camera=new T.PerspectiveCamera(modern?45:34,1280/720,.065,9000);
  function release(entry) {
    if(!entry)return;
    if(car?.group.parent===entry.scene)car.group.removeFromParent();
    entry.environmentTarget?.dispose();
    entry.world?.cityRoad?.dispose();
    const resources=new Set(entry.environments??[]);
    entry.scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.isInstancedMesh)resources.add(o);
      if(o.shadow)resources.add(o.shadow);
      for(const m of [o.material].flat())if(m){
        resources.add(m);
        for(const value of Object.values(m))if(value?.isTexture)resources.add(value);
        for(const u of Object.values(m.uniforms??{}))if(u.value?.isTexture)resources.add(u.value);
      }
    });
    if(entry.scene.environment)resources.add(entry.scene.environment);
    for(const resource of resources)resource.dispose();
    entry.scene.clear();
  }
  async function drain() {
    while(!stopped&&requested&&requested.key!==active?.key){
      // Discard an unshown candidate before allocating its replacement. Keep
      // only the last successfully drawn world while the next one prepares.
      if(active!==lastValid){release(active);active=lastValid;staged=active?.validStaged??null;}
      const options=requested, scene=new T.Scene();
      const entry={...options,scene,environments:new Set(),views:new WeakMap()};
      scene.fog=arcade ? new T.FogExp2(0xc3ebff,.0009) : new T.FogExp2(0xaa8584,.00174);
      const started=performance.now();
      status.textContent='Preparing circuit…';status.hidden=false;
      try {
        const lighting=await createLighting({...options,scene,renderer,camera,solo:true,livePreview:true});
        if(scene.environment)entry.environments.add(scene.environment);
        await loadCourse(T.DefaultLoadingManager,()=>{
          entry.world=createCourseWorld({...options,...lighting,scene,renderer,livePreview:modern,GRID_SIZE:1,gridSlot:()=>({s:10,lat:0})});
        },()=>{});
        // Only this disposable preview world is modified; race materials are separate.
        entry.world.cityRoad?.mainView(false);
        if(lighting.dirLight){
          if(arcade){
            entry.shadow=lighting.dirLight.shadow;
            entry.shadow.autoUpdate=false;
          }
          lighting.dirLight.shadow.bias=-.00002;
          lighting.dirLight.shadow.normalBias=.004;
          lighting.dirLight.castShadow=!options.LOWFX;
          Object.assign(lighting.dirLight.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:300,far:460});
          lighting.dirLight.shadow.camera.updateProjectionMatrix();
        }
        if(!arcade){
          const road=scene.getObjectByName('racing-surface');
          if(road&&['city','neon','orbit'].includes(options.courseKey)){
            const previous=road.material;road.material=previous.clone();previous.dispose();
            road.material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=max(roughnessFactor,.58);');};
            road.material.customProgramCacheKey=()=> 'menu-damp-road-v1';
            road.material.roughness=.78;road.material.metalness=.02;road.material.envMapIntensity=.22;road.receiveShadow=true;
          }
          if(lighting.dirLight&&options.courseKey==='blossom'&&options.conditions.time==='day'&&options.conditions.weather==='clear'){
            lighting.dirLight.color.set(0xfff2db);lighting.dirLight.intensity=3.5;
            scene.traverse(o=>{if(o.isHemisphereLight){o.intensity=1.5;o.color.set(0xdcecff);o.groundColor.set(0x8c8067);}});
            const sky=scene.getObjectByName('sky');
            if(sky?.material){const old=sky.material;sky.material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
              vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
              fragmentShader:'varying vec3 p;void main(){float h=smoothstep(0.,.8,normalize(p).y);gl_FragColor=vec4(mix(vec3(.72,.81,.88),vec3(.19,.42,.69),h),1.);}'
            });if(old.map)entry.environments.add(old.map);old.dispose();}
            scene.fog.color.set(0xb8ccdb);scene.fog.density=.0012;
          }
        }
        if(stopped||requested.key!==options.key){release(entry);continue;}
        // Compile the complete world before replacing the last valid scene.
        await renderer.compileAsync(scene,camera);
        if(stopped||requested.key!==options.key){release(entry);continue;}
        entry.sight=createSightQuery(scene,camera,{partition:modern});
        if(active!==lastValid)release(active);active=entry;elapsed=0;failed=null;
        active.loadMs=performance.now()-started;
        active.captureEnvironment=!arcade;staged=null;
        status.hidden=!carLoading;
        if(carLoading)status.textContent='Preparing car…';
      } catch(error) {
        release(entry);status.textContent='Preview unavailable — choose another circuit';
        console.error('Live setup preview',error);
        break;
      }
    }
  }
  function pose() {
    if(!active||!car)return null;
    active.scene.add(car.group);
    const track=active.track,s=staged?.s??90,idx=track.sToIdx(s);
    const angles=track.trackPose(s,modern?Math.min(2.73,active.CFG.trackHalfWidth-3.65):0,car.group.position);
    car.group.rotation.set(0,angles.yaw+(modern?.68:0),0,'YXZ');car.group.rotation.x=angles.pitch;car.group.rotation.z=angles.roll;
    if(staged?.rotation){car.group.quaternion.copy(staged.rotation);car.group.position.y+=staged.dy;}
    return {pos:car.group.position,yaw:angles.yaw,idx,s,speed:0,car,motion};
  }
  return {
    request(options){
      const key=[options.courseKey,options.conditions.time,options.conditions.weather].join('/');
      if(requested?.key===key)return;
      requested={...options,CFG:{...options.CFG},conditions:{...options.conditions},key};
      if(!running)running=drain().finally(()=>{running=null;});
    },
    loadingCar(on){carLoading=on;if(on){status.hidden=false;status.textContent='Preparing car…';}else if(!running)status.hidden=true;},
    async ready(){await running;},
    show(next){if(car!==next){car?.group.removeFromParent();staged=null;failed=null;}car=next;},
    owns(candidate){return candidate===car;},
    render(dt,page){
      const attempt=[requested?.key,car?.group.uuid,page,orbit].join('|');
      if(failed===attempt)return;
      const savedPose=car?{position:car.group.position.clone(),rotation:car.group.quaternion.clone()}:null;
      try {
      const subject=pose();if(!subject)return;
      elapsed+=Math.min(dt,.05);
      const shift=['main','event','options','graphics'].includes(page)?-.42:0;
      // Cache only three poses per car. Revisiting a menu should not run
      // the same ray tests again. Keep the title and main camera angles independent of dragging.
      const viewOrbit=arcade&&(page==='main'||page==='title')?0:orbit;
      const framing=page==='main'||page==='title'?page:'front';
      let views=active.views.get(car);
      if(!views){views=new Map();active.views.set(car,views);}
      if(arcade&&staged?.page!==page){
        const saved=views.get(framing);
        if(saved?.orbit===viewOrbit){
          staged={...saved,page,lens:null};
          pose();
        }
      }
      if(!staged||staged.page!==page||(!drag&&staged.orbit!==viewOrbit)){
        let best=null;
        const lake=active.courseKey==='lake';
        const stations=modern?[118,112,105]:arcade&&lake&&page==='main'?[380,90,160,260]:[90,160,260,380];
        for(const s of stations){
          staged={s};pose();const y=car.group.position.y;
          const grounding=groundBicycle(car,active.scene.getObjectByName('racing-surface'));
          const rotation=car.group.quaternion.clone(),dy=car.group.position.y-y;
          const box=new T.Box3().setFromObject(car.group);if(box.isEmpty())box.setFromCenterAndSize(car.group.position,new T.Vector3(2,1,4));
          active.scene.updateMatrixWorld(true);
          const offsets=modern?[.095,.01,-.13,.23]:arcade ? [page==='main'?Math.PI-.06:page==='title' ? .23 : -.64,-.45,.45,-.25,.25,-.12,.12]
            : [-.45,.45,-.25,.25,-.12,.12];
          for(const offset of offsets){
            const yaw=active.track.yaw[active.track.sToIdx(s)],angle=yaw+offset+viewOrbit;
            fitPreviewCamera(camera,box,angle,arcade?0:shift,arcade,modern?.063:.15);
            let nearest=0,nearestDistance=Infinity;
            active.track.pos.forEach((p,i)=>{const d=(p.x-camera.position.x)**2+(p.z-camera.position.z)**2;if(d<nearestDistance){nearestDistance=d;nearest=i;}});
            const lateral=Math.abs(camera.position.clone().sub(active.track.pos[nearest]).dot(active.track.right[nearest]));
            const blocked=active.sight.blocked(car,camera.position,[box.getCenter(new T.Vector3()),...corners(box)]);
            const score=blocked*100+Math.max(0,lateral-active.CFG.trackHalfWidth+1)*10;
            if(!best||score<best.score)best={s,angle,rotation,dy,grounding,box,score,blocked,lateral,orbit:viewOrbit,page,framing};
            if(score===0)break;
          }
          if(best.score===0)break;
        }
        staged=best;
        if(arcade)views.set(framing,staged);
        else active.captureEnvironment=true;
        pose();
        // The last candidate may not be the winner. Seat its contact pads on
        // the chosen road too, while preserving the selected rigid transform.
        if(car.kind==='pelican'){
          const y=car.group.position.y,proof=groundBicycle(car,active.scene.getObjectByName('racing-surface'));
          staged.dy+=car.group.position.y-y;staged.rotation.copy(car.group.quaternion);
          if(proof?.valid)staged.grounding={...staged.grounding,after:proof.after};
        }
      }
      if(arcade){
        if(!staged.lens){
          fitPreviewCamera(camera,staged.box,staged.angle,0,true,modern?.063:.15);
          car.group.updateMatrixWorld(true);
          compose(camera,car.group,page);
          staged.lens=camera.projectionMatrix.clone();
          staged.eye=camera.position.clone();staged.aim=camera.quaternion.clone();
        }
        camera.position.copy(staged.eye);camera.quaternion.copy(staged.aim);
        camera.projectionMatrix.copy(staged.lens);camera.projectionMatrixInverse.copy(staged.lens).invert();
        camera.updateMatrixWorld(true);
      }else{
        fitPreviewCamera(camera,staged.box,staged.angle,shift);
      }
      const placed=pose();Object.assign(subject,placed);
      active.world.frame(subject,subject,elapsed,camera,elapsed);
      if(active.world.cityRoad)active.world.cityRoad.mainView(false);
      if(arcade){
        // Capture one unobstructed track view per world using the existing
        // renderer. Copy before the next draw, without retaining a render target.
        if(postcards.length&&!active.postcard){
          const view=camera.clone();
          fitPreviewCamera(view,staged.box,subject.yaw+Math.PI+.32,0,true);
          if(active.courseKey==='lake'){
            // Look into the first bend from the racing line.
            active.track.trackPose(380,0,view.position);
            view.position.y+=1.65;
            const point=new T.Vector3();
            active.track.trackPose(411,3,point);
            view.lookAt(point);
          }
          view.fov=48;view.updateProjectionMatrix();
          const visible=car.group.visible;
          if(active.shadow)active.shadow.needsUpdate=true;
          car.group.visible=false;
          try{
            renderer.render(active.scene,view);
            for(const canvas of postcards){
              canvas.getContext('2d').drawImage(renderer.domElement,0,0,canvas.width,canvas.height);
              canvas.dataset.course=active.courseKey;canvas.hidden=false;
            }
            active.postcard=true;
          }finally{car.group.visible=visible;}
        }
      }else if(active.captureEnvironment&&!active.LOWFX&&renderer.capabilities?.isWebGL2){
          // A parked scene needs one local reflection capture, not six extra
          // world renders on every menu frame. All cars share this environment.
          const target=new T.WebGLCubeRenderTarget(128,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
          const probe=new T.CubeCamera(.1,4200,target);probe.position.copy(subject.pos);probe.position.y+=1;
          const visible=car.group.visible;car.group.visible=false;
          try{probe.update(renderer,active.scene);}catch(error){target.dispose();throw error;}finally{car.group.visible=visible;}
          if(active.scene.environment&&active.scene.environment!==active.environmentTarget?.texture)active.environments.add(active.scene.environment);
          active.environmentTarget?.dispose();active.environmentTarget=target;active.scene.environment=target.texture;active.captureEnvironment=false;
      }
      if(arcade){
        showRival(page,subject);
        // The sun and cars stay fixed in each pose. Refresh the parked
        // shadows on placement, rival arrival or a graphics setting change.
        if(active.shadow&&renderer.shadowMap.enabled){
          const extra=rival?.group.parent===active.scene?rival:null;
          if(active.shadowPose!==staged||active.shadowRival!==extra||renderer.shadowMap.needsUpdate){
            active.shadow.needsUpdate=true;
            active.shadowPose=staged;
            active.shadowRival=extra;
          }
        }
        try{renderer.render(active.scene,camera);}
        finally{rival?.group.removeFromParent();}
      }else{
        if(!active.LOWFX)car.updateLocalPaintEnvironment?.(renderer,active.scene,'chase',performance.now());
        renderer.render(active.scene,camera);
      }
      if(lastValid!==active){release(lastValid);lastValid=active;}
      active.validStaged=staged;
      } catch(error) {
        // Keep the canvas's last complete frame; do not retry a broken selection
        // every animation frame or let a preview error abort the game's boot.
        failed=attempt;
        if(active!==lastValid){release(active);active=lastValid;}
        staged=active?.validStaged??null;
        if(savedPose){car.group.position.copy(savedPose.position);car.group.quaternion.copy(savedPose.rotation);}
        status.hidden=false;status.textContent='Preview unavailable — choose another car or circuit';
        console.error('Live setup preview render',error);
      }
    },
    get state(){return {course:active?.courseKey,car:car?.kind,requested:requested?.key,loading:!!running,loadMs:active?.loadMs,placement:staged?{station:staged.s,blocked:staged.blocked,cameraLateral:staged.lateral,roadHalfWidth:active.CFG.trackHalfWidth,grounding:staged.grounding,scale:car.group.scale.toArray(),sight:active.sight.stats}:null,memory:{...renderer.info.memory},drawCalls:renderer.info.render.calls};},
    async dispose(){events.abort();stopped=true;if(rival)rivals.release(rival);rival=null;await running;car?.group.removeFromParent();car=null;release(active);if(lastValid!==active)release(lastValid);active=null;lastValid=null;}
  };
}
