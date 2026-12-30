import {multiplayerMenu} from './ui/multiplayer-menu.js';
import {engineRev,gearFor} from './vehicles/instruments.js';
import {makeNativeMenus} from './ui/native-menus.js';
import {makeLiveSetup} from './ui/live-setup.js';
import {nativeCourses} from './ui/native-menu-catalog.mjs';
import {VEHICLE_ASSETS} from '../assets/vehicles/catalog.mjs';
import { WIDTH, HEIGHT, fitScreen, showSpecs, bindHelp, loadingScreen, nextPaint, loadCourse } from './ui/garage.js';
import { hexString } from './shared/art.js';
import * as THREE from 'three';
import { createRaceConfig, configureCourse, DRIVERS, LEVELS } from './race/config.js';
import { createVehicleCatalog, applyCourseSurface, BASE_VEHICLE_ORDER } from './vehicles/catalog.js';
import { buildTrackData } from './tracks/track-data.js';
import { createParticles } from './render/particles.js';
import { makeCar as buildCar } from './vehicles/car-factory.js';
import { createSimulation, resetDrift } from './race/simulation.js';
import { drivingShortcut, menuShortcut, unavailableDrivingAction } from './race/controller-actions.mjs';
import { navigateControls } from './ui/controller-navigation.mjs';
import { createDrivingControls } from './race/driving-controls.mjs';
import { createSimcadePreferences } from './race/simcade-preferences.mjs';
import { isRallyCar, presetIds, selectPhysicsEngine, supportsDrivingModes } from './race/engine-selection.mjs';
import { createTelemetryHistory } from './race/telemetry-history.mjs';
import { createFixedClock, FIXED_STEP } from './race/simulation-clock.mjs';
import { buildPhysicalRoad, buildPhysicalShoulders } from './tracks/physical-road.mjs';
import { createPhysicalRoadRaycast, createHeightfieldRaycast, combineGroundQueries } from './tracks/physical-raycast.mjs';
import { roadSurface } from './tracks/physical-surfaces.mjs';
import { buildPhysicalBarriers } from './tracks/physical-barriers.mjs';
import { createPhysicsDebug } from './render/physics-debug.js';
import { createDrivingCamera } from './render/driving-camera.js';
import { createAudio } from './render/audio.js';
import { createPlayerTelemetry } from './ui/player-telemetry.js';
import { bindRaceUI, createToast, fmtTime, updateHud } from './ui/hud.js';
import { clamp } from './shared/math.js';
import { idleMovie, makeReel } from './cinema/cinema.js';
import { chapterCast } from './cinema/screenplay.mjs';
import { SPECIALS } from './race/abilities.mjs';
import { ITEMS } from './race/items.mjs';
import {F1_YOKE_LOCK_RAD} from './vehicles/steering-grip.mjs';
import {arcade,modern,cartoon,edition,editions,realCars,practiceCars,compatibleRoom,modernRaceTarget,setupKey,onlineKey} from './edition.mjs';
import { raceItems } from './render/item-effects.js';
import { dynamics } from './race/race-dynamics.mjs';
import { makeMirror } from './render/race-views.js';
import { COURSES } from './tracks/courses.mjs';
import { makeTrackPreview } from './ui/track-preview.js';
import {trimGarageCache} from './ui/garage-cache.mjs';
import { makeShowroom } from './ui/showroom.js';
import { readLaunchOptions, configuredGridSize } from './race/launch-options.mjs';
import { courseWeather } from './race/course-weather.mjs';
import {polo2009Available} from './vehicles/polo2009-assets.js';
import { DRIFT_MIN_SPEED } from './race/vehicle-physics.mjs';

const {
  makeMenu,createCourseWorld,createLighting,createMinimap,
  cartoonizeVehicle, createMusic,musicScene, createSpeedBlur, filmPass
}=await editions[edition].load();

window.__errors = window.__errors || [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e)));

// low-fx mode for headless/software rendering tests: ?lowfx=1
const launch=readLaunchOptions(location.search,{embedded:window.parent!==window});
if(!arcade&&!launch.reel&&!new URLSearchParams(location.search).has('demo')){
  try{const saved=localStorage.getItem('octane.openingFilm');if(saved==='on'||saved==='off')launch.demo=saved==='on';}catch{}
}

const LOWFX=launch.lowfx;
const filming=launch.reel;
const solo=!arcade&&!filming&&!launch.full;
const fixedClock=createFixedClock();
let sdkRaceTicks=0,finishedRecordEligible=true;
let engine='arcade';
const simcadePreferences=createSimcadePreferences();
for(const kind of Object.keys(presetIds)){
  simcadePreferences.setAssists(kind,launch.mode,{});
  if(launch.setup!=='auto'&&isRallyCar(kind))simcadePreferences.setRallySetup(kind,launch.setup);
}

const CFG = createRaceConfig();
let level=LEVELS.Normal,itemsRequested=true,itemsEnabled=true,itemSystem;
const colors={};

const VEHICLES = createVehicleCatalog({balanced:arcade});
const importedCars=Object.fromEntries(Object.entries(VEHICLE_ASSETS).filter(([,entry])=>entry.loader).map(([id,entry])=>[id,async()=> (await import('./vehicles/'+entry.loader))[entry.fit]]));
const soloCars=practiceCars;
const hasPolo2009=!modern&&await polo2009Available({full:launch.full||launch.car==='polo2009'});
const garage=arcade ? BASE_VEHICLE_ORDER
  : solo ? [...soloCars,'polo2009'] : realCars;
const VEHICLE_ORDER=garage.filter(kind=>kind!=='polo2009'||hasPolo2009);
let GRID_SIZE=configuredGridSize(launch,arcade?8:DRIVERS.length+1);
let playerV = arcade?VEHICLES.comet:VEHICLES.f1;
const gridSlot=i=>({s:10+(GRID_SIZE-1-i)*8.1,lat:i%2===0?-2.4:2.4});
const paintFor=kind=>colors[kind]??VEHICLES[kind].tint;

const conditions={weather:launch.weather,time:launch.time??'dusk'};
let chosenTime=launch.time;
function updateWeather(){
  if(arcade){conditions.weather='clear';return;}
  const course=COURSES[courseKey];
  conditions.weather=courseWeather(course,conditions.weather);
  const control=document.getElementById('precipWeather');
  const precip=courseWeather(course,'rain');
  control.value=precip;
  document.getElementById('precipIcon').setAttribute('href',precip==='snow'?'#snowflake':'#rain');
  document.getElementById('precipLabel').textContent=precip==='snow'?'Snow':'Rain';
  document.querySelector('input[name=weather][value='+conditions.weather+']').checked=true;
}
function updateTime(){
  if(arcade){conditions.time='day';return;}
  conditions.time=chosenTime??(night?'night':courseKey==='lake'||courseKey==='mesa'?'dusk':'day');
  document.querySelector('input[name=time][value='+conditions.time+']').checked=true;
}
function drivingModesAvailable(){
  return !arcade&&supportsDrivingModes(launch.engine,selKind,courseKey);
}
function selectedEngine(mode=simcadePreferences.assists(selKind).mode){
  return arcade?'arcade':selectPhysicsEngine(launch.engine,selKind,courseKey,mode);
}
function refreshItemOption(){
  const sdk=selectedEngine()==='simcade';
  const checkbox=document.getElementById('useItems');
  itemsEnabled=!solo&&!sdk&&itemsRequested;
  checkbox.checked=itemsEnabled;
  checkbox.disabled=solo||sdk;
  document.getElementById('itemsToggle').dataset.sdk=String(sdk);
  document.getElementById('itemsLabel').textContent=sdk?'Race items disabled in Simcade':'Race items';
}
function refreshRallySetup(){
  const visible=isRallyCar(selKind)&&selectedEngine()==='simcade';
  const option=document.getElementById('pumaSetupOption');
  const select=document.getElementById('pumaSetup');
  option.classList.toggle('hidden',!visible);
  document.getElementById('nativeRallyAutoRow').classList.toggle('hidden',visible);
  select.disabled=worldReady;
  if(visible){
    select.value=simcadePreferences.rallySetup(selKind,COURSES[courseKey]);
    document.getElementById('rallySetupLabel').textContent='Car setup';
  }
}
function setSdkSetup(value){
  if(G.mode!=='menu'||worldReady||loading.active||!isRallyCar(selKind)||
    selectedEngine()!=='simcade')return false;
  return simcadePreferences.setRallySetup(selKind,value);
}
const assistFields={tc:'softTcStrength',abs:'softAbsStrength',stability:'yawStabilityAssist',countersteer:'counterSteerAssist'};
function refreshDrivingHint(){
  ui.handbrake.textContent=selKind==='mclaren'&&selectedEngine()==='simcade'
    ? 'Toggle X / Z aero' : (selKind==='mazda6'||selKind==='polo2009')&&selectedEngine()==='simcade' ? 'Rear parking brake' : 'Drift while steering / Handbrake';
}
function refreshSdkAssistControls(){
  const panel=document.getElementById('sdkAssistSettings');
  const available=drivingModesAvailable();
  panel.classList.toggle('hidden',!available);
  const nativeMode=document.getElementById('nativeModeSelect');nativeMode.disabled=!available;document.getElementById('nativeAdvanced').disabled=!available;
  if(!available){panel.open=false;nativeMode.value='fun';return;}
  const settings=simcadePreferences.assists(selKind);
  const sdk=selectedEngine()==='simcade';
  const mode=document.getElementById('sdkAssistMode');
  mode.value=settings.mode;nativeMode.value=settings.mode;
  mode.disabled=worldReady&&!sdk;nativeMode.disabled=mode.disabled;
  mode.querySelector('[value=fun]').disabled=worldReady&&sdk;
  document.getElementById('sdkAssistSummary').textContent='Driving mode: '+mode.selectedOptions[0].textContent+(sdk?' / Camera':' / Arcade');
  document.getElementById('drivingModeHelp').textContent=worldReady
    ? 'Return to the garage to switch between Arcade and Simcade.'
    : sdk?'Sport, Pro and Simulation use Simcade physics.':'Fun uses the original Arcade handling.';
  document.getElementById('sdkAssistOptions').classList.toggle('hidden',!sdk);
  if(!sdk)return;
  const cameraSettings=simcadePreferences.camera(selKind);
  for(const input of panel.querySelectorAll('[data-camera]')){
    input.value=cameraSettings[input.dataset.camera];
    input.nextElementSibling.value=Math.round(Number(input.value)*100)+'%';
  }
  for(const input of panel.querySelectorAll('[data-assist]')){
    const value=settings.profile[assistFields[input.dataset.assist]];
    input.value=value;
    input.nextElementSibling.value=Math.round(value*100)+'%';
  }
}
function changeSdkAssists(mode,overrides){
  if(!drivingModesAvailable())return;
  if(G.mode!=='paused'&&(G.mode!=='menu'||worldReady||loading.active))return;
  if(worldReady&&(engine!==selectedEngine(mode)||engine!=='simcade')){
    refreshSdkAssistControls();return;
  }
  const settings=simcadePreferences.setAssists(selKind,mode,overrides);
  if(G.mode==='paused')simulation.playerDriver.setAssistProfile(settings.mode,settings.overrides);
  refreshSdkAssistControls();
  refreshItemOption();
  refreshRallySetup();
  refreshDrivingHint();
}
function setupRaceOptions(){
  const assistPanel=document.getElementById('sdkAssistSettings');
  const assistMode=document.getElementById('sdkAssistMode');
  document.getElementById('nativeModeSelect').onchange=e=>{changeSdkAssists(e.target.value,{});e.target.blur();};
  document.getElementById('nativeAdvanced').onclick=()=>{if(!assistPanel.classList.contains('hidden'))assistPanel.open=!assistPanel.open;};
  assistMode.onchange=()=>{changeSdkAssists(assistMode.value,{});assistMode.blur();};
  for(const input of assistPanel.querySelectorAll('[data-assist]')){
    input.oninput=()=>{
      const {mode,overrides}=simcadePreferences.assists(selKind);
      changeSdkAssists(mode,{...overrides,[input.dataset.assist]:Number(input.value)});
    };
  }
  for(const input of assistPanel.querySelectorAll('[data-camera]')){
    input.oninput=()=>{
      if(G.mode!=='paused'&&(G.mode!=='menu'||worldReady||loading.active))return;
      if(selectedEngine()!=='simcade')return;
      simcadePreferences.setCamera(selKind,{...simcadePreferences.camera(selKind),[input.dataset.camera]:Number(input.value)});
      refreshSdkAssistControls();
    };
  }
  document.getElementById('resetSdkAssists').onclick=()=>changeSdkAssists(assistMode.value,{});
  const setup=document.getElementById('pumaSetup');
  setup.onchange=()=>{setSdkSetup(setup.value);refreshRallySetup();setup.blur();};
  const laps=document.getElementById('lapCount'),difficulty=document.getElementById('difficulty');
  const paint=document.getElementById('paintColor'),items=document.getElementById('useItems');
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(setupKey)||'{}')||{};}catch{}
  const grid=document.getElementById('gridCount');
  if(modern)for(const option of [...grid.options])if(Number(option.value)>VEHICLE_ORDER.length)option.remove();
  grid.value=String(GRID_SIZE);grid.disabled=solo||filming;
  grid.onchange=()=>{if(!worldReady&&!solo)GRID_SIZE=Number(grid.value);grid.blur();};
  const choices=Array.from(document.querySelectorAll('#raceSetup input[type=radio]'))
    .filter(control=>!arcade||!['weather','time'].includes(control.name));
  updateTime();
  updateWeather();
  for(const control of choices)control.onchange=()=>{
    if(control.name==='time')chosenTime=control.value;
    conditions[control.name]=control.value;
    if(control.name==='weather')updateWeather();
    save();
  };
  itemsRequested=!solo&&launch.items;
  refreshItemOption();
  for(const kind of VEHICLE_ORDER){
    const c=saved.colors?.[kind];
    if(!VEHICLES[kind].fixedPaint && Number.isInteger(c) && c>=0 && c<=0xffffff)colors[kind]=c;
  }
  laps.value=String(launch.laps);
  difficulty.value=launch.difficulty;
  function read(){
    CFG.laps=Number(laps.value);
    level=LEVELS[difficulty.value];
    if(!items.disabled)itemsRequested=items.checked;
    refreshItemOption();
  }
  function save(){
    read();
    if(!solo){try{localStorage.setItem(setupKey,JSON.stringify({colors}));}catch{}}
  }
  read();
  paint.oninput=()=>{
    if(paint.disabled){paint.value=hexString(paintFor(selKind));return;}
    colors[selKind]=parseInt(paint.value.slice(1),16);
    player.car.repaint(colors[selKind]);
    save();
  };
  for(const control of [laps,difficulty,paint,items])control.onchange=()=>{save();control.blur();};
}

