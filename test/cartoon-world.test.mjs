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
hook.deregister();

function canvas(){
  const noop=()=>{};
  const gradient=()=>({addColorStop:noop});
  const context={createRadialGradient:gradient,createLinearGradient:gradient,beginPath:noop,ellipse:noop,
    fill:noop,fillRect:noop,lineTo:noop,moveTo:noop,closePath:noop,save:noop,restore:noop,translate:noop,
    scale:noop,fillText:noop,stroke:noop};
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
    if(!mesh.isInstancedMesh||mesh.name==='track paint')continue;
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

for(const [courseKey,course] of Object.entries(COURSES)){
  test('cartoon scenery keeps the road clear on '+courseKey,t=>{
    globalThis.document={createElement:canvas};
    t.after(()=>{delete globalThis.document;});
    const CFG=createRaceConfig();
    configureCourse(CFG,course);
    const track=buildTrackData(course,CFG),points=track.pos.map(p=>p.clone());
    const scene=new T.Scene(),dirLight=new T.DirectionalLight(),sun=new T.Vector3();
    scene.add(dirLight,dirLight.target,new T.HemisphereLight());
    const world=createCourseWorld({scene,track,courseKey,CFG,LOWFX:false,GRID_SIZE:8,dirLight,sun});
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
      world.frame({pos:track.pos[idx],idx},null,idx);
      assert.ok(dirLight.position.toArray().every(Number.isFinite));
    }
  });
}
