import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import test from 'node:test';
const here=fileURLToPath(new URL('.',import.meta.url));
const web=[process.env.OCTANE_WEB,join(homedir(),'src/silly-race'),join(here,'../..')].find(p=>p&&existsSync(join(p,'src/render/simcade-camera.mjs')));
const {cameraFeedback,stabilizedCameraAngles,stabilizedCameraBlend}=await import(pathToFileURL(join(web,'src/render/simcade-camera.mjs')));
const folder=mkdtempSync(join(tmpdir(),'camera-')),binary=join(folder,'trace');
execFileSync('c++',['-std=c++20','-O2','-Wall','-Wextra','-Werror',join(here,'camera_test.cpp'),'-o',binary]);
test.after(()=>rmSync(folder,{recursive:true}));
const rows=execFileSync(binary,{encoding:'utf8',maxBuffer:4*1024*1024}).trim().split('\n').map(x=>x.split(' ').map(Number));
test('UE camera matches browser forces, side-slip lookahead, wraparound, and smoothing',()=>{
  assert.equal(rows.length,1600);
  for(const [smoothing,shake,yaw,slide,speed,...actual] of rows){
    const settings={smoothing,shake};
    const f=cameraFeedback({gForceLateral:5,gForceLongitudinal:-5,gForceVertical:2},settings,1/60,.45,2.3);
    const a=stabilizedCameraAngles({x:.23,y:yaw,z:-.19},{x:-Math.sin(yaw+slide)*speed,z:-Math.cos(yaw+slide)*speed},f,-.189);
    const expected=[f.x,f.y,f.z,f.pitch,f.roll,a.pitch,a.yaw,a.roll,stabilizedCameraBlend(settings,1/60),5.16+1.82*1.05+.6*.45+Math.abs(slide)*.97,5.42+.6*.31+Math.abs(slide)*.82,56+7*.6,53+5*.6,2*Math.atan(Math.tan(54*Math.PI/360)*16/9)*180/Math.PI];
    actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-10,`sample ${yaw}/${slide}/${speed} field ${i}: ${v} vs ${expected[i]}`));
  }
});