let movie,director,speedBlur,expose,nativeMenus,manualRenderScale=null,preferredTelemetry='off';
const soloTracks=[...document.querySelectorAll('#soloTracks button')];
const courseKeys=solo?soloTracks.map(button=>button.dataset.course):Object.keys(nativeCourses);
let courseKey=courseKeys.includes(launch.track)?launch.track:'lake';
let gravel=false, night=false, worldReady=false;
let world, mirror, cityRoad, tireMarks, particles, simulation, physicsDebug;
let onlineMenu,onlineRace=null,onlineBar,onlineSubject,onlineCamera,onlinePaused=false,onlineHandoff=false;
let lighting, drivingCamera;
function selectCourse(key,direction=1){
  if(worldReady || (G.mode==='menu' && loading.active) || !courseKeys.includes(key))return false;
  courseKey=key;
  const course=COURSES[key];
  gravel=!!course.gravel;
  night=!arcade&&!!course.night;
  updateTime();
  updateWeather();
  configureCourse(CFG, course);
  applyCourseSurface(VEHICLES, modern?Object.keys(VEHICLES):VEHICLE_ORDER, course);
  track=buildTrackData(course, CFG);
  minimap.buildMinimap(track, night, gravel);
  ui.handbrake.textContent='Drift while steering / Handbrake';
  ui.trackName.textContent=course.name;
  if(solo){
    for(const button of soloTracks)button.setAttribute('aria-pressed',button.dataset.course===key);
  }
  ui.trackStats.textContent=(course.snow?'Snow':gravel?'Gravel':'Asphalt')+'  ·  '+(track.length/1000).toFixed(2)+' km';
  if(G.mode==='menu'){
    applyCarSel();
    if(nativeMenus?.page==='track3d')preview?.show(key,track,course,direction);
    if(nativeMenus?.page==='track')nativeMenus.update({car:selKind,course:courseKey,carKeys:VEHICLE_ORDER,courseKeys,vehicles:VEHICLES,courses:COURSES,track});
  }
  return true;
}
function cycleCourse(step){
  const index=(courseKeys.indexOf(courseKey)+step+courseKeys.length)%courseKeys.length;
  selectCourse(courseKeys[index],step);
}
function backToGarage(){
  if(onlineRace)onlineRace.session.leave();
  const url=new URL(location.href);
  if(onlineRace){url.searchParams.delete('room');url.searchParams.delete('server');}
  url.searchParams.set('resume','garage');
  url.searchParams.set('track',courseKey);
  url.searchParams.set('car',selKind);
  if(!solo)url.searchParams.set('grid',String(GRID_SIZE));
  for(const name of ['time','weather']){
    if(arcade)continue;
    if(url.searchParams.has(name))url.searchParams.set(name,conditions[name]);
  }
  if(url.searchParams.has('items'))url.searchParams.set('items',itemsRequested?'on':'off');
  for(const [key,id] of [['laps','lapCount'],['difficulty','difficulty']]){
    if(url.searchParams.has(key))url.searchParams.set(key,document.getElementById(id).value);
  }
  if(url.href===location.href)location.reload();
  else location.replace(url.href);
}

let track;
let renderer, scene, camera, showroom, preview, liveSetup;
let poloInspect=null,poloCabinLook=null,poloExteriorLook=null;
const poloLookRotation=new THREE.Quaternion(),poloLookEuler=new THREE.Euler();

function makeCar(...args) {
  return buildCar(scene, VEHICLES, ...args);
}

/* ================= Game state ================= */
const G = {
  mode: 'boot',        // boot | menu | countdown | racing | paused | finished
  prevMode: null,
  time: 0,             // race clock (s)
  countdown: 0,
  timeScale: 1,
  assist: false,
  mirror: !LOWFX,
  speedUnit:'km/h',
  camMode: arcade?'chase':'cockpit',  // cockpit | chase | close
  shake: 0,
  rank: GRID_SIZE,
  rankTimer: 0,
  frames: 0,
  fpsT: 0,
  fpsEst: 0,
};

const player = {
  car: null,
  pos: new THREE.Vector3(),
  yaw: 0,
  speed: 0,
  steer: 0,
  slide: 0,
  driftDistance:0,
  skid:{angle:0,rate:0,lock:0,lateral:0}, kick:0,
  get drift(){return this.skid.angle;},
  get locked(){return this.skid.lock>.45;},
  idx: 0,
  s: 0,
  sPrev: 0,
  lat: 0,
  lap: 0,
  lapStart: 0,
  lapTimes: [],
  best: 0,
  sectorsMask: 0,
  wrongWay: false,
  scraping: false,
};

const ais = [];
const carGarage = new Map();

const AudioSys = createAudio(!launch.mute);
AudioSys.setHidden(document.hidden);
let musicStorage;
if(cartoon)try{musicStorage=localStorage;}catch{}
const music=cartoon ? createMusic({getContext:()=>AudioSys.ensureContext()?AudioSys.ctx:null,storage:musicStorage}) : null;
function syncMusic(){
  music?.update(musicScene(G.mode,courseKey,{loading:loading.active,filming,cinema:movie?.active,onlinePaused}),AudioSys.enabled,document.hidden);
}
function activateMusic(event){
  if(!event.isTrusted||filming)return;
  syncMusic();music.activate();
}
// Browser activation must come from a real click/tap/key, not boot or a timer.
if(cartoon)window.addEventListener('pointerup',activateMusic,{capture:true});
if(cartoon)window.addEventListener('keydown',activateMusic,{capture:true});

/* ================= Input ================= */
const keys = {};
const controls = createDrivingControls(keys, () => navigator.getGamepads?.() ?? []);
window.addEventListener('blur', () => controls.setActive(false));
window.addEventListener('focus', () => controls.setActive(!document.hidden));
document.addEventListener('visibilitychange', () => {
  AudioSys.setHidden(document.hidden);
  syncMusic();
  controls.setActive(!document.hidden && document.hasFocus());
  lastNow = performance.now();
  fixedClock.discardRemainder();
  simulation?.clearInterpolation();
});

function renderGarage(dt=0){
  if(liveSetup && nativeMenus?.page!=='track3d' && !poloInspect){
    liveSetup.request({track,courseKey,CFG,LOWFX,gravel,night,conditions});
    liveSetup.render(dt,onlineMenu&&!document.getElementById('onlinePanel').classList.contains('hidden')?'online':nativeMenus?.page);return;
  }
  if(preview?.active){
    const car=player.car;if(!car.ready){car.group.position.set(0,0,0);car.group.rotation.set(0,0,0);showroom.show(car);}
    preview.render(renderer,dt,showroom);
  }
  else{
    if(!player.car.ready){player.car.group.position.set(0,0,0);player.car.group.rotation.set(0,0,0);showroom.show(player.car);}
    showroom.frame(camera,nativeMenus?.page==='garage');
    if(poloInspect&&player.car?.kind==='polo2009'){
      const car=player.car;car.group.updateWorldMatrix(true,true);
      const origin=new THREE.Vector3(),target=new THREE.Vector3();
      if(poloInspect==='wheel'){
        const hub=car.spinners.find(w=>w.userData.front&&w.parent.position.x<0);hub.getWorldPosition(target);
        origin.set(-1,0,0).transformDirection(car.group.matrixWorld).multiplyScalar(1.70).add(target);camera.fov=27;
      }else if(poloInspect==='cabin'){
        origin.set(0,1.25,.72).applyMatrix4(car.chassis.matrixWorld);target.set(0,.80,-.63).applyMatrix4(car.chassis.matrixWorld);camera.fov=65;
      }else if(poloInspect==='dash'){
        origin.set(-.35,1.21,.22).applyMatrix4(car.chassis.matrixWorld);target.set(-.20,.80,-.65).applyMatrix4(car.chassis.matrixWorld);camera.fov=70;
      }
      camera.position.copy(origin);camera.lookAt(target);camera.updateProjectionMatrix();
    }
    if(!LOWFX)player.car?.updateLocalPaintEnvironment?.(renderer,showroom.scene,'garage',performance.now());
    renderer.render(showroom.scene,camera);
  }
}

// The garage keeps a small rotating cache. A slow preview can finish
// after another selection, but only the latest choice can enter the bay.
const carStage=document.getElementById('carStage');
function releaseCar(car){
  car.group.removeFromParent();
  const resources=new Set();
  car.group.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);
    if(node.isInstancedMesh)resources.add(node);
    if(node.isSkinnedMesh&&node.skeleton)resources.add(node.skeleton);
    for(const m of [node.material].flat()){
      if(!m)continue;
      resources.add(m);
      for(const value of Object.values(m))if(value?.isTexture)resources.add(value);
    }
  });
  for(const resource of resources){
    resource.dispose();
    if(resource.isTexture)resource.image?.close?.();
  }
}

// A single optional LOD, independent of the selected car and race roster.
async function loadMenuRival(kind){
  const rival=buildCar(null,VEHICLES,paintFor(kind),kind,{});
  try{
    const fit=await importedCars[kind]();
    await fit(rival,renderer.capabilities.getMaxAnisotropy(),undefined,true);
    if(cartoon)cartoonizeVehicle(rival);
    return rival;
  }catch(error){
    releaseCar(rival);
    throw error;
  }
}

async function showGarageCar(){
  const kind=selKind, load=importedCars[kind], opening=loading.active;
  playerV=VEHICLES[kind];
  document.getElementById('paintColor').disabled=!!load||!!playerV.fixedPaint;
  let car=carGarage.get(kind);
  if(!car){
    car=buildCar(null,VEHICLES,paintFor(kind),kind,{preview:true});
    if(load){
      const progress=opening?event=>loading.model(event,car.v.label):undefined;
      car.ready=load().then(fit=>fit(car,renderer.capabilities.getMaxAnisotropy(),progress,true)).then(()=>{if(cartoon)cartoonizeVehicle(car);});
    }
  }
  carGarage.delete(kind);
  carGarage.set(kind,car);
  player.car=car;
  if(car.ready){
    liveSetup?.loadingCar(true);
    ui.startbtn.disabled=true;
    carStage.setAttribute('aria-busy','true');
    try{
      await car.ready;
    }catch(error){
      if(carGarage.get(kind)===car){
        carGarage.delete(kind);
        releaseCar(car);
      }
      if(player.car===car && (opening||!loading.active))throw error;
      return;
    }
    car.ready=null;
    if(car!==player.car || !showroom || (!opening && loading.active))return;
  }
  liveSetup?.loadingCar(false);
  carStage.removeAttribute('aria-busy');
  ui.menu.dataset.vehicleArt=car.group.userData.vehicleArt||'procedural';
  const credit=document.getElementById('modelCredit');
  const author={puma:'kevin',polo:'NDesigns',skoda:'SenturyUK',mazda6:'Mona x Supercars'}[kind];
  credit.hidden=!author&&kind!=='polo2009';
  if(kind==='polo2009'){
    credit.href='./assets/vehicle-previews/polo2009-credit.txt';
    credit.textContent='Model by Merc_TV · CC BY 4.0 (source declaration)';
  }else if(author){
    credit.href='./assets/vehicle-previews/'+kind+'-credit.txt';
    credit.textContent='Model by '+author+' · CC BY 4.0';
  }
  showroom.show(car);
  liveSetup?.show(car);
  trimGarageCache(carGarage,car,cached=>liveSetup?.owns(cached),releaseCar);
  if(opening){
    loading.report(92,'Drawing the garage');
    await nextPaint();
    renderGarage();
    await liveSetup?.ready();
    renderGarage();
    await loading.reveal();
  }
  ui.startbtn.disabled=false;
}

