import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSES} from '../src/tracks/courses.mjs';
import {courseWeather} from '../src/race/course-weather.mjs';
import {roadSurface} from '../src/tracks/physical-surfaces.mjs';
import {readLaunchOptions} from '../src/race/launch-options.mjs';

test('precipitation is snow on Alpine and rain elsewhere, while clear stays dry',()=>{
  for(const [key,course] of Object.entries(COURSES)){
    assert.equal(courseWeather(course,'rain'),key==='alpine'?'snow':'rain');
    assert.equal(courseWeather(course,'snow'),key==='alpine'?'snow':'rain');
    assert.equal(courseWeather(course,'clear'),'clear');
  }
  assert.equal(readLaunchOptions('?track=alpine&weather=snow').weather,'clear');
  assert.equal(courseWeather(COURSES.alpine,readLaunchOptions('?track=alpine&weather=rain').weather),'clear');
});
test('snow weather retains packed snow and non-snow rain retains wet asphalt',()=>{
  assert.equal(roadSurface(COURSES.alpine,courseWeather(COURSES.alpine,'rain')),'snow_packed');
  assert.equal(roadSurface(COURSES.alpine,'clear'),'snow_packed');
  assert.equal(roadSurface(COURSES.lake,courseWeather(COURSES.lake,'snow')),'asphalt_wet');
  assert.equal(roadSurface(COURSES.lake,'clear'),'asphalt_dry');
});
