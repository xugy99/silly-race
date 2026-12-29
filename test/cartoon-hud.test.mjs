import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSES} from '../src/tracks/courses.mjs';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
import {buildTrackData} from '../src/tracks/track-data.js';
import {projectCircuit,circuitPoint,raceDots} from '../src/ui/minimap.js';

for(const [name,course] of Object.entries(COURSES)){
  test(name+' full map fits, wraps and keeps a packed field visible',()=>{
    const cfg=createRaceConfig();
    configureCourse(cfg,course);
    const track=buildTrackData(course,cfg),points=projectCircuit(track);
    assert.equal(points.length,track.N);
    for(const [x,y] of points)assert.ok(x>=8&&x<=184&&y>=8&&y<=120);
    const seam=circuitPoint(points,track,-track.ds/2);
    for(const axis of [0,1]){
      assert.ok(Math.abs(seam[axis]-(points.at(-1)[axis]+points[0][axis])/2)<1e-6);
    }
    for(let i=0;i<track.N;i+=5){
      const s=i*track.ds;
      const ais=Array.from({length:7},(_,j)=>({s:s+(i%2?0:(j+1)*8.1)}));
      const {marker,dots}=raceDots(points,track,{s},ais);
      assert.ok(Math.hypot(marker[0]-points[i][0],marker[1]-points[i][1])<1e-6);
      assert.equal(new Set(dots.map(dot=>dot.color)).size,7);
      for(const [j,dot] of dots.entries()){
        const {x,y}=dot;
        assert.ok(x>=6&&x<=186&&y>=6&&y<=122);
        assert.ok(Math.hypot(x-marker[0],y-marker[1])>=11);
        for(const other of dots.slice(0,j))assert.ok(Math.hypot(x-other.x,y-other.y)>=9);
      }
      assert.equal(raceDots(points,track,{s},[]).dots.length,0);
    }
  });

  test(name+' keeps eight moving racers separate across frames and the finish line',()=>{
    const cfg=createRaceConfig();
    configureCourse(cfg,course);
    const track=buildTrackData(course,cfg),points=projectCircuit(track);
    // Lake also has a narrow gap between the flag and the top edge.
    const packs=[Array.from({length:7},(_,i)=>(7-i)*8.1)];
    if(name==='lake')packs.push(Array(7).fill(60));
    for(const offsets of packs){
      let previous=null;
      for(let s=0;s<track.length+3;s+=1.5){
        const ais=offsets.map(offset=>({s:s+offset}));
        const frame=raceDots(points,track,{s},ais,previous);
        const {marker,dots}=frame;
        assert.equal(dots.length,7);
        assert.deepEqual(marker,circuitPoint(points,track,s));
        for(const [i,{x,y,color}] of dots.entries()){
          assert.ok(x>=6&&x<=186&&y>=6&&y<=122);
          assert.ok(Math.hypot(x-marker[0],y-marker[1])>=11);
          for(let j=0;j<i;j++)assert.ok(Math.hypot(x-dots[j].x,y-dots[j].y)>=9);
          if(previous){
            const last=previous.dots[i];
            assert.equal(color,last.color);
            assert.ok(Math.hypot(x-last.x,y-last.y)<5,`racer ${i} jumped at ${s} m`);
          }
        }
        previous=frame;
      }
    }
  });
}