let selKind = VEHICLE_ORDER.includes(launch.car)?launch.car:VEHICLE_ORDER[0];
function applyCarSel() {
  const V = VEHICLES[selKind];
  refreshItemOption();
  refreshRallySetup();
  refreshSdkAssistControls();
  refreshDrivingHint();
  showSpecs(V,gravel,VEHICLE_ORDER.indexOf(selKind),VEHICLE_ORDER.length);
  nativeMenus?.update({car:selKind,course:courseKey,carKeys:VEHICLE_ORDER,courseKeys,vehicles:VEHICLES,courses:COURSES,track});
  if(solo)document.title=COURSES[courseKey].name+' · '+V.label;
  document.getElementById('cameraViews').textContent=modern||soloCars.includes(selKind)?'Cockpit / Chase / Close':'Cockpit / Chase camera';
  if(!modern&&!soloCars.includes(selKind)&&selKind!=='polo2009'&&G.camMode==='close')setCamera('cockpit');
  document.getElementById('specialName').textContent=SPECIALS[selKind].name;
  document.getElementById('moveName').textContent=ITEMS[selKind].name;
  document.getElementById('paintColor').value=hexString(paintFor(selKind));
  if (G.mode === 'menu') {
    return showGarageCar().catch(showError);
  }
}
function cycleCar(d) {
  if(loading.active)return;
  const i = VEHICLE_ORDER.indexOf(selKind);
  selKind = VEHICLE_ORDER[(i + d + VEHICLE_ORDER.length) % VEHICLE_ORDER.length];
  applyCarSel();
}

function onPress(code) {
  if(loading.active || G.mode==='boot')return;
  if(onlineMenu&&!document.getElementById('onlinePanel').classList.contains('hidden')){if(code==='Escape')uiById('netClose').click();return;}
  if(onlinePaused){if(code==='Escape'||code==='KeyP'){if(ui.paused.classList.contains('graphics'))uiById('pauseGraphicsBack').click();else togglePause();}return;}
  // Catch a quick key tap even when it falls between two animation frames.
  if(onlineRace&&G.mode==='racing'&&(code==='KeyE'||(code==='KeyF'&&engine==='arcade'))){if(itemsEnabled&&onlineRace.role==='player'&&!onlinePaused&&!player.motion.air)onlineRace.session.send({type:code==='KeyE'?'special':'item'});return;}
  if(code==='KeyE'&&G.mode==='racing'&&itemsEnabled){
    const reason=itemSystem.skills.use(player);
    if(reason)showToast(reason,550);
    return;
  }
  if(code==='KeyF'&&G.mode==='racing'&&itemsEnabled){
    if(!itemSystem.use(player))showToast(player.motion.air?'LAND FIRST':player.item.stun?'RECOVERING':'RECHARGING',550);
    return;
  }
  if(code==='Space' && engine==='arcade' && G.mode==='racing' && !G.assist && player.speed>=DRIFT_MIN_SPEED){
    player.kick=.15;
  }
  if((code==='Space'||code==='KeyF')&&engine==='simcade'&&G.mode==='racing'&&player.car.kind==='mclaren'){
    simulation.toggleAero();
    return;
  }
  if((code==='KeyT'||code==='KeyY')&&engine==='simcade'&&['racing','countdown','finished'].includes(G.mode)){
    if(code==='KeyT')playerTelemetry.toggle(simulation.playerDriver.getTelemetry(),G.camMode,performance.now());
    else if(playerTelemetry.visible)playerTelemetry.toggleDetail(simulation.playerDriver.getTelemetry(),G.camMode,performance.now());
    return;
  }
  if(code==='Backspace'&&G.mode==='racing'){
    simulation.requestRescue();
    return;
  }
  if(G.mode==='menu'&&nativeMenus?.key(code)){
    if(code==='Enter'||code.startsWith('Arrow')||['KeyA','KeyD','KeyQ','KeyE'].includes(code))AudioSys.menuSound('confirm');
    return;
  }
  if(G.mode==='menu' && (code==='KeyQ'||code==='KeyE')){cycleCourse(code==='KeyQ'?-1:1);return;}
  if((G.mode==='paused'||G.mode==='finished') && code==='KeyG'){backToGarage();return;}
  if (G.mode === 'menu' && (code === 'ArrowLeft' || code === 'KeyA')) { cycleCar(-1); return; }
  if (G.mode === 'menu' && (code === 'ArrowRight' || code === 'KeyD')) { cycleCar(1); return; }
  if (code === 'Enter') {
    if (G.mode === 'menu') startRace();
    else if (G.mode === 'finished') restartRace();
  } else if (code === 'KeyV' && G.mode==='racing') {
    G.mirror=!G.mirror;
    if(!G.mirror) player.car.sideMirrors?.(null);
  } else if (code === 'KeyC') {
    setCamera(G.camMode==='cockpit'?'chase':G.camMode==='chase'?'close':'cockpit');
  } else if (code === 'KeyP' || code === 'Escape') {
    togglePause();
  } else if (code === 'KeyM') {
    const on = AudioSys.toggle();
    showToast(on ? 'SOUND ON' : 'SOUND OFF', 900);
  } else if (code === 'KeyR') {
    if (G.mode === 'racing' || G.mode === 'finished' || G.mode === 'paused') restartRace();
  } else if (code === 'KeyB') {
    if(onlineRace&&(!onlineRace.config.assist||onlineRace.role!=='player'))return;
    G.assist = !G.assist;
    if(onlineRace&&G.assist)onlineRace.session.send({type:'assist'});
    ui.assist.classList.toggle('hidden', !G.assist);
    showToast(G.assist ? 'DRIVE ASSIST ON' : 'DRIVE ASSIST OFF', 1100);
  }
}

window.addEventListener('keydown', (e) => {
  if(e.target.matches?.('input[type=radio]')){
    if(e.code==='Space'||e.code.startsWith('Arrow'))return;
  }else if(e.target.closest?.('select,input')){
    if(modern&&G.mode==='menu'&&e.code==='Escape')e.target.blur();
    if((G.mode==='paused'||onlinePaused)&&e.code==='KeyP'){e.target.blur();if(!e.repeat)togglePause();}
    return;
  }
  if(e.target.closest?.('button,a,summary') && (e.code==='Space'||e.code==='Enter'))return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if(e.code==='Backspace'&&G.mode==='racing')e.preventDefault();
  if(e.code==='Enter' && G.mode==='menu')e.preventDefault();
  if (!e.repeat) onPress(e.code);
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

/* ================= UI ================= */
const ui = bindRaceUI();
const telemetryHistory=createTelemetryHistory();
const playerTelemetry=createPlayerTelemetry(telemetryHistory);
const loading=loadingScreen(ui.menu);
const showToast = createToast(ui);
const minimap = createMinimap(ui);

/* ================= Race flow ================= */
function placeCarOnTrack(carObj, s, lat) {
  const i = track.sToIdx(s);
  const position = track.pos[i].clone().addScaledVector(track.right[i], lat);
  const yaw=onlineRace?track.trackPose(s,lat,position).yaw:track.yaw[i];
  if(carObj===player){
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw,0));
    simulation.resetPlayer({position,quaternion});
  }else{
    carObj.pos.copy(position);
    carObj.yaw = yaw;
    carObj.speed = 0;
    carObj.steer = 0;
    carObj.slide = 0;
    carObj.car.resetPose?.();
    carObj.motion=dynamics();carObj.lateralSpeed=0;carObj.scraping=false;
  }
  carObj.mist = 0;
  carObj.car.setBrakeLights(false);
  for(const pad of carObj.car.pads)pad.visible=true;
  carObj.idx = i;
  carObj.s = onlineRace?s:track.cum[i];
  carObj.sPrev = carObj.s;
  carObj.lat = lat;
  carObj.lap = 0;
  carObj.lapTimes = [];
  carObj.best = 0;
  carObj.sectorsMask = 0;
  if(carObj!==player || engine==='arcade')syncCarMesh(carObj);
}

function syncCarMesh(carObj) {
  const grp = carObj.car.group;
  grp.position.copy(carObj.pos);
  grp.rotation.set(0, carObj.yaw, 0);
  if (carObj.car.steerPivots) {
    for (const p of carObj.car.steerPivots) p.rotation.y = 0;
  }
}

let resultsTimer;
function resetRace() {
  clearTimeout(resultsTimer);
  itemSystem.reset();
  tireMarks?.clear();
  particles.clear();
  G.time = 0;
  fixedClock.reset();
  telemetryHistory.reset();
  playerTelemetry.reset();
  drivingCamera.reset();
  sdkRaceTicks=0;
  finishedRecordEligible=true;
  G.rank=GRID_SIZE;
  player.gear=player.rev=player.shift=player.shiftTime=0;
  player.lap = 0;
  player.lapStart = 0;
  player.lapTimes = [];
  player.best = 0;
  player.totalTime = 0;
  player.wrongWay = false;
  player.car.chassis.position.y=0;
  G.shake=0;

  const last=gridSlot(onlineRace?.local.slot??ais.length);
  placeCarOnTrack(player,last.s,last.lat);
  ais.forEach((ai,k)=>{
    const slot=gridSlot(ai.onlineSlot??k);
    placeCarOnTrack(ai,slot.s,slot.lat);
    ai.passTarget=null;ai.passSide=0;
    ai.latBase = ai.lat;
    ai.phase = Math.random() * 6.28;
    ai.lap = 0;
    ai.lapStart = 0;
    ai.finished = false;
    ai.totalTime = 0;
  });
  world.setStartLights(0, false);
  ui.tl.forEach(el => el.className = 'tl');
  ui.lights.classList.add('hidden');
  ui.countnum.classList.add('hidden');
  ui.results.classList.add('hidden');
  ui.wrongway.classList.add('hidden');
}

// Only allocate the selected environment and its rivals. Restarts reuse it.
function prepareWorld(){
  if(worldReady)return;
  world = createCourseWorld({ scene, renderer, track, courseKey, CFG, LOWFX, gravel, night, conditions,
    ...lighting, gridSlot, GRID_SIZE, ais });
  ({ cityRoad, tireMarks } = world);
  if(arcade){
    if(!filming&&renderer.capabilities.isWebGL2)speedBlur=createSpeedBlur(renderer,LOWFX);
  }else{
    track.navHalfWidth=CFG.trackHalfWidth;
    if(!filming)minimap.prepare(track,courseKey,world.terrainGrid,scene);
    if((courseKey==='lake'||courseKey==='alpine') && (!LOWFX||launch.blur) && !filming){
      expose=filmPass(renderer,{...COURSES[courseKey],night:conditions.time==='night'},{
        sun:lighting.sun,glare:conditions.time!=='night'&&conditions.weather==='clear',sharp:!launch.blur,lightweight:LOWFX,roadTrack:track});
    }
  }
  particles = createParticles(scene, camera, gravel, modern ? .037 : undefined);
  engine=selectedEngine();
  refreshItemOption();
  buildGrid();
  refreshRallySetup();
  if(!arcade)ui.hint.textContent=ui.hint.textContent.replace(/  Backspace rescue/g,'')
    .replace(/Space (?:drift|aero)/,engine==='simcade'&&selKind==='mclaren'?'F / Space aero':'Space drift')
    +(engine==='simcade'?'  Backspace rescue  T telemetry':'');
  let groundQuery,barriers;
  const assistSettings=simcadePreferences.assists(selKind);
  const debugEnabled=engine==='simcade'&&launch.physicsDebug;
  if(engine==='simcade'){
    const surface=roadSurface(COURSES[courseKey],conditions.weather);
    const physicalRoad=buildPhysicalRoad(track,{courseKey,halfWidth:CFG.trackHalfWidth,surfaceId:surface,curbs:true});
    const terrain=createHeightfieldRaycast(world.terrainGrid,courseKey==='alpine'?'snow_loose':'grass');
    const shoulders=buildPhysicalShoulders(track,{courseKey,halfWidth:CFG.trackHalfWidth,terrainQuery:terrain});
    groundQuery=combineGroundQueries(createPhysicalRoadRaycast(physicalRoad),...shoulders.map(mesh=>createPhysicalRoadRaycast(mesh)),terrain);
    barriers=buildPhysicalBarriers(track,{courseKey,halfWidth:CFG.trackHalfWidth});
    if(debugEnabled)physicsDebug=createPhysicsDebug({scene,roadMeshes:[physicalRoad,...shoulders],terrainGrid:world.terrainGrid,barriers});
  }
  simulation = createSimulation({ G, player, ais, track, CFG, playerV, level, controls, gravel, snow:COURSES[courseKey].snow,weather:conditions.weather,
    itemSystem, tireMarks, particles, AudioSys, mapPts:minimap.points, finishRace, showToast, engine, groundQuery, barriers, physicsDebug:debugEnabled,
    assistMode:assistSettings.mode,assistOverrides:assistSettings.overrides,
    rallySetup:engine==='simcade'&&isRallyCar(selKind)?simcadePreferences.rallySetup(selKind,COURSES[courseKey]):undefined,
    networked:!!onlineRace,canRecordBest:()=>!onlineRace&&(engine!=='simcade'||fixedClock.eligible) });
}

