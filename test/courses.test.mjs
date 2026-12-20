import test from 'node:test';
import assert from 'node:assert/strict';
import {CatmullRomCurve3, Vector3} from '../three.module.js';
import {COURSES, paceNotes, nextNote} from '../src/tracks/courses.mjs';
import {configureCourse,createRaceConfig} from '../src/race/config.js';
import {buildTrackData} from '../src/tracks/track-data.js';
import {bridge,gallery,liftSites} from '../src/tracks/alpine/sites.js';

for(const [id,course] of Object.entries(COURSES)){
  test(id+' has room for an eleven-car grid and no overlapping roads',()=>{
    const points=course.points.map(([x,y,z])=>new Vector3(x*course.scale,y,z*course.scale));
    const curve=new CatmullRomCurve3(points,true,'centripetal');
    const count=course.samples??createRaceConfig().samples;
    if(course.samples)curve.arcLengthDivisions=count*2;
    const length=curve.getLength();
    const samples=curve.getSpacedPoints(count).slice(0,-1);
    assert.ok(length>2000);
    const gridEnd=Math.ceil(91/length*samples.length);
    assert.ok(curve.getTangentAt(0).dot(curve.getTangentAt(gridEnd/count))>.94);
    for(let i=0;i<samples.length;i++){
      // Only compare separate stretches of the loop, at least 40 m apart.
      const gap=Math.ceil(40/length*samples.length);
      for(let j=i+gap;j<=Math.min(samples.length-1,i+samples.length-gap);j++){
        const a=samples[i], b=samples[j];
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>course.width*2);
      }
    }
  });
}
test('Alpine Pass has a long climb, fast spans, hairpins and six clear landings',()=>{
  const config=createRaceConfig();
  configureCourse(config,COURSES.alpine);
  const track=buildTrackData(COURSES.alpine,config);
  assert.ok(track.length>7000 && track.length<8000);
  assert.ok(track.ds<4.1);
  assert.ok(Math.max(...track.baseHeight)-track.baseHeight[0]>140);
  assert.ok(track.notes.filter(n=>n.grade<=3).length>=4);
  assert.ok((bridge[1]-bridge[0])*track.ds>350);
  assert.ok(Math.max(...track.vSafe.slice(...bridge))>55);
  assert.equal(track.jumps.length,6);
  for(const [idx,rise,half] of track.jumps){
    assert.ok(Math.abs(track.pos[idx].y-track.baseHeight[idx]-rise)<1e-6);
    assert.ok(track.kAbs[idx]<.005);
    for(const [start,end] of [bridge,gallery]){
      assert.ok((start-idx)*track.ds>half+60 || (idx-end)*track.ds>half);
    }
  }
  assert.ok([...bridge,...gallery,...liftSites].every(i=>i>=0 && i<track.N));
  configureCourse(config,COURSES.lake);
  assert.equal(config.samples,720);
  assert.equal(buildTrackData(COURSES.lake,config).jumps.length,0);
});
test('pace notes ignore mild bends and keep the tighter part of a long turn',()=>{
  const kSmooth=[0,.004,0,.009,0,.024,0,-.014,0];
  const notes=paceNotes({N:kSmooth.length,kSmooth,cum:kSmooth.map((_,i)=>i*20)});
  assert.deepEqual(notes,[
    {i:5,s:100,side:'LEFT',grade:2},
    {i:7,s:140,side:'RIGHT',grade:4}
  ]);
  const track={length:180,notes};
  assert.equal(nextNote(track,99).distance,0);
  assert.equal(nextNote(track,101).side,'RIGHT');
  assert.equal(nextNote(track,178).distance,100);
  assert.equal(nextNote({notes:[]},0),null);
});
