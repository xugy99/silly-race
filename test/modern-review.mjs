import assert from 'node:assert/strict';
import {existsSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {modernCars} from '../src/edition.mjs';
import {COURSES} from '../src/tracks/courses.mjs';

const references={
  lake:'Lakeside-GP-Extreme',cape:'Cape-Zephyr',blossom:'Blossom-Pass',
  forest:'Pine-Ridge-Rally',mesa:'Red-Mesa-Rally',alpine:'Alpine-Pass',
  city:'Midnight-Heights',neon:'Neon-Loop',orbit:'Orbital-Run'
};

// Stations in metres along the unchanged centreline. Use the live race,
// including AI traffic, jumps and full-speed corner entry. No pose changes.
const stations={
  lake:[415,1250],cape:[351,1600],blossom:[310,1550],forest:[340,1130],
  mesa:[312,1410],alpine:[332,2920],city:[491,986],neon:[392,1520],orbit:[469,1760]
};

// Local review only. Keep the actual screenshots separate and link to the
// owner's concept directory. Never copy a painting into the game or the package.
function report(directory,rows){
  const refs=resolve(process.env.OCTANE_CONCEPTS||'.cartoon-review/modern-concepts');
  const pair=(label,file,ref)=>`<h2>${label}</h2><div>
    <figure><figcaption>Chrome capture</figcaption><a href="${file}.jpg"><img src="${file}.jpg"></a></figure>
    <figure><figcaption>Concept</figcaption><img src="${pathToFileURL(join(refs,ref+'.png'))}"></figure></div>`;
  const links=readdirSync(directory).filter(f=>f.endsWith('.jpg')).sort().map(f=>`<a href="${f}">${f}</a>`).join(' · ');
  const previous=process.env.OCTANE_PREVIOUS;
  const compare=file=>previous&&existsSync(join(previous,file+'.jpg'))&&existsSync(join(directory,file+'.jpg'))?`<div><figure><figcaption>Previous run</figcaption><img src="${pathToFileURL(join(previous,file+'.jpg'))}"></figure>
    <figure><figcaption>This run</figcaption><img src="${file}.jpg"></figure></div>`:'';
  const html=`<!doctype html><meta charset="utf-8"><title>Extreme Circuit review</title>
    <style>body{background:#07162a;color:#e4f3ff;font:16px system-ui}div{display:flex;gap:1vw}figure{margin:0;width:48vw}img{width:100%}a{color:cyan}details{line-height:1.75}h2{margin-top:2em}</style>
    <h1>Extreme Circuit · Local review</h1>
    <details><summary>All actual captures</summary>${links}</details>
    ${compare('title')}
    ${compare('garage-comet')}
    ${pair('Setup','garage-comet','modern-menu')}
    ${modernCars.map(id=>compare('cockpit-straight-'+id)+compare('cockpit-'+id)).join('')}
    ${rows.flatMap(r=>r.cockpit||[]).map(({file,metres,kmh})=>
      compare(file)+pair('Cape Zephyr · cockpit · '+metres+' m · '+kmh+' km/h',file,references.cape)).join('')}
    ${rows.map(({track,modern,cartoon,views})=>compare('modern-'+track)+
      pair(COURSES[track].name+' · start','modern-'+track,references[track])+
      views.map(({file,metres,kmh})=>compare(file)+pair(COURSES[track].name+' · '+metres+' m · '+kmh+' km/h',file,references[track])).join('')+
      `<p>First four seconds after the start capture · Modern ${modern.fps} fps / ${modern.calls} calls · <a href="cartoon-${track}.jpg">Cartoon</a> ${cartoon.fps} fps / ${cartoon.calls} calls</p>`).join('')}`;
  writeFileSync(join(directory,'review.html'),html);
  writeFileSync(join(directory,'performance.json'),JSON.stringify(rows,null,2));
}

// Start on the six-car, one-lap setup. Exercise the actual change handlers,
// then restore the original event before the matched driving captures.
export async function reviewEventControls({ev,key,pad,shot}){
  const active=()=>ev('document.activeElement.id');
  const laps=()=>ev('[__game.settings.laps,document.getElementById("raceLength").textContent]');
  await key('ArrowDown');await key('ArrowDown');
  assert.equal(await active(),'lapCount');
  await key('ArrowRight');
  assert.deepEqual(await laps(),[2,'5.47 km']);
  assert.equal(await active(),'lapCount');
  await key('ArrowLeft');await key('Escape');
  assert.deepEqual(await laps(),[1,'2.74 km']);
  assert.equal(await ev("menu.dataset.page"),'setup');
  await pad(13);await pad(13);await pad(13);
  assert.equal(await active(),'gridCount');
  await pad(15);
  assert.equal(await ev('__game.settings.gridSize'),1);
  assert.equal(await ev('opponents.getClientRects().length'),0);
  await pad(14);await pad(12);await pad(15);
  assert.equal(await ev('__game.settings.gridSize'),6);
  assert.deepEqual(await laps(),[2,'5.47 km']);
  await shot('event-pad');
  await pad(14);await pad(1);
  assert.deepEqual(await laps(),[1,'2.74 km']);
  assert.equal(await ev("menu.dataset.page"),'setup');
}

export async function review({ev,wait,navigate,send,shot,shotDir,stateProbe,check}){
  const rows=[];
  // A 250 ms poll can miss a bend by more than one car length.
  // Switch to the game frame clock for the last 30 m. Keep driving
  // through capture and report the distance at the request.
  const stationReached=async target=>{
    await wait(`__game.mode==='racing' && __game.player.s>=${target-30}`,300);
    const view=await ev(`new Promise((resolve,reject)=>{
      const limit=setTimeout(()=>reject(Error('Station timed out at ${target} m')),30000);
      const read=()=>{
        if(__game.mode==='racing' && __game.player.s>=${target} && __game.speed>15){
          clearTimeout(limit);
          resolve({metres:Math.round(__game.player.s),kmh:Math.round(__game.speed*3.6),time:__game.time});
        }else requestAnimationFrame(read);
      };
      read();
    })`);
    assert.ok(view&&view.metres>=target&&view.metres<target+8,'Missed station '+target+' m at '+view?.metres);
    return view;
  };
  const sample=()=>ev(`new Promise(done=>{
    let start=performance.now(),frames=0,calls=0,triangles=0;
    let hidden=document.hidden,previous=start,longest=0;
    function measure(now){
      hidden=hidden||document.hidden;
      longest=Math.max(longest,now-previous);previous=now;
      const r=__game.renderStats;frames++;calls+=r.calls;triangles+=r.triangles;
      if(now-start<4000)requestAnimationFrame(measure);
      else done({hidden,longestFrameMs:Math.round(longest),fps:+(frames*1000/(now-start)).toFixed(1),calls:Math.round(calls/frames),
        triangles:Math.round(triangles/frames),frames,buffer:__game.renderBuffer,roster:__game.ai.map(a=>a.kind)});
    }requestAnimationFrame(measure)
  })`);
  const ready="window.__game?.ready && !document.getElementById('startbtn').disabled && __game.menuPreview?.placement && __game.menuPreview.course===__game.course && __game.menuPreview.car===__game.vehicle.kind && !__game.menuPreview.loading";
  const key=async code=>{
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code,key:code});
  };
  const click=async selector=>{
    const {x,y}=await ev(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  };
  const frame=()=>ev('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
  const pad=async n=>{
    await ev(`virtualPad.buttons[${n}]={pressed:true,value:1}`);await frame();
    await ev(`virtualPad.buttons[${n}]={pressed:false,value:0}`);await frame();
  };
  const load=async (edition,track,car='comet',grid=6)=>{
    await navigate(new URLSearchParams({edition,track,car,grid,laps:1,mute:1,items:'off',demo:0}));
    await wait(ready);
    await ev("window.virtualPad={connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[virtualPad]})");
    assert.equal(await ev('__game.soundEnabled'),false);
  };
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,mobile:false,deviceScaleFactor:1});
  await load('modern','lake');
  await wait("document.querySelectorAll('#garageGrid canvas[data-ready]').length===6");
  assert.deepEqual(await ev('__game.vehicleOptions'),modernCars);
  for(const id of modernCars){
    await click('[data-choice='+id+']');
    await wait(ready+" && __game.vehicle.kind==='"+id+"'");
    await frame();
    assert.equal(await ev('__game.menuPreview.placement.blocked'),0);
    await shot('garage-'+id);
  }
  await pad(15);await wait(ready+" && __game.vehicle.kind==='comet'");
  await pad(5);await wait(ready+" && __game.course==='cape'");await shot('circuit');
  await pad(4);await wait(ready+" && __game.course==='lake'");
  await key('Escape');await wait("menu.dataset.page==='title'");await shot('title');
  await pad(0);await wait("menu.dataset.page==='setup'");
  await reviewEventControls({ev,key,pad,shot});
  await pad(3);await wait("menu.dataset.page==='options'");await shot('settings');
  await click('#nativeGraphicsPage');await wait("menu.dataset.page==='graphics'");await shot('graphics');
  await click('.graphicsDone');await wait("menu.dataset.page==='setup'");
  await click('#onlineTab');await wait("onlinePanel.getClientRects().length");await shot('online-connect');
  assert.deepEqual(await ev('Array.from(netCar.options,o=>o.value)'),modernCars);
  await pad(1);check();
  for(const track of Object.keys(references)){
    const row={track,views:[]};
    for(const edition of ['modern','cartoon']){
      if(track!=='lake'||edition!=='modern')await load(edition,track);
      if(edition==='modern'){
        await wait("document.querySelectorAll('#garageGrid canvas[data-ready]').length===6");
        await frame();
        await shot('modern-'+track+'-menu');
        await click('#startbtn');
      }
      else await ev('__game.start()');
      if(track==='lake'&&edition==='modern'){
        await wait("!loading.classList.contains('hidden')");await shot('loading');
      }
      await wait("__game.mode==='racing'");
      await ev('__game.setCamera("chase");__game.autopilot(true)');
      await wait('__game.speed>25 && __game.time>3');
      const roster=await ev('__game.ai.map(a=>[a.kind,a.lod])');
      if(edition==='modern'){
        assert.deepEqual(roster.map(a=>a[0]).sort(),modernCars.slice(1).sort());
        assert.ok(roster.every(a=>a[1]==='full'));
      }
      await shot(edition+'-'+track);
      row[edition]=await sample();
      row[edition].browser=await ev(stateProbe);
      if(edition==='modern'){
        for(const [index,target] of stations[track].entries()){
          console.log('Driving to',track,target,'m');
          const view=await stationReached(target);
          const file='modern-'+track+(index?'-sector':'-bend');
          await shot(file);
          row.views.push({file,...view});
          console.log('Captured',file,view);
          if(index===1)row.sector=await sample();
        }
      }
      if(track==='lake'&&edition==='modern'){
        await pad(9);await wait("__game.mode==='paused'");await shot('pause');
        await click('#pauseGraphics');await shot('pause-settings');
        await pad(1);await pad(1);
        await wait("__game.mode==='finished' && !results.classList.contains('hidden')",420);
        await shot('results');
      }
      check();
    }
    rows.push(row);report(shotDir,rows);console.log('Track comparison',row);
  }
  for(const id of modernCars){
    await load('modern','lake',id,1);
    await pad(9);await wait("__game.mode==='racing'");
    await key('KeyC');await key('KeyC');await wait("__game.camInfo().view==='cockpit'");
    // A valid grip can still be obscured by trim close to the eye.
    // Check that only first person excludes these pieces.
    const trim={manta:'S5NoseCarbonDark',rose:'V31YunyunHelmetPearl',ember:'Ember helmet strip',star:'Star cockpit-only trim obstruction'}[id];
    const checkTrim=async exterior=>{
      if(!trim)return;
      const state=await ev(`(()=>{
        const pieces=[];
        __game.vehicleGroup.traverse(m=>{
          if(m.isMesh&&[m.name,m.material.name].includes(${JSON.stringify(trim)}))pieces.push(m.visible);
        });
        return pieces;
      })()`);
      assert.ok(state.length&&state.every(v=>v===exterior),id+' '+trim+' expected exterior '+exterior+' got '+JSON.stringify(state));
    };
    await wait('__game.authoredRig.cockpit && !__game.authoredRig.exterior');
    await checkTrim(false);
    // Check the skin in the moving browser as well as the offline GLB.
    // Read the actual wheel and both hands in the same animation frame.
    const pose=async()=>{
      const {grip,wheel}=await ev('({grip:__game.vehicleGroup.userData.steeringGrip,wheel:__game.authoredRig.steering})');
      assert.equal(grip.kind,'yoke');
      assert.ok(grip.skinnedMeshes>0&&grip.hands.length===2);
      assert.equal(grip.wheelAngle,wheel);
      assert.ok(grip.hands.every(h=>h.angle===wheel&&h.rimError<.006&&h.release===0));
      return grip;
    };
    const neutral=await pose();
    assert.ok(Math.abs(neutral.wheelAngle)<.1);
    const anchor=neutral.hands.map(h=>h.shoulder);
    let previous=0;
    for(const [axis,label] of [[-1,'left'],[1,'right'],[0,'release']]){
      await ev('virtualPad.axes[0]='+axis);
      await wait(axis?'__game.authoredRig.steering*('+axis+') < -1.5':
        'Math.abs(__game.authoredRig.steering)<.04',12);
      const grip=await pose();
      assert.ok(Math.abs(grip.wheelAngle)<=1.65+1e-6);
      if(axis&&previous)assert.ok(previous*grip.wheelAngle<0);
      previous=grip.wheelAngle;
      assert.deepEqual(grip.hands.map(h=>h.shoulder),anchor);
      await shot('cockpit-'+label+'-'+id);
    }
    await ev('virtualPad.buttons[7]={pressed:true,value:1}');
    await wait('__game.time>4 && __game.speed>24 && __game.player.s>98');
    await shot('cockpit-straight-'+id);
    await ev('virtualPad.axes[0]=.64');await wait('Math.abs(__game.authoredRig.steering)>.04');
    assert.deepEqual((await pose()).hands.map(h=>h.shoulder),anchor);
    await shot('cockpit-'+id);
    const rig=await ev('__game.authoredRig');
    assert.equal(rig.lod,'full');assert.equal(rig.wheels,id==='star'?6:4);
    assert.equal(rig.cockpit,true);assert.equal(rig.exterior,false);
    await pad(3);await wait("__game.camInfo().view==='chase' && __game.authoredRig.exterior");
    await checkTrim(true);
    await shot('rear-'+id);check();
  }
  // Drive the same two coastal turns at eye level. A sightline that is
  // clear in chase can still be blocked by a rail or a crown from here.
  await load('modern','cape');
  await click('#startbtn');await wait("__game.mode==='racing'");
  await ev('__game.setCamera("cockpit");__game.autopilot(true)');
  await wait("__game.camInfo().view==='cockpit' && __game.ai.length===5 && __game.ai.every(a=>a.lod==='full')");
  const cape=rows.find(row=>row.track==='cape');
  cape.cockpit=[];
  for(const [index,target] of stations.cape.entries()){
    const view=await stationReached(target);
    const file='modern-cape-cockpit-'+(index?'sector':'bend');
    assert.equal(await ev("__game.camInfo().view==='cockpit' && __game.authoredRig.cockpit && !__game.authoredRig.exterior"),true);
    await shot(file);check();
    cape.cockpit.push({file,...view});
    console.log('Captured',file,view);
  }
  report(shotDir,rows);
}
