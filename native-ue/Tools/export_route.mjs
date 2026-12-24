import {pathToFileURL} from 'node:url';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
const here=dirname(fileURLToPath(import.meta.url));
const repo=resolve(process.argv[2] ?? resolve(here,'../..'));
const {COURSES}=await import(pathToFileURL(resolve(repo,'src/tracks/courses.mjs')));
const {buildTrackData}=await import(pathToFileURL(resolve(repo,'src/tracks/track-data.js')));
const {createRaceConfig,configureCourse}=await import(pathToFileURL(resolve(repo,'src/race/config.js')));
const c=createRaceConfig();
configureCourse(c,COURSES.lake);
const t=buildTrackData(COURSES.lake,c);
const rows=t.pos.map((p,i)=>[ -p.z,p.x,p.y,t.cum[i],i>175&&i<386 ? 1 : 0 ]);
writeFileSync(resolve(here,'../Source/OctaneNative/LakeRoute.inl'),
  '// Generated from the existing Lakeside GP control points and sampled curve; meters.\n'
  +'static constexpr double LakeLength = '+t.length.toFixed(8)+';\n'
  +'static constexpr FRouteSample LakeSamples[] = {\n'+rows.map(r=>'  {'+r.map(x=>x.toFixed(6)).join(', ')+'},').join('\n')+'\n};\n');
console.log('Route:',rows.length,'samples,',t.length,'m');
