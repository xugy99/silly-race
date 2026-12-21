import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DirectionalLight, Mesh, MeshLambertMaterial, MeshBasicMaterial, NoBlending,
  PlaneGeometry, ShaderChunk, ShaderLib, Texture, Vector3
} from '../three.module.js';
import { prepareScenery } from '../src/render/scenery.js';

const sun=new Vector3(.47,.2,.88).normalize();

test('the moving shadow camera keeps a fixed pixel grid on each course',()=>{
  for(const radius of [48,76,86]){
    const light=new DirectionalLight();
    light.castShadow=true;
    Object.assign(light.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
    light.shadow.mapSize.set(4096,4096);
    const step=2*radius/4096;
    const follow=prepareScenery([],light,sun,false);
    const right=new Vector3().crossVectors(light.up,sun).normalize();
    const up=new Vector3().crossVectors(sun,right).normalize();
    const position=new Vector3(93.8,5,-23.7),ahead=new Vector3(0,0,-1);
    follow(position,ahead);
    const origin=light.target.position.clone();
    for(const axis of [right,up]){
      const pixel=origin.dot(axis)/step;
      assert.ok(Math.abs(pixel-Math.round(pixel))<1e-8);
    }
    const desired=position.clone().addScaledVector(ahead,30);
    assert.ok(origin.distanceTo(desired)<step);
    assert.ok(light.position.clone().sub(origin).distanceTo(sun.clone().multiplyScalar(380))<1e-8);
    follow(origin.clone().addScaledVector(right,.32*step));
    assert.ok(light.target.position.distanceTo(origin)<1e-8);
    follow(origin.clone().addScaledVector(up,.65*step));
    assert.ok(light.target.position.distanceTo(origin.addScaledVector(up,step))<1e-8);
  }
});

test('shared foliage keeps its original shader and softens the shadow edge once',()=>{
  const light=new DirectionalLight();
  light.castShadow=true;
  const geo=new PlaneGeometry();
  const leaves=new MeshLambertMaterial({map:new Texture(),alphaTest:.38});
  const other=new MeshBasicMaterial({transparent:true,map:new Texture(),alphaTest:.14});
  let calls=0;
  leaves.onBeforeCompile=function(){assert.equal(this,leaves);calls++;};
  const key=leaves.customProgramCacheKey();
  const shadow=ShaderChunk.shadowmap_pars_fragment;
  prepareScenery([new Mesh(geo,leaves),new Mesh(geo,[leaves,other])],light,sun,false);
  const shader={...ShaderLib.lambert};
  leaves.onBeforeCompile(shader);
  assert.equal(calls,1);
  assert.equal(leaves.blending,NoBlending);
  assert.equal(leaves.alphaToCoverage,true);
  assert.equal(leaves.depthWrite,true);
  assert.equal(other.alphaToCoverage,false);
  assert.ok(leaves.customProgramCacheKey().startsWith(key));
  assert.equal(leaves.customProgramCacheKey().split('|scenery:').length,2);
  assert.match(shader.fragmentShader,/mix\(1\.0,shadow,smoothstep/);
  assert.match(shader.fragmentShader,/fwidth\(diffuseColor.a\)/);
  assert.match(shader.vertexShader,/sceneryPosition = mvPosition.xyz/);
  assert.match(shader.fragmentShader,/length\(sceneryPosition\)/);
  assert.equal(ShaderChunk.shadowmap_pars_fragment,shadow);
});

test('rain, night and low graphics leave the light free to move without a shadow map',()=>{
  for(const low of [true,false]){
    const light=new DirectionalLight();
    light.castShadow=low;
    const mesh=new Mesh(new PlaneGeometry(),new MeshLambertMaterial());
    const follow=prepareScenery([mesh],light,sun,low);
    const position=new Vector3(7.2345,1.2345,-34.56);
    follow(position);
    assert.deepEqual(light.target.position,position);
    const shader={...ShaderLib.lambert};
    mesh.material.onBeforeCompile(shader);
    assert.ok(shader.fragmentShader.includes('#include <shadowmap_pars_fragment>'));
    assert.match(shader.fragmentShader,/length\(sceneryPosition\)/);
  }
});