function buildGrid(){
  const fieldOrder=filming?chapterCast(courseKey):arcade?BASE_VEHICLE_ORDER:VEHICLE_ORDER;
  const rivals=onlineRace
    ? onlineRace.roster.filter(a=>a.id!==onlineRace.local.id).map(a=>a.car)
    : solo?[]:fieldOrder.filter(kind=>kind!==selKind);
  for(let i=onlineRace?0:rivals.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [rivals[i],rivals[j]]=[rivals[j],rivals[i]];
  }
  // Select a unique subset for the configured normal race grid; the original
  // cinematic cast and explicit legacy eleven-car override stay supported.
  while(rivals.length > GRID_SIZE - 1){
    const drop = selKind==='mclaren' ? rivals.findLastIndex(kind=>kind!=='f1') : rivals.length - 1;
    rivals.splice(drop,1);
  }
  rivals.forEach((kind,i)=>{
    const v=VEHICLES[kind],colorHex=paintFor(kind);
    ais.push({
      name:onlineRace?.roster.filter(a=>a.id!==onlineRace.local.id)[i]?.nick??DRIVERS[i],onlineID:onlineRace?.roster.filter(a=>a.id!==onlineRace.local.id)[i]?.id,onlineSlot:onlineRace?.roster.filter(a=>a.id!==onlineRace.local.id)[i]?.slot,colorHex,skill:level.pace*(v.balance?1:1-.012*i),car:makeCar(colorHex,kind,{raceNumber:i+1}),
      top:v.top,accel:v.accel,brake:v.brake,gripFrac:Math.min(1,Math.sqrt(v.grip/CFG.alatMax)),
      pos:new THREE.Vector3(),yaw:0,speed:0,idx:0,s:0,sPrev:0,lat:0,latBase:0,phase:0,
      lap:0,lapStart:0,best:0,finished:false,totalTime:0,
    });
  });
  if(cityRoad){
    // Include the moving cars in the night scene reflected in the asphalt.
    for(const ai of [...ais,player])ai.car.group.traverse(o=>{
      if(o.isMesh && !o.material.transparent)o.layers.enable(2);
    });
  }
  itemSystem=raceItems(scene,track,player,ais,track.trackPose,(label,freq)=>{
    showToast(label,740);
    if(!cartoon)AudioSys.beep(freq,.13,.09);
  },(p,egg)=>{
    if(p===player)G.shake=Math.max(G.shake,.4);
    for(let i=0;i<26;i++)particles.spawnFx(p.pos.x,p.pos.y+.35,p.pos.z,
      Math.random()*12-6,1+Math.random()*5,Math.random()*12-6,1.45,egg?.87:.22,egg?.26:.06,.4);
  },engine!=='simcade',cartoon ? cue=>AudioSys.itemSound(cue) : undefined,CFG.trackHalfWidth);
  worldReady=true;
}

async function startRace() {
  if(loading.active || ui.startbtn.disabled)return;
  const first=!worldReady;
  let phase='Starting race';
  const report=(value,label)=>{
    phase=label;
    loading.report(value,label);
  };
  try{
    if(!filming)AudioSys.start(selKind);
    if(first){
      phase='Building '+COURSES[courseKey].name;
      loading.begin(phase);
      await nextPaint();
      if(!loading.active)return;
      await liveSetup?.dispose();liveSetup=null;
      preview?.dispose();preview=null;
      showroom?.dispose();showroom=null;
      for(const car of carGarage.values()){
        if(car.ready)car.ready.then(()=>releaseCar(car),()=>releaseCar(car));
        else releaseCar(car);
      }
      carGarage.clear();
      phase='Loading '+playerV.label;
      player.car=makeCar(paintFor(selKind),selKind,{player:true});
      if(importedCars[selKind]){
        const fit=await importedCars[selKind]();
        await fit(player.car,renderer.capabilities.getMaxAnisotropy(),
          event=>loading.model(event,playerV.label,5,35));
        if(cartoon) cartoonizeVehicle(player.car);
      }
      if(!loading.active)return;
      phase='Loading course';
      await loadCourse(THREE.DefaultLoadingManager,prepareWorld,report);
      if(!loading.active)return;
      report(92,'Preparing imported rivals');
      for(const ai of ais){
        if(!importedCars[ai.car.kind])continue;
        const fit=await importedCars[ai.car.kind]();
        await fit(ai.car,renderer.capabilities.getMaxAnisotropy(),undefined,onlineRace?.role!=='spectator');
        if(cartoon) cartoonizeVehicle(ai.car);
        if(cityRoad)ai.car.group.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.layers.enable(2);});
      }
      report(94,'Preparing the grid');
      await nextPaint();
      if(!loading.active)return;
      scene.add(player.car.group);
      world.start(player.car);
      report(96,'Initializing the race');
      await nextPaint();
      if(!loading.active)return;
    }

    if(!arcade&&selKind==='polo2009'&&!LOWFX&&manualRenderScale===null)renderer.setPixelRatio(G.camMode==='cockpit'?1.5:G.camMode==='close'?1.25:1.10);
    camera.updateProjectionMatrix();
    ui.menu.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    resetRace();
    if(engine==='simcade'&&preferredTelemetry!=='off'){const t=simulation.playerDriver.getTelemetry(),now=performance.now();if(!playerTelemetry.visible)playerTelemetry.toggle(t,G.camMode,now);if(preferredTelemetry==='detail'&&!playerTelemetry.status.detailed)playerTelemetry.toggleDetail(t,G.camMode,now);}
    for(const ai of ais)ai.car.group.visible=true;
    G.mode = onlineRace?'online-wait':'countdown';
    G.countdown = 4.0;
    ui.lights.classList.remove('hidden');
    G.lastCountInt = 5;
    if(first){
      simulation.syncPlayerMesh(0);
      updateDrivingCamera(0);
      if(!filming)drawInstruments();
      report(97,'Preparing track reflections');
      await nextPaint();
      if(!loading.active)return;
      world.frame(player,player,0,camera,-G.countdown);
      report(98,'Rendering the first frame');
      await nextPaint();
      if(!loading.active)return;
      if(arcade){
        // Compile the offscreen materials behind the loading screen so the
        // first acceleration never has to compile a second set of shaders.
        if(speedBlur&&launch.blur)speedBlur(scene,camera,player,ais);
      }
      drawRace(performance.now(),0);
      if(renderer.getContext().isContextLost())throw new Error('WebGL context lost');
      await loading.reveal();
      lastNow=performance.now();
    }
    if(onlineRace){itemsEnabled=onlineRace.config.items&&engine==='arcade';onlineRace.ready=true;onlineRace.session.send({type:'loaded'});onlineMenu.hide();onlineBar.classList.remove('hidden');}
  }catch(error){
    showError(new Error(phase+': '+(error?.message??error),{cause:error}));
  }
}

function restartRace() {
  if(onlineRace){backToGarage();return;}
  ui.results.classList.add('hidden');
  ui.paused.classList.add('hidden');
  startRace();
}

const uiById=id=>document.getElementById(id);
function syncGraphics(){
  for(const id of ['nativeScale','pauseScale'])uiById(id).value=String(renderer.getPixelRatio());
  for(const id of ['nativeShadows','pauseShadows'])uiById(id).value=renderer.shadowMap.enabled?'on':'off';
  uiById('nativeMirrors').value=G.mirror?'on':'off';
  uiById('nativeSound').value=String(AudioSys.enabled?Math.round(AudioSys.volume*10):0);
  if(cartoon)for(const id of ['nativeMusic','pauseMusic'])uiById(id).value=String(Math.round(music.volume*10));
  uiById('nativeAssist').value=G.assist?'on':'off';
  uiById('nativeCam').value=G.camMode;
  uiById('nativeCam').options[2].disabled=!modern&&!soloCars.includes(selKind)&&selKind!=='polo2009';
  const settings=simcadePreferences.camera(selKind);
  for(const [id,name] of [['nativeSmoothing','smoothing'],['nativeShake','shake']]){
    const input=uiById(id);input.value=Math.round(settings[name]*100);input.nextElementSibling.value=input.value;input.disabled=!drivingModesAvailable();
  }
  uiById('nativeTelemetry').value=preferredTelemetry;uiById('nativeTelemetry').disabled=!drivingModesAvailable();
  uiById('nativeUnits').value=G.speedUnit;
  uiById('nativeDemo').value=launch.demo?'on':'off';
  uiById('pauseMirror').querySelector('span').textContent=G.mirror?'On':'Off';
  uiById('pauseGraphics').querySelector('span').textContent=renderer.getPixelRatio()>=1.5?'High':'Balanced';
  if(arcade){
    for(const id of ['nativeBlur','pauseBlur']){const input=uiById(id);input.disabled=!renderer.capabilities.isWebGL2;input.value=!input.disabled&&launch.blur?'on':'off';}
  }else{
    for(const id of ['nativeBlur','pauseBlur']){const input=uiById(id);input.value=launch.blur?'on':'off';input.disabled=!['lake','alpine'].includes(courseKey)||(id==='pauseBlur'&&!expose);}
  }
}
function bindNativeGraphics(){
  const pair=(ids,apply)=>ids.forEach(id=>uiById(id).onchange=()=>{apply(uiById(id).value);syncGraphics();});
  pair(['nativeScale','pauseScale'],v=>{manualRenderScale=Number(v);renderer.setPixelRatio(manualRenderScale);renderer.setSize(WIDTH,HEIGHT,false);});
  pair(['nativeShadows','pauseShadows'],v=>{renderer.shadowMap.enabled=v==='on';renderer.shadowMap.needsUpdate=true;});
  pair(['nativeMirrors'],v=>{G.mirror=v==='on';});
  pair(['nativeSound'],v=>{const n=Number(v);if(n>0)AudioSys.setVolume(n/10);if(AudioSys.enabled!==(n>0))AudioSys.toggle();syncMusic();});
  if(cartoon)pair(['nativeMusic','pauseMusic'],v=>music.setVolume(Number(v)/10));
  pair(['nativeAssist'],v=>{G.assist=v==='on';});
  pair(['nativeCam'],v=>{if(player.car)setCamera(v);});
  pair(['nativeTelemetry'],v=>{preferredTelemetry=v;});
  pair(['nativeUnits'],v=>{G.speedUnit=v;playerTelemetry.setUnits(v);});
  if(arcade){
    pair(['nativeBlur','pauseBlur'],v=>{launch.blur=v==='on';});
  }else{
    pair(['nativeBlur','pauseBlur'],v=>{launch.blur=v==='on';expose?.setSharp?.(!launch.blur);});
  }
  pair(['nativeDemo'],v=>{launch.demo=v==='on';movie?.setAuto?.(launch.demo);try{localStorage.setItem('octane.openingFilm',v);}catch{}});
  for(const [id,name] of [['nativeSmoothing','smoothing'],['nativeShake','shake']]){
    uiById(id).oninput=()=>{const input=uiById(id);simcadePreferences.setCamera(selKind,{...simcadePreferences.camera(selKind),[name]:Number(input.value)/100});input.nextElementSibling.value=input.value;refreshSdkAssistControls();};
  }
  uiById('pauseResume').onclick=togglePause;
  uiById('pauseRestart').onclick=restartRace;
  uiById('pauseMirror').onclick=()=>{G.mirror=!G.mirror;if(!G.mirror)player.car.sideMirrors?.(null);syncGraphics();};
  uiById('pauseGraphics').onclick=()=>{syncGraphics();uiById('pauseGraphicsPanel').classList.remove('hidden');ui.paused.classList.add('graphics');};
  uiById('pauseGraphicsBack').onclick=()=>{uiById('pauseGraphicsPanel').classList.add('hidden');ui.paused.classList.remove('graphics');};
  syncGraphics();
}

