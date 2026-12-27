import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,copyFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildManifest} from '../scripts/cache/build-manifest.mjs';
const fixtureHTML=`<!doctype html><html><head><link rel="stylesheet" href="./game.css"></head><body><div id="loadStep"></div><script type="importmap">{"imports":{"three":"./three.module.js"}}</script><script type="module" src="./game.js"></script></body></html>`;
async function fixture(root,version){
 await mkdir(root,{recursive:true});
 for(const [path,text] of Object.entries({'index.html':fixtureHTML,'game.js':"import './dep.mjs';",'dep.mjs':`export const version='${version}';`,'three.module.js':'export default 1;','game.css':'body{}','car.glb':'same immutable car'}))await writeFile(join(root,path),text);
 await copyFile(new URL('../scripts/cache/boot.mjs',import.meta.url),join(root,'octane-cache-boot.mjs'));
 await copyFile(new URL('../scripts/cache/worker.js',import.meta.url),join(root,'octane-cache-worker.js'));
 return buildManifest(root);
}
test('content-based release manifests preserve unchanged assets and invalidate changed dependencies',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'octane-manifest-'));
 try{
  const a=await fixture(join(dir,'a'),'a'), same=await fixture(join(dir,'same'),'a'), b=await fixture(join(dir,'b'),'b');
  assert.equal(a.release,same.release);assert.notEqual(a.release,b.release);
  assert.equal(a.files['car.glb'].hash,b.files['car.glb'].hash);
  assert.equal(a.files['game.js'].hash,b.files['game.js'].hash);
  assert.notEqual(a.files['dep.mjs'].hash,b.files['dep.mjs'].hash);
  assert.equal(a.files['car.glb'].hash,createHash('sha256').update('same immutable car').digest('hex'));
  const html=await readFile(join(dir,'b','index.html'),'utf8');
  assert.ok(html.includes('content="'+b.release+'"'));
  assert.ok(html.includes('"./dep.mjs":"./dep.mjs?__octane_hash='+b.files['dep.mjs'].hash+'"'));
  assert.ok(html.includes('data-octane-style="./game.css?__octane_hash='));
  assert.ok(html.includes('src="./octane-cache-boot.mjs?__octane_hash='));
  assert.ok(!html.includes('src="./game.js"'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
