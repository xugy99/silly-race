import * as T from 'three';
import {createLighting} from '../render/lighting.js';
import {createCourseWorld} from '../tracks/course-world.js';
import {corners,groundBicycle,createSightQuery,fitPreviewCamera} from './preview-placement.mjs';
import {loadCourse} from './garage.js';

// One renderer, one active world and at most one preparing world. Car ownership
// stays with the garage cache. Never dispose vehicle resources with scenery.
export function makeLiveSetup(renderer, status, stage) {
  let active=null, requested=null, running=null, stopped=false, car=null, elapsed=0;
  let carLoading=false, orbit=0, drag=null,staged=null, lastValid=null, failed=null;
  const events=new AbortController(),signal=events.signal;
  stage?.addEventListener('pointerdown',event=>{
    if(stage.closest('[data-page]')?.dataset.page==='track3d'||!event.isPrimary)return;
    drag={x:event.clientX,orbit};stage.setPointerCapture(event.pointerId);event.stopPropagation();
  },{signal});
  stage?.addEventListener('pointermove',event=>{if(drag)orbit=drag.orbit+(event.clientX-drag.x)*.006;},{signal});
  stage?.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  const motion={roll:0,load:0};
  const camera=new T.PerspectiveCamera(34,1280/720,.065,9000);
  function release(entry) {
    if(!entry)return;
    if(car?.group.parent===entry.scene)car.group.removeFromParent();
    entry.world?.cityRoad?.dispose();
    entry.environmentTarget?.dispose();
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
      const entry={...options,scene,environments:new Set()};
      scene.fog=new T.FogExp2(0xaa8584,.00174);
      const started=performance.now();
      status.textContent='Preparing circuit…';status.hidden=false;
      try {
        const lighting=await createLighting({...options,scene,renderer,camera,solo:true,livePreview:true});
        if(scene.environment)entry.environments.add(scene.environment);
        await loadCourse(T.DefaultLoadingManager,()=>{
          entry.world=createCourseWorld({...options,...lighting,scene,renderer,GRID_SIZE:1,gridSlot:()=>({s:10,lat:0})});
        },()=>{});
        // Only this disposable preview world is modified; race materials are separate.
        entry.world.cityRoad?.mainView(false);
        const road=scene.getObjectByName('racing-surface');
        if(road&&['city','neon','orbit'].includes(options.courseKey)){
          const previous=road.material;road.material=previous.clone();previous.dispose();
          road.material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=max(roughnessFactor,.58);');};
          road.material.customProgramCacheKey=()=> 'menu-damp-road-v1';
          road.material.roughness=.78;road.material.metalness=.02;road.material.envMapIntensity=.22;road.receiveShadow=true;
        }
        if(lighting.dirLight){lighting.dirLight.shadow.bias=-.00002;lighting.dirLight.shadow.normalBias=.004;
          lighting.dirLight.castShadow=!options.LOWFX;
          Object.assign(lighting.dirLight.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:300,far:460});
          lighting.dirLight.shadow.camera.updateProjectionMatrix();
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
        if(stopped||requested.key!==options.key){release(entry);continue;}
        // Compile the complete world before replacing the last valid scene.
        await renderer.compileAsync(scene,camera);
        if(stopped||requested.key!==options.key){release(entry);continue;}
        entry.sight=createSightQuery(scene,camera);
        if(active!==lastValid)release(active);active=entry;elapsed=0;failed=null;
        active.loadMs=performance.now()-started;
        active.captureEnvironment=true;staged=null;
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
    const angles=track.trackPose(s,0,car.group.position);
    car.group.rotation.set(0,angles.yaw,0,'YXZ');car.group.rotation.x=angles.pitch;car.group.rotation.z=angles.roll;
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
      if(!staged||staged.page!==page||(!drag&&staged.orbit!==orbit)){
        let best=null;
        for(const s of [90,160,260,380]){
          staged={s};pose();const y=car.group.position.y;
          const grounding=groundBicycle(car,active.scene.getObjectByName('racing-surface'));
          const rotation=car.group.quaternion.clone(),dy=car.group.position.y-y;
          const box=new T.Box3().setFromObject(car.group);if(box.isEmpty())box.setFromCenterAndSize(car.group.position,new T.Vector3(2,1,4));
          active.scene.updateMatrixWorld(true);
          for(const offset of [-.45,.45,-.25,.25,-.12,.12]){
            const yaw=active.track.yaw[active.track.sToIdx(s)],angle=yaw+offset+orbit;
            fitPreviewCamera(camera,box,angle,shift);
            let nearest=0,nearestDistance=Infinity;
            active.track.pos.forEach((p,i)=>{const d=(p.x-camera.position.x)**2+(p.z-camera.position.z)**2;if(d<nearestDistance){nearestDistance=d;nearest=i;}});
            const lateral=Math.abs(camera.position.clone().sub(active.track.pos[nearest]).dot(active.track.right[nearest]));
            const blocked=active.sight.blocked(car,camera.position,[box.getCenter(new T.Vector3()),...corners(box)]);
            const score=blocked*100+Math.max(0,lateral-active.CFG.trackHalfWidth+1)*10;
            if(!best||score<best.score)best={s,angle,rotation,dy,grounding,box,score,blocked,lateral,orbit,page};
            if(score===0)break;
          }
          if(best.score===0)break;
        }
        staged=best;active.captureEnvironment=true;pose();
        // The last candidate may not be the winner. Seat its contact pads on
        // the chosen road too, while preserving the selected rigid transform.
        if(car.kind==='pelican'){
          const y=car.group.position.y,proof=groundBicycle(car,active.scene.getObjectByName('racing-surface'));
          staged.dy+=car.group.position.y-y;staged.rotation.copy(car.group.quaternion);
          if(proof?.valid)staged.grounding={...staged.grounding,after:proof.after};
        }
      }
      fitPreviewCamera(camera,staged.box,staged.angle,shift);
      const placed=pose();Object.assign(subject,placed);
      active.world.frame(subject,subject,elapsed,camera,elapsed);
      if(active.captureEnvironment&&!active.LOWFX&&renderer.capabilities?.isWebGL2){
        // A parked scene needs one local reflection capture, not six extra
        // world renders on every menu frame. All cars share this environment.
        const target=new T.WebGLCubeRenderTarget(128,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
        const probe=new T.CubeCamera(.1,4200,target);probe.position.copy(subject.pos);probe.position.y+=1;
        const visible=car.group.visible;car.group.visible=false;
        try{probe.update(renderer,active.scene);}catch(error){target.dispose();throw error;}finally{car.group.visible=visible;}
        if(active.scene.environment&&active.scene.environment!==active.environmentTarget?.texture)active.environments.add(active.scene.environment);
        active.environmentTarget?.dispose();active.environmentTarget=target;active.scene.environment=target.texture;active.captureEnvironment=false;
      }
      if(active.world.cityRoad)active.world.cityRoad.mainView(false);
      if(!active.LOWFX)car.updateLocalPaintEnvironment?.(renderer,active.scene,'chase',performance.now());
      renderer.render(active.scene,camera);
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
    async dispose(){events.abort();stopped=true;await running;car?.group.removeFromParent();car=null;release(active);if(lastValid!==active)release(lastValid);active=null;lastValid=null;}
  };
}
