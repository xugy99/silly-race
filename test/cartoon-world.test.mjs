import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as T from '../three.module.js';
import { createRaceConfig, configureCourse } from '../src/race/config.js';
import { COURSES } from '../src/tracks/courses.mjs';
import { buildTrackData } from '../src/tracks/track-data.js';
import { LAKESIDE_ROAD_HALF_WIDTH } from '../src/tracks/road-profile.mjs';

// Match index.html's import map. Canvas drawing is covered by the browser
// harness. This test only needs the geometry, instance transforms and lights.
const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='three')return {url:new URL('../three.module.js',import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
const { createCourseWorld }=await import('../src/tracks/course-world.js');
const {createCourseWorld:modernWorld}=await import('../src/tracks/modern/world.js');
hook.deregister();

function canvas(){
  const noop=()=>{};
  const gradient=()=>({addColorStop:noop});
  const context={createRadialGradient:gradient,createLinearGradient:gradient,beginPath:noop,ellipse:noop,
    fill:noop,fillRect:noop,lineTo:noop,moveTo:noop,closePath:noop,save:noop,restore:noop,translate:noop,transform:noop,
    quadraticCurveTo:noop,scale:noop,fillText:noop,stroke:noop};
  return {getContext:()=>context};
}

// Interpolate the two triangles of each terrain cell, including along
// the raised sections on gravel and snow.
function groundAt({positions,columns,spacing,minX,minZ},x,z){
  const u=(x-minX)/spacing,v=(z-minZ)/spacing;
  const k=(Math.floor(v)*columns+Math.floor(u))*3+1;
  const a=u%1,b=v%1,next=k+columns*3;
  if(a+b<=1)return (1-a-b)*positions[k]+a*positions[k+3]+b*positions[next];
  return (a+b-1)*positions[next+3]+(1-a)*positions[next]+(1-b)*positions[k+3];
}

function checkProps(scene,track,half){
  const matrix=new T.Matrix4(),point=new T.Vector3(),offset=new T.Vector3(),bounds=new T.Box3();
  for(const mesh of scene.children){
    if(!mesh.isInstancedMesh||['track paint','starting boxes'].includes(mesh.name))continue;
    const geometry=mesh.geometry;
    geometry.computeBoundingBox();
    for(let j=0;j<mesh.count;j++){
      mesh.getMatrixAt(j,matrix);
      assert.ok(matrix.elements.every(Number.isFinite),mesh.name);
      bounds.copy(geometry.boundingBox).applyMatrix4(matrix).expandByScalar(half+3);
      const nearby=[];
      for(let i=0;i<track.N;i++)if(bounds.containsPoint(track.pos[i]))nearby.push(i);
      if(!nearby.length)continue;
      for(let k=0;k<geometry.attributes.position.count;k++){
        point.fromBufferAttribute(geometry.attributes.position,k).applyMatrix4(matrix);
        for(const i of nearby){
          offset.subVectors(point,track.pos[i]);
          const along=offset.dot(track.tan[i]);
          if(Math.abs(along)>track.ds*.5)continue;
          const y=offset.y-along*track.tan[i].y;
          if(y<0||y>4.3)continue;
          assert.ok(Math.abs(offset.dot(track.right[i]))>=half-.01,mesh.name+' inside route at '+i);
        }
      }
    }
  }
}

// Check both foliage budgets. A different seed or a lower-detail
// variant can put a branch over the racing line even with identical roots.
function checkGrove(scene,key,low){
  const name=key==='cape'?'palm fronds':'branches';
  const geometry=new Set(),trunks=new Set(),crowns=[];
  for(const mesh of scene.children){
    if(mesh.name!==name&&mesh.name!=='trunks')continue;
    assert.ok(mesh.isInstancedMesh);
    assert.equal(mesh.castShadow,!low);
    for(let i=0;i<mesh.count;i++){
      const transform=mesh.instanceMatrix.array.slice(i*16,i*16+16).join(',');
      if(mesh.name==='trunks')trunks.add(transform);
      else crowns.push(transform);
    }
    if(mesh.name!==name||geometry.has(mesh.geometry))continue;
    geometry.add(mesh.geometry);
    assert.ok(mesh.material.alphaTest>0&&mesh.material.alphaToCoverage);
    const {position,normal,uv,color}=mesh.geometry.attributes;
    for(const attribute of [normal,uv,color]){
      assert.equal(attribute.count,position.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    assert.ok(uv.array.every(v=>v>=0&&v<=1));
    mesh.geometry.computeBoundingBox();
    const span=mesh.geometry.boundingBox.getSize(new T.Vector3());
    assert.ok(Math.min(span.x,span.y,span.z)>.34,'canopy has no depth on '+key);
    assert.ok(mesh.geometry.index.count/3<900,'unexpected triangles per crown on '+key);
    if(key==='forest'||key==='alpine'){
      // The UV centre at the foot of each spray is its attachment point.
      // The leader ends at y=1 in the local coordinates of both meshes.
      let forks=0;
      for(let i=0;i<uv.count;i++)if(uv.getX(i)===.5&&uv.getY(i)===0){
        forks++;
        assert.ok(position.getY(i)<=1,'fir branch anchored above the trunk');
      }
      assert.ok(forks>0);
    }
  }
  assert.ok(geometry.size>=(low?1:2));
  assert.equal(trunks.size,crowns.length);
  for(const tree of crowns)assert.ok(trunks.has(tree),'detached canopy on '+key);
}

for(const [edition,build,LOWFX] of [['cartoon',createCourseWorld,false],['modern',modernWorld,false],['modern',modernWorld,true]])
for(const [courseKey,course] of Object.entries(COURSES)){
  test(edition+(LOWFX?' Low FX':'')+' scenery keeps the road clear on '+courseKey,t=>{
    globalThis.document={createElement:canvas};
    t.after(()=>{delete globalThis.document;});
    const CFG=createRaceConfig();
    configureCourse(CFG,course);
    const track=buildTrackData(course,CFG),points=track.pos.map(p=>p.clone());
    const scene=new T.Scene(),dirLight=new T.DirectionalLight(),sun=new T.Vector3();
    scene.add(dirLight,dirLight.target,new T.HemisphereLight());
    const gridSlot=i=>({s:10+(5-i)*8.1,lat:i%2?-2.4:2.4});
    t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture());
    const world=build({scene,track,courseKey,CFG,LOWFX,GRID_SIZE:edition==='modern'?6:8,dirLight,sun,gridSlot});
    if(edition==='modern'){
      const signatures={lake:'lake viaduct',cape:'observation rim',blossom:'temple eaves',forest:'timber lodge roof',
        mesa:'mesa rally boards',alpine:'timber lodge roof',orbit:'vaulted hangars',city:'skybridge',neon:'halo bands'};
      assert.ok(scene.getObjectByName(signatures[courseKey])?.count);
      assert.ok(scene.getObjectByName('spectators')?.material.alphaTest>0);
      assert.ok(!scene.getObjectByName('pit garage'));
      const roadMaterial=scene.getObjectByName('racing-surface').material;
      if(LOWFX)assert.equal(roadMaterial.normalMap,null);
      else assert.equal(roadMaterial.normalMap.colorSpace,T.NoColorSpace);
      const sky=scene.getObjectByName('sky').material.map.image;
      for(let k=0;k<sky.data.length;k+=4){
        if(!sky.data[k+2]||sky.data[k+3]!==255)assert.fail('Invalid sky texel '+k/4);
      }
      // A mountain inherits its horizontal position from the route.
      // Its foot must still meet the valley below the highest switchbacks.
      for(const mesh of scene.children)if(mesh.name==='eroded shelves'){
        const matrix=new T.Matrix4();
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          assert.ok(matrix.elements[13]<0,'floating rock shelf on '+courseKey);
        }
      }
      if(courseKey==='alpine')for(const mesh of scene.children)if(mesh.name==='trunks'){
        const matrix=new T.Matrix4();
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          const [x,y,z]=matrix.elements.slice(12);
          assert.ok(y<=groundAt(world.terrainGrid,x,z),'a fir stands above the snow bank');
        }
      }
      const rally=['forest','mesa','blossom'].includes(courseKey);
      const stage=courseKey==='neon';
      assert.equal(!!scene.getObjectByName('folded portal'),!rally&&!stage);
      assert.equal(!!scene.getObjectByName('event fascia'),!rally);
      if(stage)assert.ok(scene.getObjectByName('arena screen')?.count);
      if(courseKey==='blossom')assert.ok(scene.getObjectByName('orchard petals')?.isPoints);
      if(courseKey==='forest'||courseKey==='alpine')assert.ok(scene.getObjectByName('valley forest')?.count);
      if(courseKey==='orbit')assert.ok(scene.getObjectByName('assembly doors')?.count);
      if(courseKey==='cape'){
        assert.ok(scene.getObjectByName('palm fronds')?.count);
        assert.ok(scene.getObjectByName('gallery struts')?.count);
        const falls=scene.getObjectByName('limestone falls');
        assert.ok(falls.geometry.index.count>0);
        const map=falls.material.map;
        world.frame({pos:track.pos[0],idx:0},null,1,new T.PerspectiveCamera());
        assert.ok(map.offset.y>0);
      }
      if(!['neon','orbit','mesa'].includes(courseKey))checkGrove(scene,courseKey,LOWFX);
      if(courseKey==='city'||courseKey==='neon'){
        assert.ok(scene.getObjectByName('street galleries')?.count);
        assert.equal(!!scene.getObjectByName('concourse glass'),courseKey==='city');
        if(courseKey==='neon')assert.ok(scene.getObjectByName('bridge truss')?.count);
      }
      if(courseKey==='orbit'){
        // Check horizontal and vertical approach angles, not occlusion or final pixels.
        const tips=[],matrix=new T.Matrix4();
        for(const mesh of scene.children)if(mesh.name==='launch fairings'){
          for(let j=0;j<mesh.count;j++){
            mesh.getMatrixAt(j,matrix);
            tips.push(new T.Vector3().setFromMatrixPosition(matrix));
          }
        }
        for(const s of [469,1760]){
          const i=track.sToIdx(s);
          assert.ok(tips.some(p=>{
            const delta=p.clone().sub(track.pos[i]),ahead=delta.dot(track.tan[i]);
            return ahead>100&&ahead<400&&Math.abs(delta.dot(track.right[i]))<.45*ahead&&delta.y<.32*ahead;
          }),'No launch site ahead at '+s+' m');
        }
      }
      const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      roadMaterial.onBeforeCompile(shader);
      assert.match(shader.vertexShader,/roadPoint=position/);
      assert.match(shader.fragmentShader,/outgoingLight\*=mix/);
      const car={v:{length:4,width:2},group:new T.Group()};
      car.group.position.set(7,2,13);
      world.frame({pos:track.pos[0],idx:0},{car},0,new T.PerspectiveCamera());
      assert.equal(shader.uniforms.bodyCount.value,1);
      assert.deepEqual(shader.uniforms.bodySize.value[0].toArray(),[1,2,2]);
      assert.deepEqual(shader.uniforms.bodyPose.value[0].toArray(),[7,13,1,0]);
      const lights=scene.children.filter(m=>m.name==='start signal');
      assert.equal(lights.length,10);
      world.setStartLights(2,false);
      assert.equal(lights.filter(m=>m.material.color.getHex()===0xff1126).length,4);
      world.setStartLights(0,true);
      assert.ok(lights.every(m=>m.material.color.getHex()===0x19ff84));
      for(const mesh of scene.children)if(mesh.geometry)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),mesh.name);
    }
    assert.deepEqual(track.pos,points);
    const half=courseKey==='lake'?LAKESIDE_ROAD_HALF_WIDTH:course.width;
    const road=scene.getObjectByName('racing-surface').geometry.attributes.position;
    const left=new T.Vector3(),right=new T.Vector3();
    const cols=road.count/(track.N+1);
    for(let i=0;i<track.N;i++){
      left.fromBufferAttribute(road,i*cols);
      right.fromBufferAttribute(road,(i+1)*cols-1);
      assert.ok(Math.abs(left.distanceTo(right)-2*half)<.001);
      for(let n=0;n<=8;n++){
        const p=left.clone().lerp(right,n/8);
        assert.ok(groundAt(world.terrainGrid,p.x,p.z)<points[i].y,'terrain above road at '+i);
      }
    }
    checkProps(scene,track,half);
    for(const idx of [0,Math.floor(track.N/2),track.N-1]){
      world.frame({pos:track.pos[idx],idx},null,idx,new T.PerspectiveCamera());
      assert.ok(dirLight.position.toArray().every(Number.isFinite));
    }
  });
}
