import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import * as T from '../three.module.js';
import {cartoonVehicleKeys,vehicleModelURL} from '../assets/vehicles/catalog.mjs';

globalThis.location=new URL('https://example.org/?edition=modern');
const {modernCars,modernRaceTarget,onlineKey,setupKey,compatibleRoom,editions}=await import('../src/edition.mjs');
const {readLaunchOptions,configuredGridSize}=await import('../src/race/launch-options.mjs');
const {createVehicleCatalog,BASE_VEHICLE_ORDER}=await import('../src/vehicles/catalog.js');
const {nativeCars}=await import('../src/ui/native-menu-catalog.mjs');
const hooks=registerHooks({resolve(specifier,context,next){
  if(specifier==='three')return {url:new URL('../three.module.js',import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
const {makeLiveSetup}=await import('../src/ui/live-setup.js');
const {COURSES}=await import('../src/tracks/courses.mjs');
const {buildTrackData}=await import('../src/tracks/track-data.js');
const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
const presentation=await editions.modern.load();
const {reflectionSky}=await import('../src/tracks/modern/daylight.js');
const {exposeCircuit}=await import('../src/tracks/modern/exposure.js');
const {makeCar}=await import('../src/vehicles/car-factory.js');
const {fitPigShared}=await import('../src/vehicles/pig-shared-art.js');
const {createDrivingCamera}=await import('../src/render/driving-camera.js');
const {GLTFLoader}=await import('../assets/three-r160/loaders/GLTFLoader.js');
hooks.deregister();

test('Modern display curve requires an HDR speed pass with multisample support',t=>{
  const initial=T.ShaderChunk.tonemapping_pars_fragment;
  t.after(()=>{T.ShaderChunk.tonemapping_pars_fragment=initial;});
  let samples=[],floats=false;
  const renderer={isWebGLRenderer:true,capabilities:{isWebGL2:true},toneMapping:T.NoToneMapping,
    extensions:{has:key=>floats&&key==='EXT_color_buffer_float'},
    getContext:()=>({getInternalformatParameter:()=>new Int32Array(samples)})};
  exposeCircuit(renderer,false);
  assert.equal(renderer.toneMapping,T.NoToneMapping);
  floats=true;
  exposeCircuit(renderer,false);
  assert.equal(renderer.toneMapping,T.NoToneMapping);
  samples=[4,2];
  exposeCircuit(renderer,true);
  assert.equal(T.ShaderChunk.tonemapping_pars_fragment,initial);
  assert.equal(renderer.toneMapping,T.NoToneMapping);
  exposeCircuit(renderer,false);
  assert.equal(renderer.toneMapping,T.CustomToneMapping);
  const once=T.ShaderChunk.tonemapping_pars_fragment;
  assert.notEqual(once,initial);
  exposeCircuit(renderer,false);
  assert.equal(T.ShaderChunk.tonemapping_pars_fragment,once);
});

test('Modern pit lights face the paddock and leave the race sky alone',()=>{
  const side=new T.Vector3(1,0,0),sun=new T.Vector3(-1,1,0).normalize();
  for(const low of [true,false]){
    const race=reflectionSky('lake',sun,low);
    const preview=reflectionSky('lake',sun,low,side);
    const {width,height}=race.image;
    let highlights=0;
    for(let i=0;i<width;i++){
      const facing=Math.cos(((i+.5)/width-.5)*Math.PI*2);
      for(let j=0;j<height;j++){
        const k=(j*width+i)*4+1;
        const a=T.DataUtils.fromHalfFloat(race.image.data[k]);
        const b=T.DataUtils.fromHalfFloat(preview.image.data[k]);
        if(facing<0||j<height/2)assert.equal(a,b);
        if(b>a+1)highlights++;
      }
    }
    assert.ok(highlights>0);
    race.dispose();preview.dispose();
  }
});

for(const [courseKey,course] of Object.entries(COURSES)){
  test('Modern builds a finite linear sky and sun for '+courseKey,async()=>{
    const CFG=createRaceConfig();
    configureCourse(CFG,course);
    const track=buildTrackData(course,CFG);
    for(const LOWFX of [true,false]){
      const scene=new T.Scene();
      const {sun,dirLight}=await presentation.createLighting({scene,track,courseKey,LOWFX,livePreview:LOWFX});
      const map=scene.environment,{data,width,height}=map.image;
      assert.equal(map.mapping,T.EquirectangularReflectionMapping);
      assert.equal(map.type,T.HalfFloatType);
      assert.equal(width,LOWFX?256:512);
      assert.equal(width,2*height);
      assert.ok(Math.abs(sun.length()-1)<1e-6&&sun.y>0);
      assert.equal(dirLight.castShadow,!LOWFX);
      let peak=0;
      for(let i=0;i<data.length;i+=4){
        if(data[i+3]!==0x3c00)assert.fail('Expected opaque sky');
        peak=Math.max(peak,data[i],data[i+1],data[i+2]);
      }
      // Positive half floats sort in bit order. Reject negatives, infinity and NaN.
      assert.ok(peak>0x3c00&&peak<0x7c00);
      if(courseKey==='cape'){
        // The full-resolution sky and the Low FX sky need a dark
        // horizon below the bright overhead gaps. Read linear radiance.
        function ring(y){
          const row=Math.floor((Math.asin(y)/Math.PI+.5)*height);
          let sum=0;
          for(let i=0;i<width;i++)sum+=T.DataUtils.fromHalfFloat(data[4*(row*width+i)+1]);
          return sum/width;
        }
        assert.ok(ring(.07)<ring(.64)*.22);
        assert.ok(ring(-.4)<ring(.64)*.17);
      }
      map.dispose();
    }
  });
}

test('Modern selects six cars locally, keeps remote Arcade assets and has no music or overlays',()=>{
  assert.deepEqual(modernCars,['comet','manta','rose','ember','abyss','star']);
  assert.deepEqual(BASE_VEHICLE_ORDER,modernCars);
  assert.deepEqual(Object.keys(nativeCars),modernCars);
  assert.equal(presentation.createMusic,undefined);
  assert.equal(presentation.cartoonizeVehicle,undefined);
  assert.equal(onlineKey,'octane.modern.online');
  assert.equal(setupKey,'octane.modern.setup');
  const options=readLaunchOptions('?grid=8&mode=simulation&engine=simcade&time=night&weather=rain&reel=1',{embedded:true});
  assert.deepEqual([options.engine,options.mode,options.time,options.weather,options.reel],['arcade','fun','day','clear',false]);
  assert.equal(configuredGridSize(options),6);
  assert.equal(configuredGridSize(readLaunchOptions('?grid=1')),1);
  const vehicles=createVehicleCatalog({balanced:true});
  assert.deepEqual(Object.keys(vehicles).sort(),[...cartoonVehicleKeys].sort());
  for(const id of [...cartoonVehicleKeys,'duck','mclaren','unknown']){
    assert.equal(readLaunchOptions('?car='+id).car,modernCars.includes(id)?id:'comet');
  }
  const room={edition:'arcade-balance-v1',time:'day',weather:'clear',mode:'fun'};
  assert.ok(compatibleRoom(room));
  for(const invalid of [{mode:'sport'},{time:'night'},{weather:'rain'},{edition:'simulation-realistic-v1'}]){
    assert.equal(compatibleRoom({...room,...invalid}),false);
  }
});

test('Modern follows a mixed Arcade grid and never borrows a missing driver seat',()=>{
  const grid=cartoonVehicleKeys.map(car=>({id:'driver-'+car,car}));
  for(const racer of grid){
    assert.equal(modernRaceTarget(grid,racer.id,'player'),modernCars.includes(racer.car)?racer:null);
    assert.equal(modernRaceTarget([racer],'viewer','spectator'),racer);
  }
  assert.equal(modernRaceTarget(grid,'missing','player'),null);
  assert.equal(modernRaceTarget([],'viewer','spectator'),null);
  for(const car of ['duck','mclaren','unknown']){
    assert.equal(modernRaceTarget([...grid,{car}],'driver-comet','player'),null);
  }
});

// Parse the shipped buffers through Three's real loader. Node has no image
// decoder or canvas. The browser review covers texture pixels and shaders.
for(const id of modernCars)test('full rig, steering and camera visibility for '+id,async t=>{
  const noop=()=>{},context=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(a,k)=>a[k]??noop});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  globalThis.self=globalThis;
  t.after(()=>{delete globalThis.document;delete globalThis.self;});
  t.mock.method(T.TextureLoader.prototype,'load',function(url,loaded){const texture=new T.Texture();loaded?.(texture);return texture;});
  t.mock.method(GLTFLoader.prototype,'loadAsync',async function(path){
    assert.equal(path,vehicleModelURL(id));
    const bytes=await readFile(new URL('../'+path,import.meta.url));
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  });
  const catalog=createVehicleCatalog({balanced:true}),v=catalog[id];
  const car=makeCar(null,catalog,v.tint,id);
  await fitPigShared(car,4);
  assert.equal(car.group.userData.lod,'full');
  assert.deepEqual(car.chassis.scale.toArray(),[1,1,1]);
  assert.equal(car.spinners.length,id==='star'?6:4);
  const wheel=car.group.getObjectByName('Export_SteeringWheel');
  if(id==='comet'||id==='manta'){
    const paint=car.group.getObjectByName('Export_Body').children.find(m=>m.material.name===(id==='comet'?'Red':'Blue'));
    assert.equal(paint.material.side,T.DoubleSide);
  }
  car.turnWheel(.34);assert.equal(wheel.parent.rotation.z,.34);
  car.resetHands();assert.equal(wheel.parent.rotation.z,0);
  // Use the real garage pose and obstruction query. Only GPU drawing is stubbed.
  const createLighting=({scene})=>{
    const dirLight=new T.DirectionalLight();
    scene.add(dirLight,dirLight.target,new T.HemisphereLight());
    return {dirLight,sun:new T.Vector3()};
  };
  let draws=0,frame;
  function inspect(scene,camera){
    draws++;
    const p=new T.Vector3(),bounds=new T.Box2(),matrix=new T.Matrix4();
    scene.updateMatrixWorld(true);
    car.group.traverseVisible(m=>{
      if(!m.isMesh)return;
      const v=m.geometry.attributes.position;
      for(let i=0;i<v.count;i+=8)bounds.expandByPoint(p.fromBufferAttribute(v,i).applyMatrix4(m.matrixWorld).project(camera));
    });
    const subjects={};
    for(const m of scene.children){
      if(!m.isInstancedMesh||!['timing bridge','pit crew','timing monitors','pit slicks'].includes(m.name))continue;
      for(let j=0;j<m.count;j++){
        m.getMatrixAt(j,matrix);p.setFromMatrixPosition(matrix).project(camera);
        if(p.z>0&&p.z<1&&Math.abs(p.x)<.55&&p.y>-.47&&p.y<.8){
          (subjects[m.name]??=[]).push([p.x,p.y].map(x=>+x.toFixed(2)));
        }
      }
    }
    frame={bounds,subjects};
  }
  const renderer={shadowMap:{enabled:true},info:{memory:{},render:{calls:0}},compileAsync:noop,render:inspect};
  const preview=makeLiveSetup(renderer,{},null,{...presentation,createLighting});
  preview.show(car);
  for(const courseKey of id==='comet'?Object.keys(COURSES):['lake']){
    const CFG=createRaceConfig(),course=COURSES[courseKey];
    configureCourse(CFG,course);
    const track=buildTrackData(course,CFG);
    preview.request({track,courseKey,CFG,LOWFX:false,conditions:{time:'day',weather:'clear'}});
    await preview.ready();
    const before=draws;
    preview.render(.016,'setup');
    assert.equal(draws,before+1);
    assert.equal(preview.state.course,courseKey);
    const {bounds,subjects}=frame;
    const dimensions=bounds.getSize(new T.Vector2()).multiplyScalar(.5);
    t.diagnostic(courseKey+' menu '+dimensions.toArray().map(n=>n.toFixed(3))+' bridge '+subjects['timing bridge']?.[0]+' crew '+(subjects['pit crew']?.length??0)+' monitor '+subjects['timing monitors']?.[0]);
    assert.ok(bounds.min.x>-.56&&bounds.max.x<.56&&bounds.min.y>-.48&&bounds.max.y<.8);
    assert.ok(dimensions.x>.42&&dimensions.y>.28);
    assert.ok(subjects['timing bridge']?.some(([,y])=>y>bounds.max.y&&y<.72));
    assert.ok(subjects['pit crew']?.some(([x])=>x<-.2));
    assert.ok(subjects['timing monitors']?.some(([x])=>x<-.2));
    assert.equal(preview.state.placement.blocked,0,courseKey+' '+JSON.stringify(preview.state.placement));
  }
  await preview.dispose();
  car.group.rotation.set(0,0,0);car.group.position.set(0,0,0);
  const state={time:0,shake:0},camera=new T.PerspectiveCamera(72,16/9,.065,9000);
  const player={car,yaw:0,speed:33,steer:0,drift:0,pos:new T.Vector3(),motion:{pitch:0,compression:0,clearance:0}};
  const driving=createDrivingCamera(camera,state,player);
  assert.ok(car.driverParts.length>0);
  for(const view of ['cockpit','close','chase']){
    driving.setCamera(view);driving.updateCamera(.016,v,false);
    assert.equal(state.camMode,view);
    assert.ok(car.driverParts.every(part=>part.visible===(view!=='cockpit')));
    if(id==='ember'){
      const body=car.group.getObjectByName('Export_Body');
      const panel=body.children.find(m=>m.material.name==='V19OrangeLivery');
      assert.equal(panel.visible,view!=='cockpit');
      assert.ok(body.children.find(m=>m.material.name==='ShellPaint').visible);
      const strip=body.getObjectByName('Ember helmet strip');
      const vane=body.children.find(m=>m!==strip&&m.material.name==='V30EmberVaneOrange');
      assert.equal(strip.visible,view!=='cockpit');
      assert.ok(vane.visible&&vane.material===strip.material);
      assert.ok(strip.geometry.index.count>0&&strip.geometry.index.count<vane.geometry.index.count);
    }
    assert.ok(car.interior.every(part=>part.visible===(view==='cockpit')));
    assert.ok(camera.position.toArray().every(Number.isFinite));
    if(view==='cockpit'){
      camera.updateMatrixWorld();
      const root=car.group.getObjectByName('Export_Cockpit')??car.group.getObjectByName('Export_Body');
      const glove=root.children.find(m=>m.material.name==='GloveLeather');
      const sleeve=root.children.find(m=>m.material.name==='SuitMain');
      assert.ok(glove.isSkinnedMesh&&sleeve.isSkinnedMesh);
      car.group.updateMatrixWorld(true);
      // A clear wheel display alone missed trim in front of the lower
      // hand. Probe the first 33 cm of the view where the visor and helmet
      // meet. The canopy is transparent and stays in the original GLB.
      if(['manta','rose','ember'].includes(id)){
        const body=car.group.getObjectByName('Export_Body'),opaque=[];
        body.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)opaque.push(m);});
        const ray=new T.Raycaster();
        ray.near=camera.near;
        ray.far=.33;
        for(const [x,y] of [[640,551],[574,599],[616,621],[609,649],[617,673]]){
          ray.setFromCamera(new T.Vector2(x/640-1,1-y/360),camera);
          const first=ray.intersectObjects(opaque,false)[0];
          assert.ok(!first,id+' trim in front of lower glove '+first?.object.material.name);
        }
      }
      const pose=car.group.userData.steeringGrip;
      assert.ok(pose.skinnedMeshes>0);
      const shoulders=pose.hands.map(h=>h.shoulder.slice());
      for(const angle of [0,.94,-.94,1.65,-1.65,2,-2]){
        car.turnWheel(angle);
        car.group.updateMatrixWorld(true);
        assert.equal(pose.wheelAngle,Math.max(-1.65,Math.min(1.65,angle)));
        assert.equal(wheel.parent.rotation.z,pose.wheelAngle);
        assert.deepEqual(pose.hands.map(h=>h.shoulder),shoulders);
        assert.ok(pose.hands.every(h=>h.release===0&&h.rimError<.006));
        const screens=wheel.children.filter(m=>/Readout|Screen/.test(m.material.name));
        const target=new T.Box3().setFromObject(screens[0]).getCenter(new T.Vector3());
        const meshes=[];
        car.group.traverseVisible(m=>{if(m.isMesh&&!m.material.transparent)meshes.push(m);});
        const hit=new T.Raycaster(camera.position,target.sub(camera.position).normalize(),camera.near).intersectObjects(meshes,false)[0];
        assert.ok(hit&&hit.object.parent===wheel,id+' wheel blocked by '+hit?.object.material.name);
        if(id==='ember'&&Math.abs(angle)<=.94){
          // Test the actual deformed glove centres, not the bind pose.
          const exposed=[false,false],v=new T.Vector3();
          const points=glove.geometry.attributes.position;
          const occluders=new Set();
          for(let i=0;i<points.count;i+=3){
            v.fromBufferAttribute(points,i);
            const side=Number(v.z>0);
            if(exposed[side])continue;
            glove.applyBoneTransform(i,v).applyMatrix4(glove.matrixWorld);
            const ray=new T.Raycaster(camera.position,v.clone().sub(camera.position).normalize(),camera.near);
            const first=ray.intersectObjects(meshes,false)[0]?.object;
            if(first===glove)exposed[side]=true;
            else if(first)occluders.add(first.material.name);
            if(exposed.every(Boolean))break;
          }
          assert.ok(exposed.every(Boolean),'Glove occluded: '+[...occluders].join(', '));

        }
      }
      car.resetHands();
      continue;
    }
    camera.updateMatrixWorld();car.group.updateMatrixWorld();
    const bounds=new T.Box2(),point=new T.Vector3();
    car.group.traverseVisible(part=>{
      if(!part.isMesh||car.pads.includes(part))return;
      const vertices=part.geometry.attributes.position;
      for(let n=0;n<vertices.count;n+=7){
        point.fromBufferAttribute(vertices,n).applyMatrix4(part.matrixWorld).project(camera);
        bounds.expandByPoint(point);
      }
    });
    const size=bounds.getSize(new T.Vector2());
    t.diagnostic(view+' width '+(50*size.x).toFixed(1)+'%, bottom '+(50-50*bounds.min.y).toFixed(1)+'%');
    if(view==='chase')assert.ok(size.x>=.56&&size.x<=.69);
    assert.ok(bounds.min.y>-.99&&bounds.max.y<1&&bounds.min.x>-1&&bounds.max.x<1);
  }
});
