// Samples every web course with the web game's own code. The driven routes stay identical.
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)),repo=resolve(process.argv[2]??resolve(here,'../..'));
const load=file=>import(pathToFileURL(resolve(repo,file)));
const [{COURSES},{buildTrackData},{createRaceConfig,configureCourse}]=await Promise.all(['src/tracks/courses.mjs','src/tracks/track-data.js','src/race/config.js'].map(load));
const out=resolve(here,'../GeneratedInput/routes');mkdirSync(out,{recursive:true});
for(const [key,course] of Object.entries(COURSES)){
  const config=createRaceConfig();configureCourse(config,course);const track=buildTrackData(course,config);
  const {name,setting,width,gravel=false,snow=false,night=false}=course;
  // Unreal metres: X = -web z, Y = web x, Z = web y; the fourth value is the distance along the lap.
  const samples=track.pos.map((p,i)=>[-p.z,p.x,p.y,track.cum[i]].map(v=>+v.toFixed(6)));
  writeFileSync(resolve(out,`${key}.json`),JSON.stringify({key,name,setting,width,gravel,snow,night,length:track.length,jumps:track.jumps,samples}));
  console.log(`${key}: ${samples.length} samples, ${track.length.toFixed(1)} m`);
}