function togglePause() {
  if(onlineRace){if(G.mode!=='racing'||onlineRace.role!=='player')return;onlinePaused=!onlinePaused;if(!onlinePaused)onlineHandoff=true;onlineRace.session.send({type:onlinePaused?'takeover':'drive'});ui.paused.classList.toggle('hidden',!onlinePaused);uiById('pauseCourse').textContent=COURSES[courseKey].name.toUpperCase();uiById('pauseRestart').disabled=true;uiById('pauseGraphicsPanel').classList.add('hidden');ui.paused.classList.remove('graphics');syncGraphics();if(onlinePaused)uiById('pauseResume').focus();return;}
  fixedClock.discardRemainder();
  simulation?.clearInterpolation();
  if (G.mode === 'paused') {
    G.mode = G.prevMode || 'racing';
    ui.paused.classList.add('hidden');
    uiById('pauseGraphicsPanel').classList.add('hidden');ui.paused.classList.remove('graphics');
  } else if (G.mode === 'racing' || G.mode === 'countdown') {
    G.prevMode = G.mode;
    G.mode = 'paused';
    AudioSys.update(0,0,false,playerV,0,engine==='simcade'?simulation?.playerDriver.getTelemetry():null);
    if(drivingModesAvailable()){
      const panel=document.getElementById('sdkAssistSettings');
      document.getElementById('pausedAssistSlot').append(panel);
      panel.open=true;
      refreshSdkAssistControls();
    }
    uiById('pauseCourse').textContent=COURSES[courseKey].name.toUpperCase();
    syncGraphics();
    ui.paused.classList.remove('hidden');
  }
}

function finishRace() {
  if(onlineRace)return;
  finishedRecordEligible=engine!=='simcade'||fixedClock.eligible;
  if(!finishedRecordEligible)clearBestLaps();
  G.mode = 'finished';
  const total = G.time;
  player.totalTime = total;
  // build results table
  const rows = [{
    name:'YOU · '+playerV.label,color:hexString(player.car.color),me:true,
    best: player.best, total: total, lap: player.lap, s:player.s,
  }];
  for (const ai of ais) {
    rows.push({
      name:ai.name+' · '+ai.car.v.label, color: '#' + ai.colorHex.toString(16).padStart(6, '0'),
      best: ai.best, total: ai.lap >= CFG.laps ? ai.totalTime : null, lap: ai.lap, s:ai.s,
    });
  }
  rows.sort((a, b) => {
    if (a.total != null && b.total != null) return a.total - b.total;
    if (a.total != null) return -1;
    if (b.total != null) return 1;
    return b.lap - a.lap || b.s-a.s;
  });
  // The lap count changes before the wrapped track distance is stored.
  // Use the same finishing order as the visible table.
  G.rank=rows.findIndex(row=>row.me)+1;
  ui.resultsummary.textContent =
    (solo?'Solo run':'You finished P' + G.rank + ' of '+GRID_SIZE)+'  -  total ' + fmtTime(total) +
    (player.best ? '  -  best lap ' + fmtTime(player.best) : !finishedRecordEligible?'  -  best lap unavailable (stall)':'');
  let html = '<tr><th>POS</th><th>DRIVER</th><th>BEST LAP</th><th>TIME / LEFT</th></tr>';
  rows.forEach((r, i) => {
    const distanceLeft=(CFG.laps-r.lap)*track.length-r.s;
    const tot=r.total!=null?fmtTime(r.total):Math.ceil(distanceLeft)+' m left';
    html += '<tr class="' + (r.me ? 'me' : '') + '"><td>P' + (i + 1) + '</td><td>' +
      '<span style="color:' + r.color + '">&#9679;</span> ' + r.name + '</td><td>' +
      fmtTime(r.best) + '</td><td>' + tot + '</td></tr>';
  });
  ui.resultstable.innerHTML = html;
  resultsTimer = setTimeout(() => ui.results.classList.remove('hidden'), 1200);
  showToast('CHEQUERED FLAG!', 1160);
  if(cartoon)AudioSys.gameCue('finish');
}

function clearBestLaps(){
  player.best=0;
  for(const ai of ais)ai.best=0;
}

/* ================= Countdown ================= */
function updateCountdown(sdt) {
  G.countdown -= sdt;
  const on = clamp(Math.floor((4.0 - G.countdown) / 0.7), 0, 5);
  world.setStartLights(on, false);
  ui.tl.forEach((el, i) => { el.className = 'tl' + (i < on ? ' on' : ''); });
  const n = Math.ceil(G.countdown);
  if (n !== G.lastCountInt) {
    G.lastCountInt = n;
    if(cartoon){
      if (n >= 1 && n <= 3) AudioSys.gameCue('count'+n);
    }else{
      if (n >= 1 && n <= 3) AudioSys.beep(660, 0.12);
    }
  }
  ui.countnum.classList.remove('hidden');
  ui.countnum.textContent = G.countdown > 3 ? 'READY' : String(Math.max(1, n));
  if (G.countdown <= 0) {
    G.mode = 'racing';
    world.setStartLights(0, true);
    ui.tl.forEach(el => el.className = 'tl go');
    if(cartoon){
      AudioSys.gameCue('go');
    }else{
      AudioSys.beep(1320, 0.4);
    }
    ui.countnum.textContent = 'GO!';
    setTimeout(() => {
      ui.lights.classList.add('hidden');
      ui.countnum.classList.add('hidden');
    }, 1500);
  }
}

function setCamera(mode) {
  drivingCamera.setCamera(mode);
  // The local road car retains the full effects pipeline. Its exterior
  // camera uses a native 1600×900 buffer instead of 1920×1080 supersampling.

}
  if(!arcade&&worldReady&&selKind==='polo2009'&&!LOWFX&&manualRenderScale===null)renderer.setPixelRatio(G.camMode==='cockpit'?1.5:G.camMode==='close'?1.25:1.10);
function updateDrivingCamera(dt,telemetry=engine==='simcade'?simulation?.playerDriver.getTelemetry():null){
  drivingCamera.updateCamera(dt,playerV,gravel,telemetry,telemetry?simcadePreferences.camera(selKind):null);
  if(poloExteriorLook!==null&&selKind==='polo2009'&&G.camMode!=='cockpit'){const {angle,distance,height,aimY,fov}=poloExteriorLook;const pos=new THREE.Vector3(Math.sin(angle)*distance,height,Math.cos(angle)*distance);player.car.group.localToWorld(pos);camera.position.copy(pos);const aim=new THREE.Vector3(0,aimY,0);player.car.group.localToWorld(aim);camera.lookAt(aim);camera.fov=fov;camera.updateProjectionMatrix();}
  if(poloCabinLook&&selKind==='polo2009'&&G.camMode==='cockpit'){camera.position.add(new THREE.Vector3(...poloCabinLook.offset).add(new THREE.Vector3(-.025,.070,.095)).applyQuaternion(player.car.group.quaternion));camera.quaternion.multiply(poloLookRotation.setFromEuler(poloLookEuler.set(poloCabinLook.pitch,poloCabinLook.yaw,0,'YXZ')));if(poloCabinLook.fov){camera.fov=poloCabinLook.fov;camera.updateProjectionMatrix();}if(poloCabinLook.showDriver){const helmet=player.car.group.getObjectByName('Polo racing driver external helmet');if(helmet)helmet.visible=true;}}
}

/* ================= Main loop ================= */
let lastNow = performance.now();

function stepRace(h) {
  if (G.mode === 'racing' || G.mode === 'finished') {
    const racing=G.mode==='racing';
    if(engine==='simcade'){
      if(G.mode==='racing')G.time=++sdkRaceTicks*FIXED_STEP;
    }else G.time += h;
    if(!onlineRace){simulation.updatePlayer(h);simulation.updateAIs(h);simulation.resolveCollisions(h);}
    else if(onlineRace.role==='player'&&!onlinePaused&&!onlineHandoff){simulation.updatePlayer(h);simulation.resolveCollisions(h);}
    itemSystem.update(G.time,h,!onlineRace&&itemsEnabled && G.mode==='racing',arcade&&!!onlineRace&&itemsEnabled&&G.mode==='racing');
    if(tireMarks && engine==='arcade'){
      player.driftDistance=Math.abs(player.drift)>.085?player.driftDistance+player.speed*h:0;
      tireMarks.update(player,h,ais);
    }else if(tireMarks&&engine==='simcade'){
      player.driftDistance=Math.abs(player.drift)>.085?player.driftDistance+Math.abs(player.speed)*h:0;
      const telemetry=simulation.playerDriver.getTelemetry();
      if(racing)telemetryHistory.record(sdkRaceTicks,telemetry);
      tireMarks.updateSdk(simulation.rescueStatus.waiting?null:telemetry,player,h,ais);
    }
  } else if (G.mode === 'countdown') {
    updateCountdown(h);
    simulation.syncPlayerMesh(h);
  }
}

function drawInstruments(telemetry=engine==='simcade'?simulation?.playerDriver.getTelemetry():null){
  updateHud({ ui, G, player, playerV, CFG, track, gravel, itemsEnabled, itemSystem,telemetry });
  minimap.drawMinimap(track, player, ais);
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - lastNow) / 1000;
  const dt = Math.min(elapsed, director ? .12 : .05);
  lastNow = now;
  syncMusic();
  if(loading.active || G.mode==='boot')return;
  if(onlineRace?.ready)onlineFrame(now,dt);
  G.frames++;
  if (!G.fpsT) G.fpsT = now;
  if (now - G.fpsT > 1000) {
    G.fpsEst = Math.round(G.frames * 1000 / (now - G.fpsT));
    G.frames = 0; G.fpsT = now;
  }
  const { input, gamepadButtons } = controls.sample();
  if(cartoon&&!filming&&gamepadButtons.length&&navigator.userActivation?.hasBeenActive&&!music?.status().unlocked)music.activate();
  if(movie?.active&&gamepadButtons.length){
    movie.skip?.();
    return;
  }
  if(movie?.update(now))return;
  for(const button of gamepadButtons){
    if(G.mode==='menu'){
      const panel=document.getElementById('onlinePanel');
      if(panel&&!panel.classList.contains('hidden')){if(button==='B')uiById('netClose').click();else {const code=menuShortcut(button);if(code)navigateControls(panel,code);}break;}
      if(button==='X'&&nativeMenus?.page==='setup'){uiById('nativeOnlineSetup').click();break;}
      if(nativeMenus?.gamepad(button)&&cartoon)AudioSys.menuSound('confirm');if(loading.active||G.mode!=='menu')break;continue;
    }
    if(G.mode==='paused'||onlinePaused){
      if(button==='B'||button==='MENU'){
        if(ui.paused.classList.contains('graphics'))uiById('pauseGraphicsBack').click();else togglePause();
        break;
      }
      const code=menuShortcut(button);
      if(code)navigateControls(ui.paused,code);
      if((G.mode!=='paused'&&!onlinePaused)||loading.active)break;
      continue;
    }
    if(G.mode==='finished'){
      if(button==='B')backToGarage();
      else if(button==='A'||button==='MENU')restartRace();
      break;
    }
    const capabilities={items:itemsEnabled,physical:engine==='simcade',mclaren:player.car.kind==='mclaren'};
    const unavailable=unavailableDrivingAction(button,capabilities);
    if(unavailable&&G.mode==='racing')showToast(unavailable,900);
    else if(capabilities.physical&&(button==='UP'||button==='DOWN')){
      const detailed=button==='DOWN',status=playerTelemetry.status;
      const args=[simulation.playerDriver.getTelemetry(),G.camMode,performance.now()];
      if(status.visible&&status.detailed===detailed)playerTelemetry.toggle(...args);
      else {
        if(!status.visible)playerTelemetry.toggle(...args);
        if(playerTelemetry.status.detailed!==detailed)playerTelemetry.toggleDetail(...args);
      }
    }else {
      const code=drivingShortcut(button,capabilities);
      if(code)onPress(code);
    }
    if(G.mode==='paused'||onlinePaused||loading.active)break;
  }
  const reelFrame=director&&window.frameElement;
  if(reelFrame?.dataset.ready&&(!reelFrame.dataset.play||(director.info.done&&!director.info.holding)||document.hidden))return;
  const sdt=dt*(director?director.advance(reelFrame.dataset.play?Math.min(elapsed,.35):0):G.timeScale);


  // Limit travel per contact check, even on slow frames and fast replays.
  if(engine==='simcade'){
    const active=!document.hidden && ['countdown','racing','finished'].includes(G.mode);
    const frame=fixedClock.advance(elapsed,stepRace,{active,timeScale:G.timeScale});
    if(G.mode==='racing'&&!frame.eligible)clearBestLaps();
    if(!onlineRace||onlineRace.role==='player'&&!onlinePaused&&!onlineHandoff)simulation.drawInterpolated(active?frame.alpha:1,dt);
    physicsDebug?.update(simulation.debugSnapshot(),now,{fps:G.fpsEst,clock:fixedClock});
  }else{
    const steps = sdt>0?clamp(Math.ceil(sdt * 60), 1, 12):0;
    for (let i = 0; i < steps; i++) stepRace(sdt / steps);
  }
  G.rankTimer -= dt;
  if (!onlineRace&&G.rankTimer <= 0 && G.mode === 'racing') {
    simulation.updateRanking();
    G.rankTimer = 0.2;
  }

  if(onlineRace?.ready&&onlineRace.session.room?.phase==='racing'&&G.mode==='racing')G.time=Math.max(0,(onlineRace.session.serverNow-onlineRace.session.room.startAt)/1000);
  if (G.mode !== 'paused') {
    const telemetry=engine==='simcade'?simulation?.playerDriver.getTelemetry():null;
    G.shake *= Math.exp(-3.5 * dt);
    if(director)director.camera();
    else if(G.mode!=='menu'){if(onlineRace?.role==='spectator')spectatorView(sdt);else updateDrivingCamera(sdt,telemetry);}
    tireMarks?.render(camera);

    let thr = 0;
    if (G.mode === 'countdown') thr = input.throttle;
    else if (G.mode === 'racing') thr = G.assist ? 0.8 : input.throttle;
    AudioSys.update(player.speed, thr,
      G.mode === 'racing' || G.mode === 'countdown' || G.mode === 'finished', playerV, player.drift,
      telemetry);

    if (!director && G.mode !== 'menu') {drawInstruments(telemetry);playerTelemetry.update(telemetry,G.camMode,now);}

    const subject=director?.subject||player;
    world?.frame(subject,player,G.time,camera,G.mode==='countdown'?-G.countdown:G.time);
    particles?.updateParticles(sdt);
    // Modern uses wheel spray only. Exhaust sprites crossed the chase lens.
    if(worldReady&&!modern){
      particles.updateSmoke(sdt);
      if(engine==='arcade')particles.emitSmokeFor(player.car,clamp(Math.abs(player.speed)/playerV.top,0,1),sdt);
      for(const ai of ais)particles.emitSmokeFor(ai.car,clamp(ai.speed/ai.top,0,1),sdt);
    }
  }

  if(G.mode==='menu'){
    renderGarage(dt);
    return;
  }
  drawRace(now,dt);
  if(reelFrame&&!reelFrame.dataset.ready)reelFrame.dataset.ready='1';
}

