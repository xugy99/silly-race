// Headless Chrome CDP smoke test for Octane GP
import {tour} from '../src/cinema/screenplay.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PORT = Number(process.env.OCTANE_DEBUG_PORT || 9333);
const TARGET = process.env.OCTANE_URL || 'http://127.0.0.1:8123/index.html?lowfx=1';
const expected = new URL(TARGET).searchParams;
const solo=expected.get('full')!=='1';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILE = '/tmp/f1gp-cdp-profile-' + Date.now();

const chrome = spawn(CHROME, [
  '--headless=new',
  '--mute-audio',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check',
  '--enable-unsafe-swiftshader', '--no-proxy-server',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--window-size=900,560',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
process.on('exit', () => { try { chrome.kill(); } catch {} });

async function waitForDevtools(tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch {}
    await sleep(500);
  }
  throw new Error('devtools port not reachable');
}

await waitForDevtools();
const tabResp = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(TARGET)}`, { method: 'PUT' });
const tab = await tabResp.json();

const ws = new WebSocket(tab.webSocketDebuggerUrl);
let idc = 0;
const pending = new Map();
const exceptions = [];
const consoleErrs = [];

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception && d.exception.description) || d.text || 'exception');
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    consoleErrs.push(msg.params.entry.text + ' @ ' + (msg.params.entry.url || ''));
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrs.push(msg.params.args.map((a) => a.value || (a.description || '')).join(' '));
  }
};
const send = (method, params = {}) => new Promise((res) => {
  const id = ++idc;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
await new Promise((res) => { ws.onopen = res; });
await send('Runtime.enable');
await send('Page.enable');
await send('Log.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });

async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (r.result && r.result.exceptionDetails) {
    const d = r.result.exceptionDetails;
    exceptions.push('eval[' + expression + ']: ' + ((d.exception && d.exception.description) || d.text));
  }
  return r.result && r.result.result ? r.result.result.value : undefined;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${process.env.OCTANE_SHOT_DIR||'/tmp'}/f1gp-${name}.png`, Buffer.from(r.result.data, 'base64'));
  console.log('  screenshot -> /tmp/f1gp-' + name + '.png');
}
async function waitJs(expr, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await evalJs(expr);
    if (v) return v;
    await sleep(400);
  }
  throw new Error('TIMEOUT waiting for: ' + label);
}
async function key(type, k, code, vk) {
  await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

console.log('1) waiting for game boot...');
await waitJs('window.__game && window.__game.ready === true', 25000, '__game.ready');
if(solo){
  await waitJs("window.__game?.vehicleArt==='mclaren'",55000,'solo McLaren model');
  if(!await evalJs(`__game.course==='lake' && __game.vehicle.kind==='mclaren'
    && !__game.settings.items && __game.vehicleOptions.join() === 'mclaren'
    && !__game.select('f1') && !__game.selectCourse('cape')`))throw Error('Solo selection changed');
  for(const key of ['KeyD','KeyQ','KeyE','KeyA'])await evalJs(`__game.pressKey('${key}')`);
  if(!await evalJs(`['carNext','trackNext','itemsToggle','watchDemo','viewSwitch'].every(
    id=>!document.getElementById(id).getClientRects().length)`))throw Error('Full garage controls in solo');
  console.log('Solo McLaren and Lakeside selection locked');
}else if(process.env.OCTANE_MCLAREN) {
  await waitJs("__game.vehicle.kind==='mclaren' && __game.vehicleArt === 'mclaren'",55000,'textured McLaren model and wheel rig');
  if(!await evalJs("__game.vehicleOptions.includes('mclaren') && __game.vehicleOptions.includes('f1')"))throw Error('Expected independent F1 entries');
  if(!await evalJs("__game.select('f1') && __game.vehicle.kind==='f1' && __game.vehicleArt==='procedural'"))throw Error('Original F1 was replaced');
  if(!await evalJs("__game.select('mclaren') && __game.vehicle.kind==='mclaren' && __game.vehicleArt==='mclaren'"))throw Error('McLaren could not be reselected');
  console.log('Original F1 and McLaren are separately selectable');
}
if(solo || process.env.OCTANE_MCLAREN){
  // Measure the actual fitted tread at 16 spin angles in the steering
  // pivot's frame. Check both lateral runout and ground contact in mm.
  const mm=await evalJs(`__game.frontWheels.map(w=>{
    const tire=w.getObjectByName('front_tire');
    const {index,attributes}=tire.geometry;
    const vertices=new Set(index.array);
    const point=w.position.clone(),bounds=tire.geometry.boundingBox.clone();
    const spin=w.rotation.clone(),matrix=w.matrix.clone();
    const samples=[];
    for(let i=0;i<16;i++){
      spin.x=i*Math.PI/8;
      matrix.makeRotationFromEuler(spin).multiply(tire.matrix);
      bounds.makeEmpty();
      for(const j of vertices)bounds.expandByPoint(point.fromBufferAttribute(attributes.position,j).applyMatrix4(matrix));
      samples.push([bounds.min.x,bounds.max.x,bounds.min.y,bounds.max.y]);
    }
    return 1000*Math.max(...samples[0].map((_,k)=>{
      const values=samples.map(s=>s[k]);
      return Math.max(...values)-Math.min(...values);
    }));
  })`);
  if(mm?.length!==2||!mm.every(v=>Number.isFinite(v)&&v<.1))throw Error('Front wheel wobble in mm '+mm);
  console.log('McLaren front tire runout in mm',mm);
}
if(process.env.OCTANE_FILM){
  const before=await evalJs('[__game.vehicle.kind,__game.course,__game.settings]');
  const shots=Object.entries(tour).flatMap(([key,seq])=>seq.map(s=>({...s,key})));
  for(const [i,s] of shots.entries()){
    const data=await waitJs(`(()=>{
      const g=document.querySelector('#movie.playing')?.contentWindow?.__game;
      const take=g?.cinema;
      if(take?.index!==${i}||take.clock<1.25)return false;
      const actor=g.vehicle.kind===take.car?g.player:g.ai.find(p=>p.kind===take.car);
      return [take.track,take.car,actor.special.uses||actor.uses||actor.item?.uses||0];
    })()`,26000,'shot '+i);
    if(data[0]!==s.key||data[1]!==s.car||!!data[2]!==!!s.action)throw Error('Unexpected shot '+i+' '+data);
    await shot('film-'+i);
  }
  await waitJs("document.querySelector('#curtain.finale:not([hidden])')!==null",12000,'title');
  await sleep(1500);await shot('film-title');
  await waitJs("__game.mode==='menu' && document.querySelectorAll('iframe.chapter').length===0",7000,'automatic return');
  if(JSON.stringify(before)!==JSON.stringify(await evalJs('[__game.vehicle.kind,__game.course,__game.settings]')))throw Error('Setup changed');
  console.log('All shots, items, title and automatic return passed');
}else if(await evalJs("__game.mode==='demo'")){
  await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await waitJs("__game.mode==='menu'",3000,'skip opening');
}
console.log('   mode =', await evalJs('__game.mode'));
const selection = await evalJs('[__game.course, __game.vehicle.kind]');
if (!solo && ((expected.has('track') && selection[0] !== expected.get('track')) ||
    (expected.has('car') && selection[1] !== expected.get('car')))) {
  throw new Error('Wrong garage selection ' + selection);
}
await evalJs('__game.setTimeScale(2);'); // headless software rendering is slow
await shot('1-menu');
if(process.env.OCTANE_DEMO){
  const before=await evalJs('[__game.course,__game.vehicle.kind,__game.settings]');
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:187,y:192});
  const start=Date.now();
  await waitJs("__game.mode==='demo'",23500,'idle demo');
  if(Date.now()-start<19700)throw Error('Demo started too early');
  await waitJs("document.querySelector('#movie.playing')?.contentWindow.__game.cinema.index>=1",26000,'second shot');
  await shot('demo-bank');
  await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await waitJs("__game.mode==='menu' && !document.querySelector('#movie')",3000,'exit demo');
  const after=await evalJs('[__game.course,__game.vehicle.kind,__game.settings]');
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Demo changed the setup');
  console.log('Idle demo, camera cut and garage restore passed');
}
if(process.env.OCTANE_PREVIEW){
  const tap=async letter=>{
    for(const type of ['keyDown','keyUp'])await key(type,letter.toLowerCase(),'Key'+letter,letter.charCodeAt(0));
  };
  const checkPair=async (course,car)=>{
    const actual=await evalJs(`[__game.course,__game.vehicle.kind,document.getElementById('viewTrack').ariaPressed,
      document.getElementById('carStage').offsetHeight>0,document.getElementById('trackName').textContent]`);
    if(JSON.stringify(actual)!==JSON.stringify([course,car,'true',true,COURSES[course].name]))
      throw Error('Track and car mismatch '+JSON.stringify(actual));
  };
  const ids=Object.keys(COURSES);
  for(let i=1;i<=ids.length;i++){
    await tap('E');
    await checkPair(ids[(ids.indexOf(selection[0])+i)%ids.length],selection[1]);
  }
  await tap('Q');await tap('E');
  await tap('D');await tap('A');
  await checkPair(...selection);
  await sleep(950);await shot('track-and-car');
  const crop=async (x,y,width,height)=>(await send('Page.captureScreenshot',{
    format:'png',clip:{x,y,width,height,scale:1}
  })).result.data;
  const rect=async id=>evalJs(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.floor)})()`);
  const stage=await rect('trackStage'),vehicle=await rect('carStage');
  if(vehicle[2]*vehicle[3]<stage[2]*stage[3]*2)throw Error('Car preview too small');
  const trackPixels=()=>crop(...stage);
  const before=await trackPixels();
  await sleep(390);
  if(before===await trackPixels())throw Error('Track animation stopped');
  // Disable automatic motion to check that dragging either model leaves
  // the other one alone.
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await sleep(200);
  const drag=async (x,y)=>{
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+105,y:y+24,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+105,y:y+24,button:'left',buttons:0,clickCount:1});
    await sleep(150);
  };
  const carPixels=()=>crop(...vehicle);
  const car0=await carPixels(),track0=await trackPixels();
  await drag(vehicle[0]+vehicle[2]*.42,vehicle[1]+vehicle[3]*.5);
  const car1=await carPixels();
  if(car0===car1 || track0!==await trackPixels())throw Error('Vehicle drag failed');
  await drag(stage[0]+stage[2]*.38,stage[1]+stage[3]*.5);
  if(car1!==await carPixels() || track0===await trackPixels())throw Error('Track drag failed');
  await send('Emulation.setEmulatedMedia',{features:[]});
  await evalJs('document.getElementById("viewCar").click()');
  await sleep(200);
  await evalJs('document.getElementById("trackModel").click()');
  await checkPair(...selection);
  console.log('Checked all routes, both drag controls and animated preview');
}


console.log('2) pressing ENTER to start...');
await key('keyDown', 'Enter', 'Enter', 13);
await key('keyUp', 'Enter', 'Enter', 13);
await waitJs("__game.mode === 'countdown'", 6000, 'countdown mode');
await sleep(1200);
await shot('2-countdown');
await waitJs("__game.mode === 'racing'", 15000, 'racing mode');
console.log('   racing started');

async function checkBike(){
 const tap=async (k,down)=>key(down?'keyDown':'keyUp',k,'Key'+k.toUpperCase(),k.toUpperCase().charCodeAt(0));
 await evalJs('__game.setTimeScale(4);__game.setCamera("chase")');
 await waitJs('__game.ai.every(p=>p.s>155)',22000,'clear grid');
 await tap('w',true);
 await waitJs('__game.speed>14',7000,'pedal forward');
 await evalJs('__game.setTimeScale(.35)');
 const first=await evalJs('__game.player.bike');
 await sleep(320);
 const next=await evalJs('__game.player.bike');
 if(!(next.angle<first.angle&&next.wheel<first.wheel))throw Error('Backward pedaling or wheel spin');
 await tap('w',false);
 for(const k of ['d','a']){
   await tap(k,true);
   await waitJs('__game.player.bike.lean*'+(k==='d'?-1:1)+'>.32',5000,k+' bank');
   console.log(k,await evalJs('[__game.speed,__game.player.bike]'));
   await shot('23-lean-'+k);
   await tap(k,false);
 }
 await waitJs('Math.abs(__game.player.bike.lean)<.05',6500,'return upright');
 await evalJs('__game.setCamera("cockpit")');await sleep(500);
 await shot('23-computer');
 console.log('Pedals, wheels, both turns and upright recovery passed');
}

if(process.env.OCTANE_BIKE){
  await checkBike();
  await evalJs('__game.setTimeScale(3);__game.restart()');
  await waitJs("__game.mode==='racing'",16000,'restart after lean test');
}

if(process.env.OCTANE_ITEMS){
  const enabled=await evalJs('__game.settings.items');
  const fire=async()=>{
    await key('keyDown','f','KeyF',70);await key('keyUp','f','KeyF',70);
  };
  await evalJs('__game.setTimeScale(.3);__game.setCamera("chase")');
  await fire();await fire();
  for(let i=0;i<2;i++){
    await key('keyDown','e','KeyE',69);await key('keyUp','e','KeyE',69);
  }
  const special=await evalJs('__game.player.special');
  if(special.uses!==Number(enabled)||!!special.wait!==enabled)throw Error('Unexpected special activation '+JSON.stringify(special));
  const state=await evalJs('__game.player.item');
  if(state.uses!==Number(enabled))throw Error('Unexpected item activation '+JSON.stringify(state));
  if(enabled){
    if(selection[1]==='duck'?state.eggs!==1:state.active<=0)throw Error('Missing item effect');
    await sleep(475);await shot('item-'+selection[1]);
  }
  await evalJs('__game.setTimeScale(4)');
  await waitJs('__game.time>15',30000,'item recharge');
  if(await evalJs('__game.player.item.wait>0 || __game.player.item.eggs>0'))throw Error('Old effect survived recharge');
  if(await evalJs('__game.player.special.wait>0 || __game.player.special.shield>0'))throw Error('Special did not recharge');
  if(await evalJs('__game.ai.some(p=>p.special.uses>0)')!==enabled)throw Error('Unexpected rival special use');
  if(await evalJs('__game.ai.some(p=>p.uses>0)')!==enabled)throw Error('Unexpected rival item use');
  await evalJs('__game.setCamera("cockpit");__game.restart()');
  await waitJs("__game.mode==='racing'",18000,'restart');
  if(await evalJs('__game.player.special.uses || __game.player.special.wait || __game.player.item.uses || __game.player.item.wait'))throw Error('Item state survived race reset');
  console.log('Items, cooldown and reset passed. Enabled',enabled);
  await evalJs('__game.setTimeScale(2)');
}

if(process.env.OCTANE_DRIFT){
  const gravel=COURSES[selection[0]].gravel;
  const sendKey=(type,k)=>key(type,k,k===' '?'Space':'Key'+k.toUpperCase(),k.toUpperCase().charCodeAt(0));
  await waitJs('__game.ai.every(a=>a.s>155)',22000,'wait for the truck to clear the drift test');
  // Approach on the racing line before testing a manual drift. Driving
  // straight from an offset grid slot can put the car against the wall
  // before the handbrake is even pressed, masking the drift response.
  await evalJs('__game.autopilot(true)');
  await waitJs(`__game.player.s>${gravel?107:68} && Math.abs(__game.player.lat)<1.1 && __game.speed>18`,18000,'centred drift approach');
  await evalJs('__game.setTimeScale(.3);__game.autopilot(false)');
  await sendKey('keyDown','w');
  const entry=await evalJs('__game.player');
  await sendKey('keyDown','d');
  await sendKey('keyDown',' ');
  await sleep(110);
  await sendKey('keyUp',' ');
  await sleep(900);
  const held=await evalJs('__game.player');
  const gauge=await evalJs("!document.getElementById('drift').classList.contains('hidden')");
  {
    if(!(held.drift>.24 && held.speed>entry.speed*.74 && !held.locked && gauge && !held.scraping))
      throw Error('Drift failed '+JSON.stringify(held));
    const direction=Math.atan2(entry.x-held.x,entry.z-held.z);
    if (Math.sin(direction-held.yaw)<.17) throw Error('Car did not travel sideways');
    await shot('drift-cockpit');
  }
  await sendKey('keyUp','d');
  await sendKey('keyDown','a');
  await waitJs('Math.abs(__game.player.drift)<.06',3000,'countersteer');
  await sendKey('keyUp','a');
  await sendKey('keyUp','w');
  console.log('Slip angle in degrees at entry, hold and recovery',
    [entry.drift,held.drift,await evalJs('__game.player.drift')].map(x=>Math.round(x*180/Math.PI)));
  await evalJs('__game.setTimeScale(3);__game.restart()');
  await waitJs("__game.mode==='racing' && __game.player.drift===0",15000,'restart clears drift');
}

console.log('3) assist on, timeScale 3, checking the car drives...');
await evalJs('__game.autopilot(true); __game.setTimeScale(3);');
// A slow turn, ice or a missile can briefly drop speed at a fixed sample time.
await waitJs('__game.speed>10 && __game.player.s>55',20000,'assist driving past the grid');
const sp = await evalJs('__game.speed');
console.log('   speed =', sp, 'm/s');
if (!(sp > 10)) throw new Error('player not moving (speed=' + sp + ')');
if(solo){
  // The halo must not cover the wheel display.
  await waitJs(`[-.38,-.44,-.50,-.56,-.62].some(y=>
    __game.pick(0,y)[0]?.name==='McLaren instruments')`,3000,'visible steering wheel');
}
await shot('3-race-cockpit');
const mirrorDefault = !expected.has('lowfx');
await waitJs('__game.mirror===' + mirrorDefault, 3000, 'initial mirror visibility');
for (const visible of [!mirrorDefault, mirrorDefault]) {
  await key('keyDown', 'v', 'KeyV', 86);
  await key('keyUp', 'v', 'KeyV', 86);
  await waitJs('__game.mirror===' + visible, 3000, 'toggle rear-view mirror');
}
console.log('   cockpit fps sample',await evalJs('__game.player.fps'));

console.log('4) chase camera...');
async function cycleCamera(view){
  await key('keyDown','c','KeyC',67);
  await key('keyUp','c','KeyC',67);
  await waitJs(`__game.camInfo().view==='${view}'`,2500,view+' camera');
  await sleep(350);
}
await cycleCamera('chase');
await shot('4-race-chase');
if (await evalJs('__game.mirror')) throw new Error('Mirror must hide in chase view');
if(await evalJs("__game.vehicle.kind==='mclaren'")){
  const gap=`(() => {
    const {cam,mesh}=__game.camInfo();
    return Math.hypot(cam[0]-mesh[0],cam[2]-mesh[2]);
  })()`;
  const normal=await evalJs(gap);
  await cycleCamera('close');
  const close=await evalJs(gap);
  if(!(close>4 && close<normal-1)||await evalJs('__game.mirror'))throw Error('Close camera framing or mirror');
  await shot('4b-race-close');
}
await cycleCamera('cockpit');

if (!process.env.OCTANE_NO_WARP && !process.env.OCTANE_FULL_RACE) {
  console.log('5) warp to mid-track (viaduct area)...');
  await evalJs('__game.warp(0.45)');
  await sleep(2500);
  await shot('5-viaduct');
}

console.log('6) waiting for a completed lap under assist...');
await waitJs('__game.lap >= 1', 150000, 'lap >= 1');
if((solo||process.env.OCTANE_MCLAREN) && await evalJs('__game.vehicleArt')!=='mclaren') throw new Error('McLaren art disappeared in race');
console.log('   lap done. rank =', await evalJs('__game.rank'), 'time =', await evalJs('__game.time'));
await shot('6-after-lap1');

const ai = await evalJs('__game.ai');
console.log('   AI state:', JSON.stringify(ai));
if(solo){
  if(ai.length||await evalJs('__game.rank!==1'))throw Error('Unexpected rival in solo run');
}else{
  if(ai.length!==10 || new Set([selection[1],...ai.map(a=>a.kind)]).size!==11)throw Error('Expected a unique eleven-car grid');
  if(process.env.OCTANE_MCLAREN&&!ai.some(a=>a.kind==='f1'))throw Error('Original F1 missing from McLaren race');

  const aiMoving = ai.filter((a) => a.speed > 5).length;
  if (aiMoving < 6) throw new Error('AI cars not moving: ' + JSON.stringify(ai));
}

const gameErrors = [];
if (process.env.OCTANE_FULL_RACE) {
  await evalJs('__game.setTimeScale(4)');
  await waitJs("__game.mode==='finished'", 240000, 'race finish');
  await waitJs("!document.querySelector('#results').classList.contains('hidden')", 6000, 'results');
  await waitJs(`__game.lap===__game.settings.laps && document.querySelectorAll('#resultstable tr').length===${solo?2:12}`, 2000, 'configured laps and finish rows');
  const result=await evalJs(`[document.querySelector('#resultsummary').textContent,document.querySelector('#resultstable tr.me td').textContent,__game.rank]`);
  if(result[1]!=='P'+result[2]||!result[0].startsWith(solo?'Solo run ':'You finished '+result[1]+' of 11 '))throw Error('Inconsistent result '+result);
  console.log(result[0]);
  await shot('7-results');
  for(const [width,height] of [[1366,768],[844,390],[390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
    const fits=await evalJs(`[...document.querySelectorAll('#results h1,#resultstable,#results button')].every(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth;
    })`);
    if(!fits)throw Error('Results clipped at '+width+' x '+height);
    await shot('results-'+width);
  }
  await send('Emulation.clearDeviceMetricsOverride');
  gameErrors.push(...await evalJs('__game.errors'));
  await key('keyDown', 'g', 'KeyG', 71);
  await key('keyUp', 'g', 'KeyG', 71);
  await sleep(1300);
  await waitJs("window.__game?.mode==='menu'", 30000, 'garage return');
  const returned = await evalJs('[__game.course, __game.vehicle.kind]');
  if (returned.join()!==selection.join()) throw new Error('Lost selection ' + returned);
  if(solo)await waitJs("__game.vehicleArt==='mclaren'",55000,'McLaren reload');
  console.log('Garage restored', returned);
}
gameErrors.push(...(await evalJs('__game.errors') || []));
const realConsoleErrs = consoleErrs.filter((e) => !e.includes('favicon'));
console.log('--- results ---');
console.log('page errors   :', JSON.stringify(gameErrors, null, 1));
console.log('exceptions    :', JSON.stringify(exceptions, null, 1));
console.log('console errors:', JSON.stringify(realConsoleErrs, null, 1));
const fail = gameErrors.length + exceptions.length + realConsoleErrs.length;
console.log(fail === 0 ? 'ALL CHECKS PASSED' : 'FAILURES: ' + fail);
process.exit(fail === 0 ? 0 : 1);
