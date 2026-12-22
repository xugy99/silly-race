import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../three.module.js';
import {COURSES} from '../src/tracks/courses.mjs';
import {createRaceConfig,configureCourse} from '../src/race/config.js';
import {buildTrackData} from '../src/tracks/track-data.js';
import {createNavigationCamera,navigationCamera,routeDistance,routeWindow,projectPoint,projectPolygon,NAV_WIDTH,NAV_HEIGHT,NAV_PAST,NAV_AHEAD} from '../src/ui/navigation-route.mjs';

for(const [key,course] of Object.entries(COURSES))test(key+' perspective window is finite, local and wraps the lap seam',()=>{
  const cfg=createRaceConfig();configureCourse(cfg,course);
  const track=buildTrackData(course,cfg),camera=createNavigationCamera();
  const center=new T.Vector3(),left=new T.Vector3(),right=new T.Vector3();
  for(let i=0;i<track.N;i++){
    const s=i*track.ds;
    const frame=navigationCamera(track,s,camera,undefined,course.width+5);
    track.trackPose(s,0,center);center.y+=.2;
    const marker=projectPoint(center,camera);
    assert.ok(marker[0]>NAV_WIDTH*.05&&marker[0]<NAV_WIDTH*.95);
    assert.ok(marker[1]>NAV_HEIGHT*.04&&marker[1]<NAV_HEIGHT*.90);
    assert.ok(frame.coverage[0]>.8||frame.coverage[1]>.72,JSON.stringify({key,s,frame}));
    const bounds=frame.bounds;
    assert.ok(bounds[0]>=.064&&bounds[1]>=.049&&bounds[2]<=.936&&bounds[3]<=.841);
    const ahead=routeWindow(track,s,course.width+5,0,NAV_AHEAD);
    assert.ok(ahead.every(point=>{const q=projectPoint(point,camera);return q&&q[0]>=NAV_WIDTH*.064&&q[0]<=NAV_WIDTH*.936&&q[1]>=NAV_HEIGHT*.049&&q[1]<=NAV_HEIGHT*.841;}));
    const ribbon=routeWindow(track,s,course.width);
    const poly=projectPolygon(ribbon,camera);
    assert.ok(poly.length>=3&&poly.every(p=>p.every(Number.isFinite)));
    assert.ok(ribbon.length<200);
  }
  const s=track.length-2;
  const ribbon=routeWindow(track,s,course.width,0,NAV_AHEAD);
  track.trackPose(s, -course.width,left);track.trackPose(s+NAV_AHEAD,-course.width,right);
  assert.ok(Math.abs(ribbon[0].x-left.x)<.001);
  assert.ok(Math.abs(ribbon[ribbon.length/2-1].x-right.x)<.001);
  assert.equal(routeDistance(5-(track.length-2),track.length).toFixed(3),'7.000');
  assert.equal(routeDistance(track.length-5-2,track.length).toFixed(3),'-7.000');
  assert.ok(NAV_PAST+NAV_AHEAD<track.length);
});
test('near-plane clipping never projects behind-camera geometry',()=>{
  const camera=createNavigationCamera();camera.position.set(0,0,0);camera.lookAt(0,0,-1);camera.updateMatrixWorld();
  const p=projectPolygon([new T.Vector3(-1,0,-1),new T.Vector3(1,0,-1),new T.Vector3(0,1,1)],camera);
  assert.equal(p.length,4);assert.ok(p.flat().every(Number.isFinite));
});