function drawRace(now,dt){
  if(!LOWFX)player.car.updateLocalPaintEnvironment?.(renderer,scene,G.camMode,now);
  if(cityRoad){
    cityRoad.reflect(renderer,camera,now,G.camMode==='cockpit'?player.car.group:null);
    cityRoad.mainView(true);
  }
  if(expose)expose(scene,camera,director?.subject||player,director?.info.index??G.camMode,dt);
  else if(speedBlur&&launch.blur&&G.mode==='racing'&&!onlinePaused&&onlineRace?.role!=='spectator'&&player.speed>12)
    speedBlur(scene,camera,player,ais);
  else renderer.render(scene,camera);
  const showMirror=G.mirror && G.camMode==='cockpit' && G.mode==='racing' && ui.lights.classList.contains('hidden');
  ui.hud.classList.toggle('mirrored',showMirror&&player.car.kind!=='polo2009');
  if(showMirror){
    mirror ??= makeMirror(LOWFX);
    cityRoad?.mainView(false);
    mirror(renderer,scene,player,ais,track.tan[player.idx].y,now,player.car.kind==='mazda6'?288:360,12);
  }
}

function showError(e) {
  const msg = 'Failed to start: ' + ((e && e.message) || e);
  ui.err.textContent = msg;
  const retry=document.createElement('button');
  retry.textContent='Retry';
  retry.onclick=()=>location.reload();
  ui.err.appendChild(retry);
  if(!LOWFX){
    const reduced=document.createElement('button');
    reduced.textContent='Retry with reduced graphics';
    reduced.onclick=()=>{
      const url=new URL(location.href);
      url.searchParams.set('lowfx','1');
      location.assign(url.href);
    };
    ui.err.appendChild(reduced);
  }
  ui.menu.inert=true;
  ui.startbtn.disabled=true;
  G.mode='boot';
  ui.err.classList.remove('hidden');
  ui.loading.classList.add('hidden');
  window.__errors.push(msg);
}

