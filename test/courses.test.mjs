import test from 'node:test';
import assert from 'node:assert/strict';
import {CatmullRomCurve3, Vector3} from '../three.module.js';
import {COURSES, paceNotes, nextNote} from '../src/tracks/courses.mjs';

for(const [id,course] of Object.entries(COURSES)){
  test(id+' has room for a eleven-car grid and no overlapping roads',()=>{
    const points=course.points.map(([x,y,z])=>new Vector3(x*course.scale,y,z*course.scale));
    const curve=new CatmullRomCurve3(points,true,'centripetal');
    const length=curve.getLength();
    const samples=curve.getSpacedPoints(720).slice(0,-1);
    assert.ok(length>2000);
    const gridEnd=Math.ceil(91/length*samples.length);
    assert.ok(curve.getTangentAt(0).dot(curve.getTangentAt(gridEnd/720))>.94);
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