function bindOnline(){
  const current=()=>({car:selKind,track:courseKey,mode:arcade?'fun':simcadePreferences.assists(selKind).mode,time:arcade?'day':conditions.time,weather:arcade?'clear':conditions.weather,difficulty:uiById('difficulty').value,laps:CFG.laps,grid:GRID_SIZE,items:itemsRequested});
  onlineMenu=multiplayerMenu({selectable:VEHICLE_ORDER,vehicles:modern?VEHICLES:Object.fromEntries(VEHICLE_ORDER.map(k=>[k,VEHICLES[k]])),courses:COURSES,current,onRoom:prepareOnline,onContact:applyOnlineContact,onHandoff:applyHandoff,onResults:onlineResults,onItem:e=>{if(onlineRace&&itemSystem)itemSystem.applyNetworkEvent(e,id=>id===onlineRace.local.id?player:ais.find(a=>a.onlineID===id));}});
  for(const id of ['nativeOnline','nativeOnlineSetup'])$(id).onclick=()=>onlineMenu.open();
  onlineBar=document.createElement('div');onlineBar.className='onlineRaceBar hidden';
  onlineBar.innerHTML='<span id="onlineRaceStatus"></span> <span id="onlineRaceNetwork" title="Visual transport / RTT / packet loss"></span> <span id="spectatorStats" hidden></span> <b class="watchLabel">DRIVER</b> <select id="onlineTarget" aria-label="Spectate driver" hidden></select> <b class="watchLabel">CAMERA</b> <select id="onlineView" aria-label="Spectator camera" hidden><option>chase</option><option>cockpit</option><option>close</option><option>trackside</option><option>free</option></select> <select id="onlineQuick" aria-label="Quick message"><option value="">QUICK MESSAGE</option><option value="ready">Ready!</option><option value="nice">Nice driving!</option><option value="thanks">Thanks</option><option value="sorry">Sorry</option><option value="gg">GG</option></select> <button id="onlineQuitRace">LEAVE</button>';
  document.body.append(onlineBar);
  if(arcade){
    const spectatorBanner=document.createElement('div');spectatorBanner.className='cartoonSpectatorBanner';spectatorBanner.textContent='SPECTATING';document.body.append(spectatorBanner);
  }
  $('onlineQuitRace').onclick=backToGarage;
  $('onlineQuick').onchange=e=>{if(e.target.value){onlineRace?.session.send({type:'quick',message:e.target.value});e.target.value='';e.target.blur();}};
  $('onlineTarget').onchange=()=>{onlineSubject=null;onlineCamera=null;};
  $('onlineView').onchange=()=>{onlineCamera=null;if(onlineRace){onlineRace.free=null;onlineRace.shot=null;}if($('onlineView').value==='free')showToast('FREE CAMERA: WASD MOVE · Q/E HEIGHT · ARROWS LOOK',2200);};
  if(new URLSearchParams(location.search).has('room'))onlineMenu.open();
  try{const saved=JSON.parse(sessionStorage.getItem(onlineKey)||'null');if(saved?.url&&saved.room&&saved.token){onlineMenu.open();onlineMenu.session.connect(saved.url,{type:'resume',room:saved.room,token:saved.token});}}catch{}
}
const $=id=>document.getElementById(id);
async function prepareOnline(room,session,me){
  if(onlineRace||!me)return;
  if(!compatibleRoom(room.config)||(!modern&&room.racers.some(r=>!VEHICLE_ORDER.includes(r.car))))throw Error('Room rules or cars do not match this edition.');
  const local=modern?modernRaceTarget(room.racers,session.id,me.role)
    :room.racers.find(a=>a.id===session.id)||room.racers[0];
  if(!local)throw Error('Missing or incompatible race roster');
  onlineRace={session,role:me.role,config:room.config,roster:room.racers,local,ready:false};
  selKind=local.car;GRID_SIZE=room.config.grid;
  chosenTime=room.config.time;conditions.weather=room.config.weather;
  for(const k of Object.keys(presetIds))simcadePreferences.setAssists(k,room.config.mode,{});
  selectCourse(room.config.track);
  CFG.laps=room.config.laps;level=LEVELS[room.config.difficulty];
  itemsRequested=room.config.items;await applyCarSel();
  G.assist=false;
  if(me.role==='spectator'){
    for(const id of ['onlineTarget','onlineView','spectatorStats'])$(id).hidden=false;
    for(const a of room.racers)$('onlineTarget').append(new Option(a.nick,a.id));
    G.mirror=false;G.camMode='chase';
  }
  await startRace();
  if(me.role==='spectator')ui.hud.classList.add('hidden');
}
function applyOnlineContact(e){
  if(!onlineRace||onlineRace.role!=='player'||!simulation||onlinePaused||onlineHandoff)return;
  const id=onlineRace.local.id,sign=e.a===id?-1:e.b===id?1:0;if(!sign)return;
  const impulse={x:e.x*sign*e.impulse*playerV.mass,y:0,z:e.z*sign*e.impulse*playerV.mass};
  simulation.playerDriver.applyImpulse({impulse,point:{x:Number.isFinite(e.px)?e.px:player.pos.x,y:Number.isFinite(e.py)?e.py:player.pos.y+.3,z:Number.isFinite(e.pz)?e.pz:player.pos.z}});G.shake=Math.max(G.shake,.13);
}
function applyHandoff(p){
  if(!onlineRace||!simulation||!p)return;
  const quaternion=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,p.Yaw,0));
  const position={x:p.X,y:p.Y,z:p.Z};
  const spawn={position,quaternion,linearVelocity:{x:-Math.sin(p.Yaw)*p.Speed,y:0,z:-Math.cos(p.Yaw)*p.Speed}};
  if(engine==='simcade')simulation.resetSdkPose({...spawn,surfacePoint:position});else simulation.resetPlayer(spawn);
  onlineHandoff=false;
}
function drawRemote(a,p,dt){
  a.pos.set(p.x,p.y,p.z);a.yaw=p.yaw;a.speed=p.speed;a.steer=p.steer;a.s=p.s;a.lat=p.lat;a.lap=p.lap;a.idx=track.sToIdx(p.s);
  a.finished=!!(p.flags&4);a.motion??=dynamics();if(a!==player)a.drift=0;a.car.group.position.copy(a.pos);a.car.group.rotation.set(0,a.yaw,0);
  for(const q of a.car.steerPivots)q.rotation.y=-a.steer*.35;
  for(const w of a.car.spinners)w.rotation.x-=a.speed*dt/Math.max(.08,w.userData.radius);
  a.car.turnWheel?.(-a.steer*F1_YOKE_LOCK_RAD,0,false,dt);a.car.setBrakeLights?.(false);
  a.gear=a.speed<-.5?-1:gearFor(a.car.v,a.speed);a.rev=engineRev(a.car.v,a.speed);a.car.paintInstruments?.(a.speed,a.rev,a.gear,minimap.points,a.idx);
}
function onlineFrame(now,dt){
  const {session,role,local}=onlineRace,r=session.room;if(!r)return;
  if(G.mode==='online-wait'&&['countdown','racing'].includes(r.phase)){G.mode='countdown';G.countdown=Math.max(0,(r.startAt-session.serverNow)/1000);G.lastCountInt=5;fixedClock.reset();}
  if(G.mode==='countdown'&&r.phase==='countdown')G.countdown=Math.max(.02,(r.startAt-session.serverNow)/1000);
  if(G.mode==='countdown'&&r.phase==='racing')G.countdown=0;
  const poses=session.poses(now),mine=poses.find(p=>p.id===local.id);
  if(r.phase==='racing'&&G.mode==='racing')G.time=Math.max(0,(session.serverNow-r.startAt)/1000);
  if(mine){
    G.rank=1+poses.filter(p=>p.id!==mine.id&&(p.lap>mine.lap||p.lap===mine.lap&&p.s>mine.s)).length;
    if(role==='spectator'||onlinePaused||onlineHandoff||(mine.flags&2)){
      drawRemote(player,mine,dt);
      if(role==='player'&&!onlinePaused&&!onlineHandoff&&(mine.flags&2)&&session.connected&&r.phase==='racing'){onlineHandoff=true;session.send({type:'drive'});}
    }
    if(role==='player'&&r.phase==='racing'&&!onlinePaused&&!onlineHandoff&&!(mine.flags&6)){
      session.publish({x:player.pos.x,y:player.pos.y,z:player.pos.z,yaw:player.yaw,speed:player.speed,steer:player.steer},now);
    }
  }
  for(const a of ais){const p=poses.find(p=>p.id===a.onlineID);if(p)drawRemote(a,role==='player'?session.visual(p,now):p,dt);}
  const net=session.networkStatus,links=net.peers.filter(p=>p.path!=='WSS'),netLabel=$('onlineRaceNetwork');
  const direct=links.filter(p=>p.path==='Direct').length,relay=links.length-direct;
  const meanRTT=links.length?Math.round(links.reduce((n,p)=>n+(p.rtt??0),0)/links.length):null;
  const loss=links.length?Math.max(...links.map(p=>p.loss)):0;
  netLabel.textContent=links.length===1&&net.peers.length===1?links[0].path+' '+(meanRTT??'–')+'ms / '+loss+'%':links.length?[
    direct?'Direct '+direct:'',relay?'Relay '+relay:'',net.peers.length>links.length?'WSS '+(net.peers.length-links.length):'',meanRTT+'ms / '+loss+'%'].filter(Boolean).join(' · '):'WSS '+(net.serverRTT??'–')+'ms';
  netLabel.title=net.peers.length?net.peers.map(p=>'Driver '+p.id+': '+p.path+' '+(p.rtt??'–')+'ms, loss '+p.loss+'%, jitter '+p.jitter+'ms').join('\n'):'Authoritative WSS server '+(net.serverRTT??'–')+'ms';
  netLabel.hidden=role==='spectator';
  $('onlineRaceStatus').textContent=(session.connected?'ONLINE':'RECONNECTING')+' · '+r.phase.toUpperCase()+' · '+r.members.filter(m=>m.online).length+' connected';
  if(!session.connected&&role==='player'){onlineHandoff=true;onlineRace.resumePending=true;}
  if(session.connected&&onlineRace.resumePending&&r.phase==='racing'&&role==='player'&&!onlinePaused){onlineRace.resumePending=false;session.send({type:'drive'});}
}
function spectatorView(dt){
  const id=Number($('onlineTarget').value),target=id===onlineRace.local.id?player:ais.find(a=>a.onlineID===id)||player;
  const view=$('onlineView').value;
  if(onlineSubject!==target||!onlineCamera){
    if(onlineSubject){for(const p of onlineSubject.car.interior)p.visible=false;for(const p of onlineSubject.car.driverParts)p.visible=true;onlineSubject.car.setDriverView?.('chase');}
    onlineSubject=target;onlineCamera=createDrivingCamera(camera,G,target);
  }
  const source=target===player?onlineRace.local:onlineRace.roster.find(a=>a.id===target.onlineID);$('spectatorStats').textContent=(source?.nick??'')+' · '+Math.round(Math.abs(target.speed)*3.6)+' km/h · LAP '+Math.min(target.lap+1,CFG.laps)+'/'+CFG.laps;
  if(view==='trackside'||view==='free'){
    G.camMode='chase';camera.clearViewOffset();camera.fov=view==='trackside'?36:65;
    if(view==='trackside'){
      if(!onlineRace.shot||Math.abs(target.s-onlineRace.shot.s)>45||onlineRace.shot.target!==id){const i=track.sToIdx(target.s+24);onlineRace.shot={s:target.s,target:id,pos:track.pos[i].clone().addScaledVector(track.right[i],CFG.trackHalfWidth+5).add(new THREE.Vector3(0,7,0))};}
      camera.position.copy(onlineRace.shot.pos);camera.lookAt(target.pos.x,target.pos.y+.8,target.pos.z);
    }else{
      if(!onlineRace.free){const delta=new THREE.Vector3(10,8,14);const pos=target.pos.clone().add(delta);camera.position.copy(pos);camera.lookAt(target.pos);const orient=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');onlineRace.free={pos,yaw:orient.y,pitch:orient.x};}
      const f=onlineRace.free;f.yaw+=dt*((keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0));f.pitch=clamp(f.pitch+dt*((keys.ArrowUp?1:0)-(keys.ArrowDown?1:0)),-1.35,1.35);
      const v=new THREE.Vector3(Math.sin(f.yaw),0,-Math.cos(f.yaw)),right=new THREE.Vector3(Math.cos(f.yaw),0,Math.sin(f.yaw));
      f.pos.addScaledVector(v,dt*24*((keys.KeyW?1:0)-(keys.KeyS?1:0))).addScaledVector(right,dt*24*((keys.KeyD?1:0)-(keys.KeyA?1:0)));f.pos.y+=dt*12*((keys.KeyE?1:0)-(keys.KeyQ?1:0));camera.position.copy(f.pos);camera.rotation.set(f.pitch,f.yaw,0,'YXZ');
    }
    camera.updateProjectionMatrix();return;
  }
  onlineCamera.setCamera(view);if(view==='close')G.camMode='close';onlineCamera.updateCamera(dt,VEHICLES[target.car.kind],gravel);
}
function onlineResults(r){
  if(!onlineRace)return;G.mode='finished';ui.results.classList.remove('hidden');ui.resultsummary.textContent='ONLINE · RACE RESULTS';ui.againbtn.textContent='BACK TO GARAGE';
  ui.resultstable.replaceChildren();for(const a of [...r.racers].sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.progress-a.progress)){
    const tr=ui.resultstable.insertRow();for(const v of [a.nick,a.car,a.dnf?'DNF':a.finish?fmtTime(a.finish):'Running'])tr.insertCell().textContent=v;
  }
}
/* ================= Boot ================= */
async function boot() {
  fitScreen();
  loading.begin('Opening garage');
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) { showError(e); return; }
  if (!renderer.getContext()) { showError(new Error('WebGL is not available')); return; }

  if(arcade){
    renderer.setPixelRatio(1);
  }else{
    renderer.setPixelRatio(LOWFX?1:1.5);
  }
  renderer.setSize(WIDTH,HEIGHT,false);
  renderer.shadowMap.enabled = !LOWFX;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if(arcade){
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
  }else{
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
  }
  renderer.domElement.classList.add('game');
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    if(filming||!ui.err.classList.contains('hidden'))return;
    showError(new Error((loading.active?document.getElementById('loadStep').textContent:'Race rendering')+': WebGL context lost'));
  });
  document.getElementById('app').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  if(arcade){
    scene.fog = new THREE.FogExp2(0x9edcf1,.00075);
  }else{
    scene.fog = new THREE.FogExp2(0xaa8584,.00174);
  }
  camera = new THREE.PerspectiveCamera(72, WIDTH/HEIGHT, 0.065, 9000);

  selectCourse(courseKey);
  if(arcade){
    loading.report(5,modern?'Preparing circuit lighting':'Preparing cartoon lighting');
  }else{
    loading.report(5,'Loading reflections');
  }
  lighting = await createLighting({ renderer, scene, camera, track, courseKey, solo, LOWFX });
  drivingCamera = createDrivingCamera(camera, G, player);
  if(filming){
    // A hidden reel is never a playable garage. Avoid loading each hero
    // model twice and preparing a showroom that will immediately be discarded.
    G.mode='menu';
    playerV=VEHICLES[selKind];CFG.laps=launch.laps;
    itemsRequested=launch.items;refreshItemOption();
    ui.startbtn.disabled=false;
    await loading.reveal();
  }else{
    loading.report(15,'Lighting the garage');
    showroom=await makeShowroom(renderer,scene.environment,LOWFX);
    liveSetup=makeLiveSetup(renderer,document.getElementById('nativePreviewStatus'),carStage,{
      createCourseWorld,createLighting,
      postcards:modern?[]:ui.menu.querySelectorAll('.courseShot'),
      rivals:cartoon?{load:loadMenuRival,release:releaseCar}:null
    });
    G.mode = 'menu';

    if(solo){
      document.body.classList.add('solo');
      for(const button of soloTracks)button.onclick=()=>selectCourse(button.dataset.course);
      document.querySelector('#paused .garageReturn').textContent='Garage · G';
    }
    preview=makeTrackPreview(ui.menu,LOWFX);
    const viewTrack=()=>preview.show(courseKey,track,COURSES[courseKey]);
    document.getElementById('viewTrack').onclick=()=>nativeMenus.show('track3d');
    document.getElementById('viewCar').onclick=()=>nativeMenus.show('garage');
    document.getElementById('trackModel').onclick=()=>nativeMenus.show('track3d');
    document.getElementById('carModel').onclick=()=>nativeMenus.show('garage');
    document.getElementById('backToCar').onclick=()=>nativeMenus.show('setup');
    nativeMenus=(makeMenu??makeNativeMenus)({cycleCar,cycleTrack:cycleCourse,garage:preview.car,track:viewTrack,start:startRace,syncGraphics,refresh:()=>nativeMenus?.update({car:selKind,course:courseKey,carKeys:VEHICLE_ORDER,courseKeys,vehicles:VEHICLES,courses:COURSES,track}),selectTrack:selectCourse,selectCar:k=>{if(VEHICLE_ORDER.includes(k)){selKind=k;applyCarSel();}},paintDisabled:k=>!!importedCars[k]||!!VEHICLES[k].fixedPaint,paint:color=>{const input=uiById('paintColor');input.value=color??hexString(VEHICLES[selKind].tint);input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));}});
    if(launch.view==='track')nativeMenus.show(modern?'track':'track3d');
    bindHelp(ui.menu);
    // Pointer users can press Enter to start after clicking a selector.
    // Keep native Enter and Space activation for keyboard-focused buttons.
    if(cartoon){
      ui.menu.addEventListener('pointerover',event=>{
        const b=event.target.closest('button');
        if(b&&!b.disabled&&!b.contains(event.relatedTarget))AudioSys.menuSound('hover');
      });
      ui.menu.addEventListener('focusin',event=>{if(event.target.matches?.('button:not(:disabled)'))AudioSys.menuSound('hover');});
    }
    ui.menu.addEventListener('click',event=>{
      const b=event.target.closest('button');
      if(cartoon&&b&&!b.disabled)AudioSys.menuSound('confirm');
      if(event.detail>0)b?.blur();
    });
    setupRaceOptions();
    bindNativeGraphics();
    ui.trackPrev.onclick=()=>cycleCourse(-1);
    ui.trackNext.onclick=()=>cycleCourse(1);
    document.querySelectorAll('.garageReturn').forEach(button=>button.onclick=backToGarage);
    ui.carPrev.addEventListener('click', () => cycleCar(-1));
    ui.carNext.addEventListener('click', () => cycleCar(1));
    ui.menu.classList.remove('hidden');
    await applyCarSel();
    if(ui.startbtn.disabled)return;
    ui.startbtn.addEventListener('click', startRace);
    ui.againbtn.addEventListener('click', restartRace);
    bindOnline();
    nativeMenus.prepareCards?.(renderer,scene.environment,loadMenuRival,releaseCar,()=>G.mode==='menu'&&!loading.active);

  }
  if(filming){
    await startRace();
    if(G.mode==='boot')return;
    G.mode='racing';G.assist=true;G.mirror=false;
    ui.hud.classList.add('hidden');

    if(!arcade&&!LOWFX&&launch.blur)expose=filmPass(renderer,COURSES[courseKey]);
    // Hidden offline reel only: prepare the interior and exterior shader variants
    // before announcing the chapter as ready, so the first cockpit cut can render.
    for(const view of ['cockpit','chase']){
      G.camMode=view;updateDrivingCamera(0);
      await renderer.compileAsync(scene,camera);
      drawRace(performance.now(),0);
    }
    director=makeReel(camera,track,[player,...ais],placeCarOnTrack,itemSystem,courseKey,COURSES[courseKey]);
  }else{
    const returning=launch.returning;
    if(returning){
      const url=new URL(location.href);url.searchParams.delete('resume');
      history.replaceState(null,'',url.href);
    }
    const inGarage=()=>G.mode==='menu'&&!loading.active;
    if(!returning&&launch.demo&&!launch.captureDemo)nativeMenus?.show('title');
    if(arcade){
      movie=null;
    }else{
      movie=idleMovie(inGarage,!returning&&launch.demo,LOWFX);
    }
  }
  requestAnimationFrame(frame);

  /* debug/test hooks */
  window.__game = {
    ready: true,
    edition,
    version:modern?'modern-dev':cartoon?'cartoon-dev':'2.4.0',
    get itemPickups(){return itemSystem?.pickups??[];},
    get authoredRig(){
      const car=player.car, wheel=car?.group.getObjectByName('Export_SteeringWheel');
      if(!wheel)return null;
      return {lod:car.group.userData.lod,wheels:car.spinners.length,steering:wheel.parent.rotation.z,
        exterior:car.driverParts.every(part=>part.visible),cockpit:car.interior.every(part=>part.visible),
        scale:car.group.scale.toArray()};
    },
    get renderStats(){return {...renderer.info.render,...renderer.info.memory};},
    releaseReel(){if(filming)renderer.forceContextLoss();},
    holdReel(){director?.hold();},
    get settings(){return {mode:arcade?launch.mode:simcadePreferences.assists(selKind).mode,...conditions,items:itemsEnabled,laps:CFG.laps,gridSize:GRID_SIZE,difficulty:document.getElementById('difficulty').value};},
    get weatherEffects(){
      const snow=scene.getObjectByName('snowfall'),rain=scene.getObjectByName('rainfall');
      return {snow:!!snow,rain:!!rain,snowVisible:!!snow?.visible,rainVisible:!!rain?.visible,
        fog:scene.fog.density,roadReflection:scene.getObjectByName('racing-surface')?.material.envMapIntensity};
    },
    get menuPreview(){return liveSetup?.state;},
    get course(){return courseKey;},
    forceOnlineServerOnly(){onlineRace?.session.forceServerOnly();},
    get online(){return onlineRace?{id:onlineRace.session.id,role:onlineRace.role,phase:onlineRace.session.room?.phase,ready:onlineRace.ready,network:onlineRace.session.networkStatus,remote:ais.map(a=>({id:a.onlineID,x:a.pos.x,z:a.pos.z,s:a.s,speed:a.speed})),spectator:onlineSubject?.onlineID}:null;},
    get soundEnabled(){return AudioSys.enabled;},
    get music(){return music?.status()??null;},
    get kawaiiAudio(){return {loaded:AudioSys.kawaiiBank?.size??0,...AudioSys.kawaiiStats};},
    get engineAudio(){return {kind:AudioSys.voiceKind,status:AudioSys.voiceStatus,context:AudioSys.ctx?.state,
      active:AudioSys.voice?.node.parameters.get('active').value??null,
      state:AudioSys.voiceState?{...AudioSys.voiceState}:null};},
    get playerTelemetry(){return playerTelemetry.status;},
    get navigation(){return {frame:minimap.frame,overviewPoints:minimap.points.length};},
    setNavigationEnabled(on){minimap.setEnabled(on);},
    get sdkFx(){return simulation?.sdkFx?{...simulation.sdkFx,tires:tireMarks.sdkStats}:null;},
    get sdkAudioTargets(){return AudioSys.sdkTargets?{...AudioSys.sdkTargets}:null;},
    get mirror(){return player.car.kind==='polo2009'?G.mirror&&G.camMode==='cockpit':ui.hud.classList.contains('mirrored');},
    selectCourse,
    get vehicle() { return { kind: player.car.kind, color:player.car.color, mass: playerV.mass, kw: playerV.kw }; },
    get vehicleOptions(){return VEHICLE_ORDER.slice();},
    get vehicleGroup(){return player.car.group;},
    get vehicleWheelCount(){return player.car.spinners.length;},
    inspectPoloCockpit(yaw,pitch,lean=false){if(player.car?.kind==='polo2009'&&G.camMode==='cockpit')poloCabinLook=Number.isFinite(yaw)&&Number.isFinite(pitch)?{yaw:Math.max(-2.85,Math.min(2.85,yaw)),pitch:Math.max(-.90,Math.min(.30,pitch)),showDriver:lean==='action',fov:lean==='front-center'?62:lean==='passenger'?66:lean==='console'||lean==='console-rear'?68:lean==='action'?72:null,offset:lean==='photo'?[.34,-.13,-.58]:lean==='front-center'?[.35,-.10,.0]:lean==='passenger'?[.62,-.08,-.18]:lean==='console'?[.34,-.12,-.11]:lean==='console-rear'?[.34,-.11,.28]:lean==='action'?[.78,-.03,-.12]:lean?[.15,-.03,-.22]:[0,0,0]}:null;},
    inspectPoloExterior(angle,distance=4.2,height=1.7,aimY=.78,fov=48){if(player.car?.kind==='polo2009'&&G.mode==='racing')poloExteriorLook=Number.isFinite(angle)?{angle,distance,height,aimY,fov}:null;},
    inspectPoloRay(x,y){if(player.car?.kind!=='polo2009')return [];const r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2(x,y),camera);const base=player.car.group.getObjectByName('Polo2008_Highline_1p4AT');return r.intersectObject(player.car.group,true).filter(h=>h.object.visible).slice(0,10).map(h=>({name:h.object.name,material:h.object.material?.name,point:base.worldToLocal(h.point.clone()).toArray()}));},
    inspectLocalPolo(part){if(player.car?.kind==='polo2009'&&G.mode==='menu'&&(part===null||['wheel','cabin','dash'].includes(part)))poloInspect=part;},
    get frontWheels(){return player.car.spinners.filter(w=>w.userData.front);},
    inspectPoloWheels(){
      if(player.car.kind!=='polo2009')return null;
      const car=player.car.group;car.updateMatrixWorld(true);
      const carInverse=car.matrixWorld.clone().invert(),point=new THREE.Vector3(),globalPoint=new THREE.Vector3(),transform=new THREE.Matrix4();
      return player.car.spinners.map(spinner=>{
        const sign=Math.sign(spinner.parent.position.x),localInverse=spinner.matrixWorld.clone().invert(),ranges={fineTire:[Infinity,-Infinity],farTire:[Infinity,-Infinity],alloy:[Infinity,-Infinity],visibleVehicleSide:[Infinity,-Infinity]};
        const push=(range,x)=>{range[0]=Math.min(range[0],x);range[1]=Math.max(range[1],x);};
        spinner.traverse(n=>{
          if(!n.isMesh)return;
          let alloy=false,visible=true;for(let q=n;q&&q!==spinner;q=q.parent){if(q.name==='Polo 15 inch OEM five-star alloy assembly')alloy=true;if(!q.visible)visible=false;}
          const fineTire=n.material?.name?.includes('Tire rubber'),farTire=n.name==='Polo 195mm low-detail tire';
          if(!fineTire&&!farTire&&(!alloy||n.name==='Polo original tire sidewall specification'))return;
          const range=fineTire?ranges.fineTire:farTire?ranges.farTire:ranges.alloy;
          transform.multiplyMatrices(localInverse,n.matrixWorld);const p=n.geometry.attributes.position;
          for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i);globalPoint.copy(point);point.applyMatrix4(transform);push(range,point.x*sign);if(visible){globalPoint.applyMatrix4(n.matrixWorld).applyMatrix4(carInverse);push(ranges.visibleVehicleSide,globalPoint.x*sign);}}
        });
        return {front:spinner.userData.front,sign,axleCenterX:Math.abs(spinner.parent.position.x),steer:spinner.parent.rotation.y,ranges};
      });
    },
    get cameraView(){const car=player.car?.group,steering=car?.getObjectByName('Steering_Wheel');const localPosition=car?car.worldToLocal(camera.position.clone()).toArray():null,steeringPivot=steering?car.worldToLocal(steering.getWorldPosition(new THREE.Vector3())).toArray():null;return {fov:camera.fov,position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),localPosition,steeringPivot,eyeWheelOffsetX:steeringPivot?localPosition[0]-steeringPivot[0]:null,vehicleScale:car?.scale.toArray()};},
    get renderBuffer(){return {pixelRatio:renderer.getPixelRatio(),width:renderer.domElement.width,height:renderer.domElement.height};},
    get vehicleVisibleStats(){let triangles=0,meshes=0;const lods=[];player.car.group.traverse(n=>{if(n.isLOD)lods.push([n.name,n.getCurrentLevel()]);if(!n.isMesh)return;for(let p=n;p;p=p.parent)if(!p.visible)return;const g=n.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3;meshes++;});return {triangles,meshes,lods};},
    get vehicleArt() { return player.car.group.userData.vehicleArt||'procedural'; },
    get mode() { return movie?.active?'demo':G.mode; },
    get engine() { return worldReady?engine:selectedEngine(); },
    get fixedClock() { return engine==='simcade'?{time:fixedClock.time,raceTime:sdkRaceTicks*FIXED_STEP,
      raceTicks:sdkRaceTicks,eligible:G.mode==='finished'?finishedRecordEligible:fixedClock.eligible}:null; },
    get groundRayStats() { return simulation?.groundRayStats(); },
    get bodyContact() { return simulation?.bodyContact??null; },
    get barrierContact() { return simulation?.barrierContact??null; },
    get barrierHitCount() { return simulation?.barrierHitCount??0; },
    get mixedContact() { return simulation?.mixedContact??null; },
    get mixedContactCount() { return simulation?.mixedContactCount??0; },
    get rescue() { return simulation?.rescueStatus??null; },
    get physicsDebug() { return simulation?.debugSnapshot()??null; },
    resetSdkPose(spawn){return simulation?.resetSdkPose(spawn)??false;},
    probeGround(origin,direction,distance){return simulation?.probeGround(origin,direction,distance)??null;},
    get cinema(){return director?.info;},
    get speed() { return player.speed; },
    get lap() { return player.lap; },
    get rank() { return G.rank; },
    get time() { return G.time; },
    get errors() { return window.__errors; },
    get driverState() { return simulation?.playerDriver.getState(); },
    get renderedDriverState() { return simulation?.renderedState??null; },
    get driverTelemetry() { return simulation?.playerDriver.getTelemetry(); },
    setSdkSetup(value) { const changed=setSdkSetup(value);refreshRallySetup();return changed; },
    setSdkAssists(mode, overrides) { return simulation?.playerDriver.setAssistProfile?.(mode, overrides)??null; },
    get player() {
      return {
        gear:player.gear,rev:player.rev,shift:player.shift,
        s: player.s, idx: player.idx, lat: player.lat, yaw: player.yaw,
        bike:player.car.pose?{...player.car.pose,wheel:player.car.spinners[0].rotation.x}:null,
        special:{...player.special},item:{stun:player.item?.stun,uses:player.item?.uses,wait:player.item?.wait,active:player.item?.active,hits:player.item?.hits,eggs:itemSystem?.count},motion:{...player.motion},y:player.pos.y,drift:player.drift, driftRate:player.skid.rate,rearLock:player.skid.lock,locked:player.locked, x:player.pos.x,z:player.pos.z,
        speed: player.speed, lap: player.lap, sectorsMask:player.sectorsMask, raceS:player.raceS,
        best:player.best,lapTimes:[...player.lapTimes],totalTime:player.totalTime,scraping: player.scraping,
        assist: G.assist, ts: G.timeScale, fps: G.fpsEst, mode: G.mode,
      };
    },
    get ai() {
      return ais.map(a => ({
        name: a.name, kind: a.car.kind,art:a.car.group.userData.vehicleArt,lod:a.car.group.userData.lod??'original',color:a.colorHex,skill:a.skill, s: a.s, lap: a.lap, speed: a.speed, lat: a.lat, finished: a.finished,
        special:{...a.special},uses:a.item.uses,itemHits:a.item.hits,px:a.pos.x,pz:a.pos.z,air:a.motion.air,jumps:a.motion.jumps,hits:a.motion.hits,
      }));
    },
    start() { startRace(); },
    restart() { restartRace(); },
    autopilot(on) {
      G.assist = on !== false;
      ui.assist.classList.toggle('hidden', !G.assist);
    },
    setTimeScale(x) { G.timeScale = clamp(Number(x) || 1, 0.1, 4); },
    warp(frac) {
      if(engine==='simcade')return false;
      const i = ((Math.floor(Number(frac) * track.N) % track.N) + track.N) % track.N;
      player.pos.copy(track.pos[i]);
      player.yaw = track.yaw[i];
      player.idx = i;
      player.s = track.cum[i];
      player.sPrev = track.cum[i];
      player.speed = clamp(player.speed, -5, 45);
      player.slide = 0;
      player.car.resetPose?.();
      player.motion=dynamics();
      resetDrift(player);
      tireMarks?.clear();
    },
    pick(nx, ny) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const hits = rc.intersectObjects(scene.children, true);
      const visible=o=>{
        for(let node=o;node;node=node.parent)if(!node.visible)return false;
        return o.name!=='cockpit-glazing';
      };
      return hits.filter(h=>visible(h.object)).slice(0, 5).map((h) => ({
        type: h.object.type,
        geo: h.object.geometry ? h.object.geometry.type : '',
        color: h.object.material && h.object.material.color ? h.object.material.color.getHexString() : null,
        name: h.object.name || '',
        inst: h.instanceId === undefined ? -1 : h.instanceId,
        pt: [h.point.x, h.point.y, h.point.z].map((v) => +v.toFixed(1)),
        objPos: [h.object.position.x, h.object.position.y, h.object.position.z].map((v) => +v.toFixed(1)),
      }));
    },
    camInfo() {
      const d = new THREE.Vector3();
      camera.getWorldDirection(d);
      return {
        cam: [camera.position.x, camera.position.y, camera.position.z].map((v) => +v.toFixed(2)),
        dir: [d.x, d.y, d.z].map((v) => +v.toFixed(3)),
        pitchDeg: +(Math.asin(Math.max(-1, Math.min(1, d.y))) * 180 / Math.PI).toFixed(1),
        player: [player.pos.x, player.pos.y, player.pos.z].map((v) => +v.toFixed(2)),
        mesh: [player.car.group.position.x, player.car.group.position.y, player.car.group.position.z].map((v) => +v.toFixed(2)),
        idx: player.idx, mode: G.mode, view:G.camMode,
        sdkFeedback:drivingCamera.sdkFeedback, quaternion:camera.quaternion.toArray(),
      };
    },
    cornerInfo(wantSign) {
      let best = -1, bi = 0;
      for (let i = 0; i < track.N; i++) {
        const k = track.kSmooth[i] * (wantSign >= 0 ? 1 : -1);
        if (k > best) { best = k; bi = i; }
      }
      return { frac: bi / track.N, idx: bi, k: best };
    },
    select(k) { if(loading.active||G.mode!=='menu'||!VEHICLE_ORDER.includes(k)) return false; selKind=k;applyCarSel();return true; },
    setCamera,
    get jumps(){return track.jumps.map(([index])=>index*track.ds);},
    trackLength() { return track ? track.length : 0; },
    pressKey(code) { onPress(code); },
  };
}

boot().catch(showError);
