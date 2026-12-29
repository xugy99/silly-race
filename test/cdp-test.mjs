// Headless Chrome CDP smoke test for Octane GP
import {readLaunchOptions,configuredGridSize} from '../src/race/launch-options.mjs';
import {tour} from '../src/cinema/screenplay.mjs';
import {COURSES} from '../src/tracks/courses.mjs';
import {courseWeather} from '../src/race/course-weather.mjs';
import {rpmFor,shiftLights} from '../src/vehicles/instruments.js';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PORT = Number(process.env.OCTANE_DEBUG_PORT || 9333);
const targetURL = new URL(process.env.OCTANE_URL || 'http://127.0.0.1:8123/index.html?full=0&engine=arcade&lowfx=1&blur=0');
if(!targetURL.searchParams.has('demo'))targetURL.searchParams.set('demo','0');
const TARGET=targetURL.href;
const expected = new URL(TARGET).searchParams;
const launch=readLaunchOptions(expected),solo=!launch.full,expectedGrid=configuredGridSize(launch);
const puma=expected.get('car')==='puma';
const soloCar=puma?'puma':'mclaren';
// Check both halves of the gear readout in the lower part of the view.
// The halo, wheel rim and gloves must leave both sight lines clear.
const mclarenDisplay=`[-.71,-.78].every(y=>__game.pick(0,y)[0]?.name==='McLaren instruments')`;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILE = '/tmp/f1gp-cdp-profile-' + Date.now() + '-' + process.pid;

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

async function evalJs(expression, awaitPromise = false) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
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
  console.error('Browser diagnostics at timeout:',JSON.stringify({exceptions,consoleErrs}));
  throw new Error('TIMEOUT waiting for: ' + label);
}
async function key(type, k, code, vk) {
  await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

async function checkPicture(){
  const width=expected.has('lowfx')?1280:1920;
  await waitJs(`(()=>{
    const canvas=document.querySelector('canvas.game');
    const rect=canvas.getBoundingClientRect();
    const fit=Math.min(innerWidth/16,innerHeight/9);
    return canvas.width===${width} && canvas.height===${width*9/16}
      && Math.abs(rect.width-16*fit)<1 && Math.abs(rect.height-9*fit)<1
      && Math.abs(rect.left+rect.right-innerWidth)<1 && Math.abs(rect.top+rect.bottom-innerHeight)<1;
  })()`,3000,'fixed resolution and centered 16:9 picture');
}
async function checkTelemetryLayout(){
  if(!process.env.OCTANE_SDK_LAYOUT)return;
  const issues=await evalJs(`(()=>{
    const screen=document.getElementById('screen').getBoundingClientRect();
    const others=['topleft','minimap','pace','speedo','assist','drift','handling','hint','physicsDebug'];
    const visible=id=>{const node=document.getElementById(id);return node?.getClientRects().length?node.getBoundingClientRect():null;};
    const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    const problems=[];
    const panel=document.getElementById('telemetryPanel'),rect=visible('telemetryPanel');
    if(document.querySelectorAll('#playerTelemetry .telemetryPanel').length!==1||
      !panel.querySelector('.wheelMap')||!panel.querySelector('.telemetryPower'))problems.push('telemetry is not unified');
    if(visible('speedo'))problems.push('duplicate speedometer visible');
    if((getComputedStyle(panel.querySelector('.telemetryAuto')).display!=='none')!==__game.player.assist)problems.push('autopilot indicator out of sync');
    if(!rect||rect.top<screen.top||rect.bottom>screen.bottom||rect.left<screen.left||rect.right>screen.right)problems.push('telemetry panel outside screen '+JSON.stringify({panel:rect?.toJSON(),screen:screen.toJSON()}));
    else{
      if(rect.right>screen.left+screen.width*.28)problems.push('telemetry panel covers driving view');
      if(document.getElementById('playerTelemetry').dataset.detail!=='true'){
        const area=rect.width*rect.height/(screen.width*screen.height);
        if(rect.right>screen.left+screen.width*.21||area>.112)problems.push('compact HUD exceeds area target '+JSON.stringify({area,width:rect.width/screen.width,height:rect.height/screen.height}));
        const pedals=[...panel.querySelectorAll('.pedalTrack')].map(el=>el.getBoundingClientRect());
        if(pedals.some(p=>p.width<rect.width*.58||p.height<screen.height*.01))problems.push('pedal progress bars too small');
      }
      for(const other of others){const bounds=visible(other);if(bounds&&overlap(rect,bounds))problems.push('telemetry panel overlaps '+other);}
    }
    const wheelMap=document.querySelector('.wheelMap').getBoundingClientRect();
    for(const row of document.querySelectorAll('.wheelReading')){
      const bounds=row.getBoundingClientRect();
      if(overlap(bounds,wheelMap))problems.push(row.dataset.wheel+' overlaps the car diagram');
      for(const line of row.querySelectorAll('.wheelReadingTitle,.wheelReadingLine,.wheelTravel')){
        if(line.scrollWidth>line.clientWidth+1)problems.push(row.dataset.wheel+' reading overflows');
      }
    }
    const header=panel.querySelector('h3').getBoundingClientRect();
    const gear=document.querySelector('[data-value=gear]').getBoundingClientRect();
    if(overlap(header,gear))problems.push('heading overlaps gear');
    for(const line of panel.querySelectorAll('.telemetryAssistGrid .telemetryLine,.telemetrySummary>div,.telemetryG,.telemetryInputs>div,.wheelSurface,.chartLegend,.telemetryCar .telemetryLine,.telemetryCarDetail .telemetryLine')){
      if(line.scrollWidth>line.clientWidth+1)problems.push('telemetry reading overflows '+line.textContent);
    }
    return problems;
  })()`);
  if(issues.length)throw Error('Telemetry layout '+issues.join('; '));
}
async function checkInstruments(){
  const data=await evalJs(`(()=>{
    const {gear,rev}=__game.player;
    return {gear,rev,kind:__game.vehicle.kind,visible:document.querySelector('#speedo').offsetWidth>0,
      label:document.querySelector('#gear').textContent,rpm:Number(document.querySelector('#rpm').textContent),
      leds:document.querySelectorAll('#shiftLights i').length,lit:document.querySelectorAll('#shiftLights .lit').length};
  })()`);
  if(!data.visible || data.label!==(data.gear<0?'R':String(data.gear||'N')) ||
    data.rpm!==rpmFor(data.kind,data.rev) || data.leds!==9 || data.lit!==Math.round(shiftLights(data.rev)*9/15)){
    throw Error('Outside instruments out of sync '+JSON.stringify(data));
  }
}

console.log('1) waiting for game boot...');
await waitJs('window.__game && window.__game.ready === true', solo||puma||expected.get('car')==='mclaren'?55000:25000, '__game.ready');
const loaded="document.querySelector('#loading').classList.contains('hidden') && document.querySelector('#loadBar').value===100";
if(!await evalJs(loaded+" && !document.querySelector('#menu').inert"))throw Error('Garage opened before loading finished');
await checkPicture();
const settings=await evalJs('__game.settings');
for(const name of ['weather','time']){
  const value=name==='weather'?courseWeather(COURSES[expected.get('track')||'lake']||COURSES.lake,expected.get(name)):expected.get(name);
  if(expected.has(name) && value!==settings[name])throw Error('Wrong '+name+' setting');
}
if(solo){
  await waitJs(`__game.vehicleArt==='${soloCar}'`,55000,'solo car model');
  const first=expected.get('track')==='alpine'?'alpine':'lake';
  const other=first==='lake'?'alpine':'lake';
  if(!await evalJs(`__game.course==='${first}' && __game.vehicle.kind==='${soloCar}'
    && !__game.settings.items && __game.vehicleOptions.join() === 'mclaren,puma,skoda,polo'
    && !__game.select('f1') && !__game.selectCourse('cape')`))throw Error('Solo selection changed');
  if(!await evalJs(`['trackPrev','trackNext','carPrev','carNext'].every(id=>document.getElementById(id).offsetWidth>0)`))
    throw Error('Missing car or track controls in solo');
  if(!await evalJs(`(()=>{
    document.getElementById('carNext').click();
    if(!(${loaded}) || document.querySelector('#menu').inert)return false;
    // Reuse the request when the user changes their mind mid-download.
    __game.pressKey('KeyA');
    if(__game.vehicleArt!=='${soloCar}')return false;
    __game.pressKey('KeyD');
    return ${loaded};
  })()`))throw Error('Car switch blocked the garage');
  await waitJs(loaded+` && __game.vehicleArt==='${puma?'skoda':'puma'}'`,55000,'switch solo car');
  await evalJs("__game.pressKey('KeyA')");
  await waitJs(loaded+` && __game.vehicleArt==='${soloCar}'`,5000,'return to selected car');
  for(const name of [other,first]){
    const tab=`document.querySelector('#soloTracks button[data-course="${name}"]')`;
    await evalJs(tab+'.click()');
    if(!await evalJs(`${tab}.ariaPressed==='true' && __game.course==='${name}' && document.getElementById('nativeTrackName').textContent===${JSON.stringify(COURSES[name].name)}`))
      throw Error('Solo track tab failed for '+name);
  }
  for(const [action,course] of [["document.getElementById('trackNext').click()",other],
    ["document.getElementById('trackPrev').click()",first],["__game.pressKey('KeyQ')",other],["__game.pressKey('KeyE')",first]]){
    await evalJs(action);
    if(!await evalJs(`__game.course==='${course}' && __game.vehicleArt==='${soloCar}'
      && document.getElementById('trackName').textContent==='${COURSES[course].name}'
      && __game.jumps.length===${COURSES[course].jumps?.length||0}`))throw Error('Solo track switch to '+course);
  }
  if(expected.get('view')!=='track')await evalJs("document.getElementById('backToCar').click()");
  if(!await evalJs(`['itemsToggle','viewSwitch'].every(
    id=>!document.getElementById(id).getClientRects().length)`))throw Error('Full garage controls in solo');
  if(!await evalJs("document.getElementById('nativeMenu').getClientRects().length>0"))throw Error('Missing solo main menu access');
  console.log('Switched solo cars and tracks with',soloCar);
}else if(process.env.OCTANE_MCLAREN) {
  await waitJs("__game.vehicle.kind==='mclaren' && __game.vehicleArt === 'mclaren'",55000,'textured McLaren model and wheel rig');
  if(!await evalJs("__game.vehicleOptions.includes('mclaren') && __game.vehicleOptions.includes('f1')"))throw Error('Expected independent F1 entries');
  if(!await evalJs("__game.select('f1') && __game.vehicle.kind==='f1' && __game.vehicleArt==='procedural'"))throw Error('Original F1 was replaced');
  if(!await evalJs("__game.select('mclaren') && __game.vehicle.kind==='mclaren' && __game.vehicleArt==='mclaren'"))throw Error('McLaren could not be reselected');
  console.log('Original F1 and McLaren are separately selectable');
}
if(process.env.OCTANE_FILM){
  const before=await evalJs('[__game.vehicle.kind,__game.course,__game.settings]');
  const shots=Object.entries(tour).flatMap(([key,seq])=>seq.map(s=>({...s,key})));
  await evalJs("document.getElementById('watchDemo').click()");
  const observed=await evalJs(`new Promise((resolve,reject)=>{
    const takes={};const start=performance.now();
    function sample(){
      const g=document.querySelector('#movie.playing')?.contentWindow?.__game;
      const take=g?.cinema;
      if(take&&!take.holding&&!take.done){
        const actor=g.vehicle.kind===take.car?g.player:g.ai.find(p=>p.kind===take.car);
        const uses=actor?.special?.uses||actor?.uses||actor?.item?.uses||0;
        const prior=takes[take.index];
        takes[take.index]={track:take.track,car:take.car,rig:take.rig,used:(take.fired&&!!uses)||!!prior?.used};
      }
      if(document.querySelector('#curtain.finale:not([hidden])'))return resolve(takes);
      if(performance.now()-start>150000)return reject(Error('Film timeout'));
      requestAnimationFrame(sample);
    }
    sample();
  })`,true);
  for(const [i,s] of shots.entries()){
    const seen=observed[i];
    if(!seen||seen.track!==s.key||seen.car!==s.car||seen.rig!==s.rig||seen.used!==!!s.action)
      throw Error('Unexpected shot '+i+' '+JSON.stringify(seen));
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
if(process.env.OCTANE_SDK_ITEMS&&!solo){
  const sdk=await evalJs("({engine:__game.engine,checked:document.getElementById('useItems').checked,disabled:document.getElementById('useItems').disabled,items:__game.settings.items})");
  if(sdk.engine!=='simcade'||sdk.checked||!sdk.disabled||sdk.items)throw Error('SDK garage item lock failed');
  await evalJs("__game.select('f1')");
  await waitJs("__game.vehicle.kind==='f1'&&__game.engine==='arcade'&&document.getElementById('useItems').checked&&!document.getElementById('useItems').disabled",5000,'Arcade item preference restored');
  await evalJs("__game.select('"+selection[1]+"')");
  await waitJs(loaded+"&&__game.vehicleArt==='"+selection[1]+"'&&document.getElementById('useItems').disabled&&!document.getElementById('useItems').checked",15000,'SDK item lock restored');
}
let sdkMode=(expected.get('engine')??'simcade')==='simcade'&&expected.get('mode')!=='fun'&&['mclaren','puma','skoda','polo'].includes(selection[1])&&['lake','alpine'].includes(selection[0]);
if(process.env.OCTANE_SDK_SETUP){
  const setup="document.getElementById('pumaSetup')";
  const recommended=COURSES[selection[0]].snow?'snow':'tarmac';
  if(!await evalJs(`${setup}.offsetWidth>0 && ${setup}.value==='${recommended}'`))throw Error('Initial Puma recommendation');
  const other=selection[0]==='alpine'?'lake':'alpine';
  await evalJs(`__game.selectCourse('${other}')`);
  if(await evalJs(setup+'.value')!==(other==='alpine'?'snow':'tarmac'))throw Error('Setup did not adapt to the track');
  await evalJs(`${setup}.value='gravel';${setup}.dispatchEvent(new Event('change'))`);
  await evalJs(`__game.selectCourse('${selection[0]}')`);
  if(await evalJs(setup+'.value')!=='gravel')throw Error('Explicit setup not retained during this session');
  await send('Page.reload');
  await sleep(1000);
  await waitJs("window.__game?.ready && "+loaded+" && __game.vehicleArt==='puma'",55000,'reload saved setup');
  if(await evalJs(setup+'.value')!==recommended)throw Error('Setup leaked into a fresh launch');
  await evalJs("__game.select('mclaren')");
  if(await evalJs(setup+'.offsetWidth'))throw Error('Puma setup visible on McLaren');
  await evalJs("__game.select('puma')");
  await waitJs(loaded+" && __game.vehicleArt==='puma'",55000,'Puma restored');
  if(await evalJs(setup+'.value')!==recommended)throw Error('Car switch lost route recommendation');
  console.log('Puma recommendation, track/car changes and reload passed');
}
if(process.env.OCTANE_SDK_ASSIST_UI){
  const panel="document.getElementById('sdkAssistSettings')";
  const mode="document.getElementById('sdkAssistMode')";
  if(!await evalJs(`${panel}.offsetWidth>0 && ${mode}.value==='sport'`))throw Error('Missing default Sport mode');
  await evalJs(`${panel}.open=true;${mode}.value='pro';${mode}.dispatchEvent(new Event('change'))`);
  await evalJs("(()=>{const slider=document.querySelector('[data-assist=tc]');slider.value='.25';slider.dispatchEvent(new Event('input'));})()");
  await shot('sdk-garage-assists');
  await send('Page.reload');
  await sleep(1000);
  await waitJs("window.__game?.ready && "+loaded+" && __game.vehicleArt==='"+selection[1]+"'",55000,'reload assist settings');
  if(!await evalJs(`${mode}.value==='sport'`))throw Error('Previous assist choice leaked into a fresh launch');
  await evalJs("__game.select('"+(puma?'skoda':'puma')+"')");
  if(await evalJs(mode+'.value')!=='sport')throw Error('Assists shared across cars');
  await evalJs("__game.select('"+selection[1]+"')");
  await waitJs(loaded+" && __game.vehicleArt==='"+selection[1]+"'",55000,'restore original car assists');
  if(await evalJs(mode+'.value')!=='sport')throw Error('Car switch lost default assist mode');
  if(!solo){
    await evalJs("__game.select('f1')");
    if(await evalJs(panel+'.offsetWidth'))throw Error('SDK assists visible in Arcade');
    await evalJs("__game.select('"+selection[1]+"')");
    await waitJs(loaded+" && __game.vehicleArt==='"+selection[1]+"'",55000,'restore SDK car');
  }
}
if(process.env.OCTANE_FUN || process.env.OCTANE_SPORT){
  const requested=process.env.OCTANE_FUN?'fun':'sport';
  const result=await evalJs(`(()=>{const mode=document.getElementById('sdkAssistMode');
    document.getElementById('sdkAssistSettings').open=true;
    const snapshots={};
    for(const value of ['sport','pro','simulation','fun','${requested}']){
      mode.value=value;mode.dispatchEvent(new Event('change'));
      snapshots[value]={engine:__game.engine,controls:!document.getElementById('sdkAssistOptions').classList.contains('hidden'),
        setup:!document.getElementById('pumaSetupOption').classList.contains('hidden')};
    }return snapshots;
  })()`);
  if(result.fun.engine!=='arcade'||result.fun.controls||result.fun.setup||
    ['sport','pro','simulation'].some(mode=>result[mode].engine!=='simcade'||!result[mode].controls))
    throw Error('Wrong garage engine routing '+JSON.stringify(result));
  sdkMode=requested==='sport';
  console.log('Garage mode/engine routing',result);
}
if(process.env.OCTANE_DRIVING_MODE){
  const requested=process.env.OCTANE_DRIVING_MODE;
  if(!['sport','pro','simulation'].includes(requested))throw Error('Invalid test driving mode');
  if(!await evalJs(`(()=>{const mode=document.getElementById('sdkAssistMode');mode.value=${JSON.stringify(requested)};
    mode.dispatchEvent(new Event('change'));return mode.value===${JSON.stringify(requested)}&&__game.engine==='simcade';})()`))throw Error('Cannot select requested mode');
}
const selectedPumaSetup=sdkMode&&puma?await evalJs("document.getElementById('pumaSetup').value"):null;
await evalJs('__game.setTimeScale(2);'); // headless software rendering is slow
await shot('1-menu');
if(process.env.OCTANE_DEMO){
  const before=await evalJs('[__game.course,__game.vehicle.kind,__game.settings]');
  await evalJs("document.getElementById('watchDemo').click()");
  await waitJs("__game.mode==='demo'",3000,'manual demo');
  await waitJs("document.querySelector('#movie.playing')?.contentWindow.__game.cinema.index>=1",26000,'second shot');
  await shot('demo-bank');
  await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await waitJs("__game.mode==='menu' && !document.querySelector('#movie')",3000,'exit demo');
  const after=await evalJs('[__game.course,__game.vehicle.kind,__game.settings]');
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Demo changed the setup');
  console.log('Manual demo, camera cut and garage restore passed');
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
  const ids=solo?['lake','alpine']:['lake','cape','blossom','orbit','forest','city','mesa','alpine','neon'];
  for(let i=1;i<=ids.length;i++){
    await tap('E');
    await checkPair(ids[(ids.indexOf(selection[0])+i)%ids.length],selection[1]);
  }
  await tap('Q');await tap('E');
  const previewReady=loaded+" && !document.querySelector('#carStage').hasAttribute('aria-busy')";
  await tap('D');await waitJs(previewReady,55000,'next car');
  await tap('A');await waitJs(previewReady,55000,'previous car');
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


const modelRequests=`performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.glb'))
  .map(e=>[new URL(e.name).pathname.split('/').pop(),e.decodedBodySize])`;
const previews=await evalJs(modelRequests);
if(previews.some(([file])=>!file.endsWith('-garage.glb')))throw Error('Full model in garage '+JSON.stringify(previews));
if(solo && (previews.length!==2||new Set(previews.map(([f])=>f)).size!==2))throw Error('Preview cache missed '+JSON.stringify(previews));
console.log('Garage GLBs',previews);
if(process.env.OCTANE_LOADING_FAILURE){
  await evalJs(`(()=>{for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const original=WebGL2RenderingContext.prototype[method];
    WebGL2RenderingContext.prototype[method]=function(...args){
      if(document.getElementById('loadStep').textContent==='Rendering the first frame')
        throw Error('Injected first-frame failure');
      return original.apply(this,args);
    };
  }})()`);
}
console.log('2) pressing ENTER to start...');
await key('keyDown', 'Enter', 'Enter', 13);
await key('keyUp', 'Enter', 'Enter', 13);
await new Promise(r=>setTimeout(r,100));
await key('keyDown', 'Enter', 'Enter', 13);
await key('keyUp', 'Enter', 'Enter', 13);
if(process.env.OCTANE_LOADING_FAILURE){
  await waitJs("!document.getElementById('err').classList.contains('hidden')",55000,'first-frame error recovery');
  const failure=await evalJs(`(()=>{const err=document.getElementById('err');return {
    message:err.textContent,loading:!document.getElementById('loading').classList.contains('hidden'),
    buttons:[...err.querySelectorAll('button')].map(b=>b.textContent),mode:__game.mode
  };})()`);
  if(!failure.message.includes('Rendering the first frame: Injected first-frame failure')||failure.loading||failure.mode!=='boot'||
    !failure.buttons.includes('Retry')||(!expected.has('lowfx')&&!failure.buttons.includes('Retry with reduced graphics')))
    throw Error('Start failure did not expose recovery '+JSON.stringify(failure));
  console.log('First-frame error surfaced rather than hanging',failure);
  process.exit(0);
}
await waitJs("__game.mode === 'countdown'", 55000, 'countdown mode');
await waitJs(loaded,55000,'track loading finished');
const raceModels=(await evalJs(modelRequests)).filter(([name])=>!name.endsWith('-garage.glb'));
const fullModel={puma:'ford-puma-rally1.glb',mclaren:'mclaren-mcl39.glb'}[selection[1]];
if(raceModels.length!==(fullModel?1:0)||raceModels[0]?.[0]!==fullModel)
  throw Error('Wrong race model '+JSON.stringify(raceModels));
console.log('Race GLBs',raceModels);
if(puma){
  const mounted=await evalJs(`__game.vehicleArt==='puma' && __game.frontWheels.length===2 &&
    __game.frontWheels.every(w=>w.getObjectByName('Puma tread') && w.getObjectByName('Puma rim')) &&
    document.getElementById('paintColor').disabled`);
  if(!mounted)throw Error('Puma model, wheels or paint control missing');
}else if(solo || process.env.OCTANE_MCLAREN){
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

await sleep(1200);
await shot('2-countdown');
await waitJs("__game.mode === 'racing'", 15000, 'racing mode');
console.log('   racing started');
if(await evalJs('__game.engine')!==(sdkMode?'simcade':'arcade'))throw Error('Wrong physics engine');
if(process.env.OCTANE_ENGINE_VOICE){
  const expectedKind=puma?'puma':'mclaren';
  await waitJs("__game.engineAudio.status==='sampled'&&__game.engineAudio.context==='running'",30000,'sampled engine worklet and context');
  await evalJs('__game.autopilot(false)');
  await key('keyDown','w','KeyW',87);
  await sleep(1000);
  const actual=await evalJs('({audio:__game.engineAudio,telemetry:__game.driverTelemetry})');
  if(actual.audio.kind!==expectedKind||actual.audio.state.rpm<=0||actual.audio.state.load<=0||
    (sdkMode&&(actual.audio.state.rpm!==actual.telemetry.drivetrain.rpm||actual.audio.state.gear!==actual.telemetry.drivetrain.gear||
      actual.audio.state.shifting!==actual.telemetry.drivetrain.isShifting)))throw Error('Incorrect runtime engine audio '+JSON.stringify(actual.audio));
  await key('keyUp','w','KeyW',87);
  await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
  await waitJs("__game.mode==='paused'&&__game.engineAudio.active===0",2000,'audio pause');
  await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
  await waitJs("__game.mode==='racing'&&__game.engineAudio.active===1",2000,'audio resume');
  await key('keyDown','m','KeyM',77);await key('keyUp','m','KeyM',77);
  await waitJs('!__game.soundEnabled&&__game.engineAudio.active===0',2000,'audio mute');
  await key('keyDown','m','KeyM',77);await key('keyUp','m','KeyM',77);
  await waitJs('__game.soundEnabled&&__game.engineAudio.active===1',2000,'audio unmute');
  const offline=await evalJs(`(async()=>{
    const ctx=new OfflineAudioContext(1,48000,48000);
    const {loadSampleBank}=await import('./src/render/audio/sample-bank.mjs');
    const bank=await loadSampleBank(ctx,'${expectedKind}');
    await ctx.audioWorklet.addModule(new URL('./src/render/audio/engine-processor.mjs',location.href));
    const node=new AudioWorkletNode(ctx,'octane-engine',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1],
      processorOptions:{kind:'${expectedKind}',bank}});
    node.connect(ctx.destination);
    node.parameters.get('rpm').value=5500;
    node.parameters.get('load').value=.8;
    node.parameters.get('active').setValueAtTime(1,0);
    node.parameters.get('active').setValueAtTime(0,.5);
    const data=(await ctx.startRendering()).getChannelData(0);
    const rms=(a,b)=>Math.sqrt(data.slice(a,b).reduce((sum,v)=>sum+v*v,0)/(b-a));
    return {count:bank.length,on:rms(8000,20000),off:rms(40000,48000),peak:data.reduce((m,v)=>Math.max(m,Math.abs(v)),0)};
  })()`,true);
  if(!(offline.count===(puma?4:48)&&offline.on>.008&&offline.off<.0001&&offline.peak<1))throw Error('Worklet waveform failed '+JSON.stringify(offline));
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Runtime engine audio',actual.audio,'offline PCM',offline);
  process.exit(0);
}
if(process.env.OCTANE_WEATHER_SMOKE){
  const state=await evalJs(`(()=>({weather:__game.settings.weather,course:__game.course,
    effects:__game.weatherEffects,label:document.getElementById('precipLabel').textContent,
    surface:__game.driverTelemetry?.wheels.map(w=>w.surfaceId)}))()`);
  const expectedWeather=courseWeather(COURSES[state.course],expected.get('weather'));
  if(state.weather!==expectedWeather||state.label!==(state.course==='alpine'?'Snow':'Rain')||
    state.effects.snow!==(expectedWeather==='snow')||state.effects.rain!==(expectedWeather==='rain'))
    throw Error('Weather does not match course '+JSON.stringify(state));
  if(expectedWeather==='snow'&&(!state.effects.snowVisible||state.effects.roadReflection>0.3||
    (sdkMode&&!state.surface.every(id=>id.startsWith('snow')||id==='ice'))))throw Error('Snow state incorrect '+JSON.stringify(state));
  if(expectedWeather==='rain'&&(!state.effects.rainVisible||state.effects.roadReflection<1))throw Error('Rain regression '+JSON.stringify(state));
  await evalJs("__game.autopilot(true);__game.setTimeScale(1);__game.setCamera('cockpit')");
  await sleep(1000);await shot('weather-cockpit');
  await evalJs("__game.setCamera('chase')");await sleep(1000);await shot('weather-chase');
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Weather smoke',state);
  process.exit(0);
}
if(!sdkMode&&process.env.OCTANE_SDK_LAYOUT){
  await evalJs("__game.pressKey('KeyT');__game.pressKey('KeyY')");
  if(!await evalJs("!__game.playerTelemetry.visible&&__game.playerTelemetry.history.size===0&&!document.getElementById('physicsDebug')"))throw Error('Simcade UI leaked into Arcade');
  console.log('Arcade telemetry and developer debug remain disabled');
}
if(process.env.OCTANE_RALLY_ASSIST){
  await evalJs("__game.autopilot(false);__game.setCamera('chase');__game.setTimeScale(4)");
  await key('keyDown','b','KeyB',66);await key('keyUp','b','KeyB',66);
  await waitJs('__game.player.assist',2000,'B key enables rally assist');
  await evalJs(`(()=>{
    const length=__game.trackLength();let lastS=__game.player.s,lastTime=__game.time,wasSliding=false;
    const result=window.rallyAssist={length,distance:0,time:0,maxLat:0,maxSpeed:0,maxSlip:0,driftSeconds:0,drifts:0,longestDrift:0,currentDrift:0,handbrakeSeconds:0,barriers:0,rescues:0,done:false};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
      if(result.done)return [];
      const p=__game.player,t=__game.driverTelemetry;
      const dt=Math.max(0,__game.time-lastTime);lastTime=__game.time;
      result.distance+=(p.s-lastS+1.5*length)%length-length*.5;lastS=p.s;
      result.time+=dt;result.maxLat=Math.max(result.maxLat,Math.abs(p.lat));
      result.maxSpeed=Math.max(result.maxSpeed,Math.abs(p.speed)*3.6);
      const beta=Math.abs(p.drift)*180/Math.PI;
      result.maxSlip=Math.max(result.maxSlip,beta);
      if(beta>10){
        result.driftSeconds+=dt;result.currentDrift+=dt;result.longestDrift=Math.max(result.longestDrift,result.currentDrift);
        if(!wasSliding){result.drifts++;wasSliding=true;}
      }else {result.currentDrift=0;if(beta<5)wasSliding=false;}
      if(t.input.handbrake>.1)result.handbrakeSeconds+=dt;
      result.barriers=__game.barrierHitCount??0;result.rescues=__game.rescue?.count??0;
      if(result.distance>=length||result.time>650||result.rescues>0||result.maxLat>5.05)result.done=true;
      return [];
    }});
  })()`);
  const result=await waitJs('window.rallyAssist?.done&&window.rallyAssist',300000,'B-key rally assist full circuit');
  await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
  console.log('Production B-key rally assist',result);
  if(result.distance<result.length||result.rescues||result.barriers||result.drifts<3||result.handbrakeSeconds<=.3||result.driftSeconds<=1||(sdkMode&&(result.time>=370||result.longestDrift<6||result.driftSeconds<28||result.maxSlip<25||result.maxLat>=4.2)))
    throw Error('Rally assist did not complete a controlled drift circuit');
  await key('keyDown','b','KeyB',66);await key('keyUp','b','KeyB',66);
  await waitJs('!__game.player.assist&&__game.driverTelemetry.input.handbrake===0&&__game.driverTelemetry.input.rallySlipTargetDeg===undefined',2000,'manual takeover releases auto handbrake and slide demand');
  await shot('rally-assist-verified');
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  process.exit(0);
}
if(process.env.OCTANE_WHEEL_VISUALS){
  await evalJs("__game.setTimeScale(2);__game.autopilot(false);__game.setCamera('chase')");
  const probe=`(()=>{
    const root=__game.vehicleGroup;root.updateMatrixWorld(true);
    const origin=root.getWorldPosition(root.position.clone()),inverse=root.getWorldQuaternion(root.quaternion.clone()).invert();
    const wheels=[];
    root.traverse(o=>{
      if(!Number.isFinite(o.userData.radius))return;
      const world=o.getWorldPosition(root.position.clone()),local=world.clone().sub(origin).applyQuaternion(inverse);
      wheels.push({id:(o.userData.front?'F':'R')+(local.x<0?'L':'R'),x:local.x,y:local.y,z:local.z});
    });
    return {wheels:wheels.sort((a,b)=>a.id.localeCompare(b.id)),speed:__game.speed,steer:__game.driverTelemetry.input.steering,
      drift:__game.player.drift,engine:__game.engine};
  })()`;
  const initial=await evalJs(probe);
  if(initial.wheels.length!==4)throw Error('Four wheel meshes required');
  let maxOffset=0,samples=0;
  async function sample(label){
    const actual=await evalJs(probe);
    if(actual.wheels.length!==4)throw Error('Missing wheels '+label);
    for(const [i,wheel] of actual.wheels.entries()){
      const ref=initial.wheels[i];
      if(wheel.id!==ref.id)throw Error('Wheel crossed chassis '+label);
      maxOffset=Math.max(maxOffset,Math.hypot(wheel.x-ref.x,wheel.z-ref.z));
    }
    if(maxOffset>.006)throw Error('Wheel moved longitudinally or sideways from axle '+JSON.stringify({label,maxOffset,actual}));
    samples++;
    return actual;
  }
  async function sampleFor(ms,label){
    const end=Date.now()+ms;
    while(Date.now()<end){await sample(label);await sleep(45);}
  }
  await shot('wheels-rest');
  await key('keyDown','w','KeyW',87);
  const target=puma?15:25;
  const start=Date.now();
  while((await sample('accelerating')).speed<target&&Date.now()-start<10000)await sleep(50);
  if((await sample('launch')).speed<target)throw Error('Vehicle did not reach visual test speed');
  await shot('wheels-accelerating');
  await key('keyDown','d','KeyD',68);
  await sampleFor(350,'right turn');
  await shot('wheels-right');
  await key('keyUp','d','KeyD',68);
  await key('keyDown','a','KeyA',65);
  if(puma){await key('keyDown',' ','Space',32);await sampleFor(150,'handbrake');await key('keyUp',' ','Space',32);}
  await sampleFor(250,'left turn or drift');await shot('wheels-left');
  await key('keyUp','a','KeyA',65);await key('keyUp','w','KeyW',87);
  await key('keyDown','s','KeyS',83);await sampleFor(400,'braking');await shot('wheels-braking');
  await key('keyUp','s','KeyS',83);
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Visual wheel axle alignment',JSON.stringify({initial,maxOffset,samples,end:await evalJs(probe)}));
  process.exit(0);
}
if(process.env.OCTANE_FUN){
  await evalJs('__game.setTimeScale(1);__game.autopilot(false)');
  await key('keyDown','w','KeyW',87);
  await waitJs('__game.driverTelemetry.input.throttle===1&&__game.speed>6',6000,'Arcade keyboard launch');
  await key('keyUp','w','KeyW',87);
  await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
  await waitJs("__game.mode==='paused'",2000,'pause Fun');
  const locked=await evalJs(`(()=>{const mode=document.getElementById('sdkAssistMode');const disabled=mode.disabled;
    mode.value='sport';mode.dispatchEvent(new Event('change'));
    return disabled&&mode.value==='fun'&&__game.engine==='arcade'&&__game.fixedClock===null;
  })()`);
  if(!locked)throw Error('Fun pause allowed switching physics engine');
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('Fun real Arcade keyboard launch and pause engine lock passed');
  process.exit(0);
}
if(sdkMode){
  const preset=puma?'wrc_ford_puma_rally1':'f1_2026';
  if(process.env.OCTANE_DRIVING_MODE && await evalJs('__game.driverTelemetry.assistSettings.mode')!==process.env.OCTANE_DRIVING_MODE)throw Error('Incorrect actual driving mode');
  if(!await evalJs(`__game.driverTelemetry.vehicleId==='${preset}' && !__game.settings.items && Object.isFrozen(__game.driverState)`))throw Error('SDK mode setup');
  if(puma&&!await evalJs(`(()=>{const d=__game.driverTelemetry.rigidBody.dimensions;
    return Math.abs(d.wheelbaseM-2.6)<1e-6&&Math.abs(d.trackFrontM-1.626)<1e-6&&Math.abs(d.trackRearM-1.626)<1e-6&&d.lengthM===4.289&&d.widthM===1.875;
  })()`))throw Error('Puma physical geometry does not match art');
  if(!puma&&!await evalJs(`(()=>{const d=__game.driverTelemetry.rigidBody.dimensions;
    return Math.abs(d.wheelbaseM-3.6)<.001&&Math.abs(d.trackFrontM-1.50418)<.001&&Math.abs(d.trackRearM-1.526)<.001&&d.lengthM===5.498&&d.widthM===2;
  })()`))throw Error('McLaren physical geometry does not match art');
  if(puma){
    if(await evalJs('__game.driverTelemetry.setupVariant')!==selectedPumaSetup)throw Error('Wrong Puma setup');
    if(!await evalJs("document.getElementById('pumaSetup').disabled && !__game.setSdkSetup('tarmac')"))throw Error('Setup unlocked during race');
    console.log('Puma setup locked',selectedPumaSetup);
  }
  if(process.env.OCTANE_SDK_ASSIST_UI&&!await evalJs("__game.driverTelemetry.assistSettings.mode==='pro'&&__game.driverTelemetry.assistSettings.profile.softTcStrength===.25"))
    throw Error('Saved assist selection not applied at start');
  await evalJs('__game.setTimeScale(1);__game.autopilot(false)');
  const initial=await evalJs('__game.driverState.position');
  const ground=await evalJs(`(()=>{
    const p=__game.driverState.position,yaw=__game.player.yaw;
    const cast=offset=>__game.probeGround({x:p.x+Math.cos(yaw)*offset,y:p.y+5,z:p.z-Math.sin(yaw)*offset},{x:0,y:-1,z:0},20);
    return {road:cast(0),terrain:cast(14)};
  })()`);
  const routeSurface=expected.get('track')==='alpine'?'snow_packed':expected.get('weather')==='rain'?'asphalt_wet':'asphalt_dry';
  if(ground.road?.surfaceId!==routeSurface || ground.terrain?.surfaceId!==(expected.get('track')==='alpine'?'snow_loose':'grass'))throw Error('Road/terrain material mismatch '+JSON.stringify(ground));
  console.log('SDK road/terrain surfaces',ground.road.surfaceId,ground.terrain.surfaceId);
  if(process.env.OCTANE_SNOW&&expected.get('track')==='alpine'){
    const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
    const {buildTrackData}=await import('../src/tracks/track-data.js');
    const config=createRaceConfig();configureCourse(config,COURSES.alpine);
    const route=buildTrackData(COURSES.alpine,config);
    const samples=[[1023,-2],[1023,2],[1023,5],[1460,2],[1460,-2]].map(([index,lateral])=>{
      const p=route.pos[index].clone().addScaledVector(route.right[index],lateral);
      return {x:p.x,y:p.y+3,z:p.z};
    });
    const ids=await evalJs(`${JSON.stringify(samples)}.map(p=>__game.probeGround(p,{x:0,y:-1,z:0},6)?.surfaceId)`);
    if(ids.join(',')!=='ice,snow_packed,snow_loose,ice,snow_packed')throw Error('Alpine snow material probe '+ids);
    console.log('Alpine actual gallery/bridge material probes',ids);
  }
  if(!await evalJs("document.getElementById('playerTelemetry').classList.contains('hidden')&&!__game.playerTelemetry.visible"))throw Error('Player telemetry enabled by default');
  await key('keyDown','w','KeyW',87);
  await waitJs('__game.driverTelemetry.chassis.forwardSpeedKmh>15',6000,'SDK launch');
  if(process.env.OCTANE_SPORT){
    const t=await evalJs('__game.driverTelemetry');
    if(t.assistSettings.mode!=='sport'||t.input.throttle<=0||t.input.throttle>=.98)throw Error('Sport keyboard throttle did not modulate: '+JSON.stringify(t.input));
    console.log('Sport real keyboard launch',t.input.throttle,t.chassis.forwardSpeedKmh);
  }
  if(process.env.OCTANE_SDK_TELEMETRY){
    const toggle=async()=>{await key('keyDown','t','KeyT',84);await key('keyUp','t','KeyT',84);};
    await toggle();
    await waitJs("__game.playerTelemetry.visible && __game.playerTelemetry.sample.input.throttle>0",2000,'telemetry toggle while accelerating');
    const matching=await evalJs(`(()=>{
      const {sample}=__game.playerTelemetry,panel=document.getElementById('playerTelemetry');
      const read=key=>panel.querySelector('[data-value='+key+']').textContent;
      return __game.mode==='racing'&&getComputedStyle(panel).pointerEvents==='none'&&
        Math.round(sample.chassis.speedKmh)===Number(read('speed'))&&Math.round(sample.drivetrain.rpm)===Number(read('rpm'))&&
        sample.drivetrain.gearLabel===read('gear')&&sample.assistSettings.mode===read('mode')&&
        sample.wheels.every(w=>{
          const row=panel.querySelector('[data-wheel='+w.id+']');
          const indicator=panel.querySelector('[data-wheel-indicator='+w.id+']');
          const status=!w.isGrounded?'air':w.normalLoadN<=0?'unloaded':w.skidIntensity>=.6?'heavy':w.skidIntensity>=.15?'slide':'grip';
          return Number(row.querySelector('[data-load]').textContent)===Math.round(w.normalLoadN)&&
            row.querySelector('[data-travel]').textContent===Math.round(w.compressionRatio*100)+'%'&&
            Number(row.querySelector('[data-travel-mm]').textContent)===Math.round(w.compressionM*1000)&&
            row.querySelector('[data-travel-bar]').style.width===Math.round(Math.max(0,Math.min(1,w.compressionRatio))*100)+'%'&&
            row.dataset.state===status&&indicator.dataset.state===status&&
            getComputedStyle(row).borderLeftColor===getComputedStyle(indicator.querySelector('.tire')).stroke&&
            (w.axle!=='front'||Math.abs(Number(indicator.querySelector('[data-wheel-tire]').getAttribute('transform').split(' ')[0].slice(7))-w.steerAngleRad*180/Math.PI)<1e-8);
        })&&
        ['front','rear'].every(axle=>read(axle+'Load')===(sample.wheels.filter(w=>w.axle===axle).reduce((sum,w)=>sum+w.normalLoadN,0)/1000).toFixed(2)+' kN')&&
        getComputedStyle(panel.querySelector('[data-wheel-shape='+panel.dataset.car+']')).display!=='none'&&
        getComputedStyle(panel.querySelector('[data-wheel-shape='+(panel.dataset.car==='puma'?'f1':'puma')+']')).display==='none'&&
        (${puma}?read('layout')==='AWD'&&panel.dataset.car==='puma':read('aero')==='Z'&&panel.dataset.car==='f1')&&
        Number(document.getElementById('rpm').textContent)===Math.round(__game.driverTelemetry.drivetrain.rpm);
    })()`);
    if(!matching)throw Error('Compact telemetry does not match actual driver sample');
    const meterMatch=await evalJs(`(()=>{
      const {sample:t}=__game.playerTelemetry, panel=document.getElementById('telemetryPanel');
      const meter=name=>panel.querySelector('[data-input='+name+']');
      return panel.querySelectorAll('#telemetryRpmLights .lit').length===Math.round(Math.max(0,Math.min(1,t.drivetrain.normalizedRpm))*12)
        && ['throttle','brake'].every(name=>meter(name).querySelector('i').style.width===Math.round(t.input[name]*100)+'%')
        && meter('steering').style.getPropertyValue('--steer')===Math.round((.5+.5*t.input.steering)*100)+'%';
    })()`);
    if(!meterMatch)throw Error('RPM or pedal / steering meter differs from actual driver inputs');
    await shot('sdk-wheel-live');
    await key('keyUp','w','KeyW',87);
    await checkTelemetryLayout();
    console.log('Compact HUD screen ratio',await evalJs(`(()=>{const p=document.getElementById('telemetryPanel').getBoundingClientRect(),s=document.getElementById('screen').getBoundingClientRect();return {width:p.width/s.width,height:p.height/s.height,area:p.width*p.height/(s.width*s.height)};})()`));
    await shot('sdk-telemetry-cockpit');
    for(const camera of ['chase','close']){
      await evalJs("__game.setCamera('"+camera+"')");await sleep(250);
      await checkTelemetryLayout();await shot('sdk-telemetry-'+camera);
    }
    if(process.env.OCTANE_SDK_LAYOUT){
      for(const [letter,sign] of [['d',1],['a',-1]]){
        const code='Key'+letter.toUpperCase(),vk=letter.toUpperCase().charCodeAt(0);
        await key('keyDown',letter,code,vk);
        await waitJs(`(()=>{const t=__game.playerTelemetry.sample,m=document.querySelector('[data-input=steering]');
          return t.input.steering*${sign}>.04&&parseFloat(m.style.getPropertyValue('--steer'))*${sign}>50*${sign}
            &&m.querySelector('output').value===Math.round(t.input.steering*100)+'%';})()`,2500,'signed steering meter '+letter);
        await key('keyUp',letter,code,vk);
      }
      await key('keyDown','y','KeyY',89);await key('keyUp','y','KeyY',89);
      await checkTelemetryLayout();
      await key('keyDown','y','KeyY',89);await key('keyUp','y','KeyY',89);
    }
    await evalJs('__game.setCamera("cockpit")');
    await toggle();
    const updates=await evalJs('__game.playerTelemetry.updates');
    await sleep(300);
    if(!await evalJs("__game.mode==='racing'&&!__game.playerTelemetry.visible&&__game.playerTelemetry.updates==="+updates))throw Error('Hidden telemetry updated or paused race');
    console.log('Actual compact telemetry values, input continuity, view switch and hidden update lock passed');
  }
  await key('keyUp','w','KeyW',87);
  const moving=await evalJs('({state:__game.driverState,telemetry:__game.driverTelemetry,time:__game.time,clock:__game.fixedClock})');
  if(Math.hypot(moving.state.position.x-initial.x,moving.state.position.z-initial.z)<.1 || Math.abs(moving.time*120-Math.round(moving.time*120))>1e-6)throw Error('SDK movement or clock');
  if(!await evalJs('__game.groundRayStats?.testedTriangles>0 && __game.driverTelemetry.chassis.groundedWheelCount>0'))throw Error('Physical road contact missing');
  console.log('SDK launch',moving.telemetry.chassis.forwardSpeedKmh,'km/h',moving.time,'s');
  if(process.env.OCTANE_SDK_CAMERA){
    const actual=await evalJs(`(()=>{
      const c=__game.camInfo(),g=__game.driverTelemetry.chassis.gForceLongitudinal;
      return {feedback:c.sdkFeedback,g};
    })()`);
    if(!actual.feedback?.stabilized||Math.abs(actual.feedback.z-.65*Math.min(4,Math.max(-4,actual.g))*.008*.25)>1e-8)throw Error('G-force camera feedback differs from telemetry');
    console.log('Actual camera G-force feedback',actual);
  }
  if(process.env.OCTANE_SDK_FX){
    const fx=await evalJs('__game.sdkFx');
    if(expected.get('track')==='alpine'?fx.tires.snow<=0:fx.tires.smoke<=0)throw Error('Missing SDK wheel effect '+JSON.stringify(fx));
    console.log('Actual SDK wheel effects on launch',fx);
  }
  if(process.env.OCTANE_SDK_AUDIO){
    const sound=await evalJs(`(()=>{
      const t=__game.driverTelemetry,a=__game.sdkAudioTargets;
      return {a,t:{rpm:t.drivetrain.rpm,gear:t.drivetrain.gear,surface:t.wheels.map(w=>w.surfaceId),shift:t.drivetrain.isShifting}};
    })()`);
    if(!sound.a||sound.a.audible||sound.a.rpm!==sound.t.rpm||sound.a.gear!==sound.t.gear||sound.a.shifting!==sound.t.shift||
      Math.abs(sound.a.frequency-sound.t.rpm/(puma?60:45))>1e-8||
      (expected.get('track')==='alpine'?(sound.a.snow<=0||sound.a.gravel!==0):sound.a.snow!==0))throw Error('SDK audio mismatches telemetry '+JSON.stringify(sound));
    console.log('SDK audio actual RPM/gear/surface controls',sound);
  }
  {
    const alignment=await evalJs(`(()=>{
      const state=__game.renderedDriverState,root=__game.vehicleGroup;
      root.updateWorldMatrix(true,true);
      const measurements=[];
      root.traverse(spinner=>{
        if(!Number.isFinite(spinner.userData.radius)||typeof spinner.userData.front!=='boolean')return;
        const id=(spinner.userData.front?'F':'R')+(spinner.parent.position.x<0?'L':'R');
        const wheel=state.wheels.find(w=>w.id===id);
        const p=spinner.getWorldPosition(root.position.clone()),q=spinner.getWorldQuaternion(root.quaternion.clone());
        measurements.push({position:p.distanceTo(wheel.position),rotation:Math.abs(q.x*wheel.quaternion.x+q.y*wheel.quaternion.y+q.z*wheel.quaternion.z+q.w*wheel.quaternion.w)});
      });
      return measurements;
    })()`);
    if(alignment.length!==4||alignment.some(v=>v.position>.0001||v.rotation<.99999))throw Error('SDK visual wheels out of sync '+JSON.stringify(alignment));
    await waitJs(puma
      ? `[-.26,-.32,-.38,-.44,-.50].some(y=>__game.pick(0,y)[0]?.name==='Puma instruments')`
      : mclarenDisplay,3000,'SDK cockpit display');
    await evalJs('__game.setCamera("chase")');await sleep(300);await shot(puma?'sdk-puma-chase':'sdk-mclaren-chase');
    await evalJs('__game.setCamera("cockpit")');await sleep(200);
    console.log('SDK body and four visual wheel poses aligned with interpolated state',alignment);
  }
  if(expected.get('physicsDebug')==='1'){
    await waitJs(`__game.physicsDebug?.diagnostics.rays.length===4 && __game.physicsDebug.diagnostics.forces.length>0
      && document.getElementById('physicsDebug')?.textContent.includes('PHYSICS DEBUG')`,3000,'actual developer rays and forces');
    if(!await evalJs(`document.getElementById('physicsDebug').textContent.includes('tri tests')`))throw Error('Missing developer panel data');
    await evalJs('__game.setCamera("chase")');
    await sleep(300);
    await shot('sdk-debug');
    await evalJs('__game.setCamera("cockpit")');
  }else if(await evalJs("__game.physicsDebug!==null || document.getElementById('physicsDebug')!==null"))throw Error('Developer debug enabled by default');
  await shot('sdk-launch');
  await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
  await waitJs("__game.mode==='paused'",2000,'pause SDK');
  const paused=await evalJs('[__game.time,__game.driverState.position]');
  if(process.env.OCTANE_SDK_AUDIO&&!await evalJs('__game.sdkAudioTargets && !__game.sdkAudioTargets.audible'))throw Error('SDK sound not paused');
  if(process.env.OCTANE_SDK_ASSIST_UI){
    const result=await evalJs(`(()=>{
      const panel=document.getElementById('sdkAssistSettings'),mode=document.getElementById('sdkAssistMode');
      const before=JSON.stringify([__game.driverState,__game.driverTelemetry.rigidBody,__game.driverTelemetry.setupVariant]);
      const modes=[];
      for(const value of ['fun','simulation','pro','sport']){
        mode.value=value;mode.dispatchEvent(new Event('change'));
        modes.push(__game.driverTelemetry.assistSettings.mode);
      }
      for(const [key,value] of Object.entries({tc:0,abs:.2,stability:.3,countersteer:.4})){
        const slider=panel.querySelector('[data-assist='+key+']');slider.value=value;slider.dispatchEvent(new Event('input'));
      }
      const changed=__game.driverTelemetry.assistSettings;
      const unchanged=before===JSON.stringify([__game.driverState,__game.driverTelemetry.rigidBody,__game.driverTelemetry.setupVariant]);
      return {visible:panel.offsetWidth>0&&panel.open,modes,changed,unchanged};
    })()`);
    if(!result.visible||!result.unchanged||result.modes.join(',')!=='pro,simulation,pro,sport'||result.changed.profile.softTcStrength!==0||
      result.changed.profile.softAbsStrength!==.2||result.changed.profile.yawStabilityAssist!==.3||result.changed.profile.counterSteerAssist!==.4)
      throw Error('Pause assist controls did not reach driver '+JSON.stringify(result));
    await shot('sdk-pause-assists');
    await evalJs("document.getElementById('resetSdkAssists').click()");
    if(await evalJs("Object.keys(__game.driverTelemetry.assistSettings.overrides).length"))throw Error('Reset overrides failed');
    await evalJs("document.querySelector('[data-assist=tc]').focus()");
    console.log('Garage and pause assist modes, per-car persistence, actual live settings and reset passed');
  }
  if(process.env.OCTANE_SDK_CAMERA){
    await evalJs(`(()=>{
      for(const key of ['smoothing','shake']){
        const input=document.querySelector('[data-camera='+key+']');input.value=0;input.dispatchEvent(new Event('input'));
      }
    })()`);
    await shot('sdk-camera-settings');
    if(!await evalJs("JSON.parse(localStorage.getItem('octane.simcade'))[__game.vehicle.kind].camera.shake===0"))throw Error('Camera settings were not saved');
  }
  await sleep(500);
  if(JSON.stringify(paused)!==JSON.stringify(await evalJs('[__game.time,__game.driverState.position]')))throw Error('SDK moved during pause');
  await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
  await waitJs("__game.mode==='racing'",2000,'resume SDK');
  if(process.env.OCTANE_SDK_CAMERA){
    await waitJs(`(()=>{
      const c=__game.camInfo(),f=c.sdkFeedback,root=__game.vehicleGroup;
      const e=root.rotation.clone().set(${puma?-.153:-.189},__game.player.drift*${puma?.16:.34},0,'XYZ');
      let expected=root.quaternion.clone().multiply(root.quaternion.clone().setFromEuler(e));
      if(f?.stabilized){
        const body=root.rotation.clone().setFromQuaternion(root.quaternion,'YXZ');
        const v=__game.driverTelemetry.chassis.linearVelocity,speed=Math.hypot(v.x,v.z);
        const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
        const travel=speed>2?Math.atan2(-v.x,-v.z):body.y;
        const delta=Math.atan2(Math.sin(travel-body.y),Math.cos(travel-body.y));
        expected=root.quaternion.clone().setFromEuler(e.set(
          ${puma?-.153:-.189}+clamp(body.x*.24,-.105,.105),
          body.y+clamp(delta,-.45,.45)*.45*clamp((speed-2)/6,0,1),
          clamp(body.z*.08,-.035,.035),'YXZ'));
      }
      const q=root.quaternion.clone().fromArray(c.quaternion);
      return f?.settings.shake===0&&f.settings.smoothing===0&&f.blend===1&&
        ['x','y','z','pitch','roll'].every(k=>f[k]===0)&&Math.abs(q.dot(expected))>.99999;
    })()`,2500,'physical cockpit orientation and disabled camera shake');
    await shot('sdk-camera-cockpit');
    const distances=[];
    for(const view of ['chase','close']){
      await evalJs("__game.setCamera('"+view+"')");
      await sleep(250);
      distances.push(await evalJs("(()=>{const c=__game.camInfo();return Math.hypot(...c.cam.map((x,i)=>x-c.mesh[i]));})()"));
      await shot('sdk-camera-'+view);
    }
    if(!(distances[0]>distances[1]&&distances[1]>4))throw Error('SDK camera framing '+distances);
    await evalJs("__game.setCamera('cockpit')");
    console.log('Actual physical camera pose, zero shake, smoothing and all views passed',distances);
  }
  await key('keyDown','s','KeyS',83);
  await waitJs('__game.driverTelemetry.drivetrain.gear===-1 && __game.driverTelemetry.chassis.forwardSpeedKmh<-.5',8000,'SDK brake and reverse');
  await key('keyUp','s','KeyS',83);
  if(process.env.OCTANE_SDK_AUDIO&&!await evalJs('__game.sdkAudioTargets.gear===-1 && __game.sdkAudioTargets.rpm===__game.driverTelemetry.drivetrain.rpm'))throw Error('Reverse audio does not match actual gear/RPM');
  if(process.env.OCTANE_CLOCK){
    await evalJs(`(()=>{
      window.stallCapture={before:__game.fixedClock};
      function sample(){
        const clock=__game.fixedClock;
        if(clock.eligible){
          window.stallCapture.before=clock;
          requestAnimationFrame(sample);
        }else{
          window.stallCapture.after=clock;
          window.stallCapture.raceTime=__game.time;
        }
      }
      requestAnimationFrame(sample);
      const end=performance.now()+350;while(performance.now()<end){}
    })()`);
    const capture=await waitJs('window.stallCapture?.after&&window.stallCapture',2500,'first frame after severe stall');
    const ticks=capture.after.raceTicks-capture.before.raceTicks;
    if(ticks!==12||capture.after.eligible||capture.after.raceTime!==capture.raceTime
      ||Math.abs(capture.after.raceTime-capture.before.raceTime-.1)>1e-8)
      throw Error('Race clock advanced incorrectly during stall '+JSON.stringify(capture));
    await waitJs(`__game.fixedClock.raceTicks>${capture.after.raceTicks}&&__game.fixedClock.eligible===false`,1500,'race clock resumes after stall');
    console.log('SDK race clock severe stall',capture);
  }else await evalJs('(()=>{const end=performance.now()+350;while(performance.now()<end){}})()');
  await waitJs('__game.fixedClock.eligible===false',3000,'SDK severe stall flag');
  await evalJs('__game.restart()');
  await waitJs("__game.mode==='racing'",15000,'SDK restart');
  const reset=await evalJs('({state:__game.driverState,telemetry:__game.driverTelemetry,clock:__game.fixedClock})');
  if(!reset.clock.eligible||reset.telemetry.drivetrain.gear!==1||reset.telemetry.chassis.speedMps>1||Math.hypot(reset.state.position.x-initial.x,reset.state.position.z-initial.z)>.2)throw Error('SDK did not reset safely');
  if(process.env.OCTANE_SDK_HISTORY){
    const toggle=async(code)=>{await key('keyDown',code.toLowerCase(),'Key'+code,code.charCodeAt(0));await key('keyUp',code.toLowerCase(),'Key'+code,code.charCodeAt(0));};
    if(await evalJs('__game.playerTelemetry.visible'))await toggle('T');
    const hidden=await evalJs('__game.playerTelemetry.updates');
    await evalJs('__game.setTimeScale(2);__game.autopilot(true)');
    await waitJs('__game.fixedClock.raceTime>31',35000,'30 seconds of actual hidden race history');
    const state=await evalJs('({history:__game.playerTelemetry.history,updates:__game.playerTelemetry.updates})');
    if(state.history.size!==900||state.history.capacity!==900||state.history.last.tick-state.history.first.tick!==899*4||
      state.updates!==hidden)throw Error('Wrong hidden history sampling '+JSON.stringify({size:state.history.size,first:state.history.first?.tick,last:state.history.last?.tick,updates:state.updates}));
    await toggle('T');await toggle('Y');
    await waitJs('__game.playerTelemetry.detailed&&__game.playerTelemetry.graphUpdates>0',2500,'detail graphs');
    const match=await evalJs(`(()=>{
      const p=__game.playerTelemetry,t=p.sample;
      return t.wheels.every(w=>{
        const row=document.querySelector('[data-detail-wheel='+w.id+']');
        return Number(row.querySelector('[data-long]').textContent)===Math.round(w.longitudinalForceN)&&
          Number(row.querySelector('[data-lat]').textContent)===Math.round(w.lateralForceN)&&
          Number(row.querySelector('[data-mm]').textContent)===Math.round(w.compressionM*1000);
      })&&document.getElementById('telemetryPowerChart').getContext('2d').getImageData(0,0,328,110).data.some((v,i)=>i%4===3&&v>100);
    })()`);
    if(!match)throw Error('Detailed telemetry values or rendered graph missing');
    await checkTelemetryLayout();
    await shot('sdk-telemetry-detail-cockpit');
    for(const camera of ['chase','close']){
      await evalJs("__game.setCamera('"+camera+"')");await sleep(250);await checkTelemetryLayout();await shot('sdk-telemetry-detail-'+camera);
    }
    await toggle('T');
    if(expected.get('physicsDebug')==='1'&&!await evalJs("document.getElementById('physicsDebug').offsetWidth>0&&__game.physicsDebug.diagnostics.rays.length===4&&document.getElementById('physicsDebug').textContent.includes('G lat')"))throw Error('Player telemetry toggle changed developer debug');
    const graphUpdates=await evalJs('__game.playerTelemetry.graphUpdates');
    await sleep(300);
    if(await evalJs('__game.playerTelemetry.graphUpdates')!==graphUpdates)throw Error('Hidden graph updated');
    await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
    await waitJs("__game.mode==='paused'",2000,'pause history sample');
    const tick=await evalJs('__game.playerTelemetry.history.last.tick');
    await sleep(300);
    if(await evalJs('__game.playerTelemetry.history.last.tick')!==tick)throw Error('History advanced while paused');
    await evalJs('__game.setTimeScale(1);__game.setCamera("cockpit");__game.restart()');
    await waitJs("__game.mode==='countdown'",5000,'new race countdown');
    if(await evalJs('__game.playerTelemetry.history.size')!==0)throw Error('New race history not empty');
    await waitJs("__game.mode==='racing'",15000,'new race');
    await waitJs('__game.playerTelemetry.history.first?.tick===4',1500,'new history begins at first sample');
    console.log('Fixed 900-sample history, 30 Hz while hidden, detailed graphs, pause and restart passed',state.history.first.tick,state.history.last.tick);
  }
  if(process.env.OCTANE_ASSISTS){
    const results=await evalJs(`(()=>{
      const before=JSON.stringify(__game.driverState),body=JSON.stringify(__game.driverTelemetry.rigidBody);
      const defaultMode=__game.driverTelemetry.assistSettings.mode;
      const modes=['fun','pro','simulation','sport'].map(mode=>__game.setSdkAssists(mode)?.mode??'blocked');
      const changed=__game.setSdkAssists('sport',{tc:0,abs:.2,stability:.3,countersteer:.4});
      const unchanged=JSON.stringify(__game.driverState)===before&&JSON.stringify(__game.driverTelemetry.rigidBody)===body;
      return {defaultMode,modes,changed,unchanged,racing:__game.mode==='racing'};
    })()`);
    if(results.defaultMode!=='sport'||results.modes.join(',')!=='blocked,pro,simulation,sport'||!results.unchanged||!results.racing
      ||results.changed.profile.softTcStrength!==0||results.changed.profile.softAbsStrength!==.2
      ||results.changed.profile.yawStabilityAssist!==.3||results.changed.profile.counterSteerAssist!==.4)throw Error('Live SDK assist change failed');
    await waitJs('__game.driverTelemetry.assistSettings.overrides.abs===.2',2000,'live assist telemetry');
    await evalJs("__game.setSdkAssists('sport')");
    console.log('Four assist modes and live individual overrides passed without changing pose or setup');
  }
  if(process.env.OCTANE_F1_INPUT&&!puma){
    await evalJs(`(()=>{
      const s=__game.driverState,yaw=__game.player.yaw;
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:s.position,quaternion:s.quaternion,linearVelocity:{x:-Math.sin(yaw)*75,y:0,z:-Math.cos(yaw)*75}});
    })()`);
    await key('keyDown','d','KeyD',68);
    const digital=await waitJs('(()=>{const s=__game.driverTelemetry.input.steering;return s>.04&&s<.1?s:false})()',2500,'F1 speed-limited keyboard steering');
    await key('keyUp','d','KeyD',68);
    await waitJs('Math.abs(__game.driverTelemetry.input.steering)<.01',1500,'F1 keyboard centering');
    await evalJs(`(()=>{
      window.testPads=[{connected:true,mapping:'standard',axes:[.15],buttons:Array.from({length:8},(_,i)=>({value:i===7?.4:0}))}];
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.testPads});
    })()`);
    await waitJs('__game.driverTelemetry.input.steering===.15&&__game.driverTelemetry.input.throttle===.4',1500,'F1 analog input preservation');
    await evalJs('window.testPads=[]');
    await waitJs('__game.driverTelemetry.input.steering===0&&__game.driverTelemetry.input.throttle===0',1500,'F1 disconnect safety');
    await evalJs('delete navigator.getGamepads;delete window.testPads');
    console.log('McLaren high-speed keyboard demand',digital,'analog and disconnect passed');
  }
  if(process.env.OCTANE_F1_AERO&&!puma){
    await evalJs(`(()=>{
      const s=__game.driverState,yaw=__game.player.yaw;
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:s.position,quaternion:s.quaternion,linearVelocity:{x:-Math.sin(yaw)*30,y:0,z:-Math.cos(yaw)*30}});
    })()`);
    const mode=mode=>`__game.driverTelemetry.aerodynamics.activeMode==='${mode}_MODE'`;
    const tapSpace=async()=>{await key('keyDown',' ','Space',32);await key('keyUp',' ','Space',32);};
    await tapSpace();
    await waitJs(mode('X'),1500,'manual X aero');
    await waitJs('__game.driverTelemetry.aerodynamics.xModeFlapBlend>.95',2500,'actual X flap blend');
    await tapSpace();
    await waitJs(mode('Z'),1500,'manual Z aero');
    await tapSpace();
    await waitJs(mode('X'),1500,'return to X');
    await key('keyDown','s','KeyS',83);
    await waitJs(mode('Z'),1500,'automatic Z under braking');
    await key('keyUp','s','KeyS',83);
    await sleep(350);
    if(!await evalJs(mode('Z')))throw Error('X aero reopened after brake release');
    await evalJs(`(()=>{
      window.testPads=[{connected:true,mapping:'standard',axes:[0],buttons:Array.from({length:8},(_,i)=>({value:i===0?1:0}))}];
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.testPads});
    })()`);
    await waitJs(mode('X'),1500,'gamepad X aero');
    await sleep(300);
    if(!await evalJs(mode('X')))throw Error('Held gamepad button toggled aero again');
    await evalJs('window.testPads[0].buttons[0].value=0');
    await key('keyDown','d','KeyD',68);
    await waitJs(mode('Z'),1500,'automatic Z under steering');
    await key('keyUp','d','KeyD',68);
    await sleep(350);
    if(!await evalJs(mode('Z')))throw Error('X aero reopened after steering release');
    await evalJs('delete navigator.getGamepads;delete window.testPads');
    await tapSpace();
    await waitJs(mode('X'),1500,'X aero before restart');
    await evalJs('__game.setTimeScale(1);__game.restart()');
    await waitJs("__game.mode==='racing'",15000,'aero restart');
    if(!await evalJs(mode('Z')))throw Error('Aero mode did not reset');
    console.log('McLaren X/Z manual toggle, gamepad edge, brake/steering exit and restart passed');
  }
  if(process.env.OCTANE_F1_CURB&&!puma&&expected.get('track')==='lake'){
    const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
    const {buildTrackData}=await import('../src/tracks/track-data.js');
    const {Quaternion,Vector3}=await import('../three.module.js');
    const config=createRaceConfig();configureCourse(config,COURSES.lake);
    const route=buildTrackData(COURSES.lake,config),index=409;
    const p=route.pos[index].clone().addScaledVector(route.right[index],5.95),velocity=route.tan[index].clone().multiplyScalar(35);
    const ground=await evalJs(`__game.probeGround(${JSON.stringify({x:p.x,y:p.y+3,z:p.z})},{x:0,y:-1,z:0},6)`);
    const q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3().copy(ground.normal))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),route.yaw[index]));
    const spawn={position:p,surfacePoint:ground.point,quaternion:{x:q.x,y:q.y,z:q.z,w:q.w},linearVelocity:velocity};
    await evalJs(`__game.resetSdkPose(${JSON.stringify(spawn)});__game.setTimeScale(.25)`);
    await evalJs(`(()=>{
      const route=${JSON.stringify(route.pos.map(p=>({x:p.x,z:p.z})))},ds=${route.ds},start=__game.fixedClock.time;
      const result=window.f1Curb={curb:false,mixed:false,bottoming:0,depth:0,settled:0,done:false};
      let settledAt=null;
      const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        if(result.done)return [];
        const p=__game.player,t=__game.driverTelemetry;
        const curb=t.wheels.some(w=>w.isGrounded&&w.surfaceId==='curb_rumble');
        result.curb ||= curb;
        result.mixed ||= curb&&t.wheels.some(w=>w.isGrounded&&w.surfaceId==='asphalt_dry');
        result.bottoming=Math.max(result.bottoming,t.chassis.bottomingIntensity);
        result.depth=Math.max(result.depth,__game.bodyContact?.depth??0);
        if(result.curb&&t.wheels.every(w=>w.isGrounded&&w.surfaceId==='asphalt_dry')){
          settledAt??=__game.fixedClock.time;
          result.settled=__game.fixedClock.time-settledAt;
        }else settledAt=null;
        if(result.settled>.5||__game.fixedClock.time-start>4){result.done=true;return [];}
        const aim=route[Math.floor((p.s+8+p.speed*.4)/ds)%route.length],dx=aim.x-p.x,dz=aim.z-p.z;
        const steering=clamp(-Math.atan(2*3.6*Math.sin(Math.atan2(-dx,-dz)-p.yaw)/Math.max(3,Math.hypot(dx,dz)))/.384*1.3,-1,1);
        const throttle=clamp((35-p.speed)*.22+.1,0,1),brake=clamp((p.speed-35)*.22,0,1);
        return [{connected:true,mapping:'standard',axes:[steering],buttons:Array.from({length:8},(_,i)=>({value:i===7?throttle:i===6?brake:0}))}];
      }});
    })()`);
    const result=await waitJs('window.f1Curb?.done&&window.f1Curb',20000,'physical F1 curb and return to road');
    await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
    console.log('McLaren curb contact',result);
    if(!result.curb||!result.mixed||result.settled<=.5||result.depth>=.1)throw Error('McLaren curb recovery failed');
    if(process.env.OCTANE_SDK_FX&&!await evalJs('__game.sdkFx.bottoming>0'))throw Error('Physical bottoming feedback missing');
  }
  if(process.env.OCTANE_PUMA_INPUT&&puma){
    await evalJs(`(()=>{const s=__game.driverState,yaw=__game.player.yaw;
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:s.position,quaternion:s.quaternion,linearVelocity:{x:-Math.sin(yaw)*25,y:0,z:-Math.cos(yaw)*25}});
    })()`);
    await key('keyDown','d','KeyD',68);
    const digital=await waitJs('(()=>{const s=__game.driverTelemetry.input.steering;return s>.2&&s<.5?s:false})()',2500,'Puma speed-limited keyboard steering');
    await key('keyUp','d','KeyD',68);
    await waitJs('Math.abs(__game.driverTelemetry.input.steering)<.03',2500,'Puma keyboard centering');
    await evalJs(`(()=>{window.testPads=[{connected:true,mapping:'standard',axes:[.25],
      buttons:Array.from({length:8},(_,i)=>({value:i===7?.6:0}))}];
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.testPads});})()`);
    await waitJs('__game.driverTelemetry.input.steering===.25 && __game.driverTelemetry.input.throttle===.6',2500,'Puma analog gamepad preservation');
    await evalJs('window.testPads=[]');
    await waitJs('__game.driverTelemetry.input.steering===0 && __game.driverTelemetry.input.throttle===0',2500,'Puma gamepad disconnect clears filter');
    await evalJs('delete navigator.getGamepads;delete window.testPads');
    await key('keyDown','w','KeyW',87);
    await waitJs('__game.driverTelemetry.input.throttle>.2',2500,'Puma keyboard throttle smoothing');
    await evalJs("window.dispatchEvent(new Event('blur'))");
    await waitJs('__game.driverTelemetry.input.throttle===0',2500,'Puma blur clears filter');
    await key('keyUp','w','KeyW',87);await evalJs("window.dispatchEvent(new Event('focus'))");
    console.log('Puma speed-limited keyboard input',digital,'analog, disconnect and blur passed');
  }
  if(process.env.OCTANE_PUMA_HANDBRAKE&&puma){
    await evalJs(`(()=>{
      const s=__game.driverState,yaw=__game.player.yaw;
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:s.position,quaternion:s.quaternion,linearVelocity:{x:-Math.sin(yaw)*20,y:0,z:-Math.cos(yaw)*20}});
    })()`);
    await key('keyDown','w','KeyW',87);
    await key('keyDown','d','KeyD',68);
    await waitJs('__game.driverTelemetry.input.throttle>.75 && __game.driverTelemetry.input.steering>.2',2500,'Puma turn-in');
    await key('keyDown',' ','Space',32);
    const slide=await waitJs(`(()=>{
      const t=__game.driverTelemetry;
      const rear=t.wheels.slice(2),front=t.wheels.slice(0,2);
      return t.input.handbrake===1&&rear.every(w=>w.slipRatio<-.8)&&front.some(w=>w.longitudinalForceN>1000)
        ?{rear:rear.map(w=>w.slipRatio),front:front.map(w=>w.longitudinalForceN),slip:t.chassis.sideslipAngleDeg}:false;
    })()`,2500,'Puma physical rear handbrake with front drive');
    await key('keyUp',' ','Space',32);
    await key('keyUp','d','KeyD',68);
    await key('keyUp','w','KeyW',87);
    await waitJs('__game.driverTelemetry.input.handbrake===0',1500,'Puma handbrake release');
    console.log('Puma handbrake physical response',slide);
  }
  if(process.env.OCTANE_PUMA_RALLY_INPUT&&puma){
    await evalJs(`(()=>{
      const s=__game.driverState,yaw=__game.player.yaw;
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:s.position,quaternion:s.quaternion,
        linearVelocity:{x:-Math.sin(yaw)*16+Math.cos(yaw)*3,y:0,z:-Math.cos(yaw)*16-Math.sin(yaw)*3}});
    })()`);
    const start=await evalJs('__game.fixedClock.time');
    await key('keyDown','d','KeyD',68);
    const correction=await waitJs(`(()=>{
      const t=__game.driverTelemetry,elapsed=__game.fixedClock.time-${start};
      return elapsed>.10&&t.chassis.sideslipAngleDeg>3
        ?{steering:t.input.steering,slip:t.chassis.sideslipAngleDeg,elapsed}:false;
    })()`,2500,'Puma snow proportional countersteer');
    await key('keyUp','d','KeyD',68);
    if(correction.steering<=0||correction.steering>.5)throw Error('Puma excessive snow countersteer '+JSON.stringify(correction));
    console.log('Puma rally keyboard countersteer',correction);
  }
  if(process.env.OCTANE_PUMA_JUMP&&puma&&expected.get('track')==='alpine'){
    const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
    const {buildTrackData}=await import('../src/tracks/track-data.js');
    const {Quaternion,Vector3}=await import('../three.module.js');
    const config=createRaceConfig();configureCourse(config,COURSES.alpine);
    const route=buildTrackData(COURSES.alpine,config),index=312;
    const p=route.pos[index],velocity=route.tan[index].clone().multiplyScalar(28);
    const ground=await evalJs(`__game.probeGround(${JSON.stringify({x:p.x,y:p.y+3,z:p.z})},{x:0,y:-1,z:0},6)`);
    const q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3().copy(ground.normal))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),route.yaw[index]));
    const spawn={position:p,surfacePoint:ground.point,quaternion:{x:q.x,y:q.y,z:q.z,w:q.w},linearVelocity:velocity};
    if(process.env.OCTANE_SDK_TELEMETRY){
      await evalJs("__game.autopilot(false);if(!__game.playerTelemetry.visible)__game.pressKey('KeyT')");
    }
    await evalJs(`__game.resetSdkPose(${JSON.stringify(spawn)});__game.setTimeScale(.5)`);
    await evalJs(`(()=>{
      const route=${JSON.stringify(route.pos.map(p=>({x:p.x,z:p.z})))},ds=${route.ds},start=__game.fixedClock.time;
      const result=window.pumaJump={flight:0,settled:0,airForce:0,bodyDepth:0,done:false};
      let landedAt=null;
      const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        if(result.done)return [];
        const p=__game.player,t=__game.driverTelemetry;
        result.flight=Math.max(result.flight,t.chassis.airborneTimeSec);
        if(t.chassis.groundedWheelCount===0){
          result.airForce=Math.max(result.airForce,...t.wheels.map(w=>Math.abs(w.longitudinalForceN)+Math.abs(w.lateralForceN)+w.normalLoadN));
        }
        const display=__game.playerTelemetry.sample;
        if(__game.playerTelemetry.visible&&display?.wheels.every(w=>!w.isGrounded)){
          result.telemetryAir=display.wheels.every(w=>{
            const card=document.querySelector('[data-wheel='+w.id+']');
            const indicator=document.querySelector('[data-wheel-indicator='+w.id+']');
            return card.dataset.state==='air'&&indicator.dataset.state==='air'&&
              card.querySelector('[data-load]').textContent==='0'&&card.querySelector('[data-slip]').textContent==='—'&&
              card.querySelector('[data-wheel-status]').textContent==='Airborne';
          });
        }
        if(result.telemetryAir&&display?.wheels.every(w=>w.isGrounded&&w.normalLoadN>0)){
          result.telemetryLanded=display.wheels.every(w=>!['air','unloaded'].includes(document.querySelector('[data-wheel='+w.id+']').dataset.state));
        }
        result.bodyDepth=Math.max(result.bodyDepth,__game.bodyContact?.depth??0);
        if(result.flight>.1&&t.chassis.groundedWheelCount===4){
          landedAt??=__game.fixedClock.time;
          result.settled=__game.fixedClock.time-landedAt;
        }else landedAt=null;
        if(result.settled>.5||__game.fixedClock.time-start>5){result.done=true;return [];}
        const aim=route[Math.floor((p.s+7+p.speed*.38)/ds)%route.length],dx=aim.x-p.x,dz=aim.z-p.z;
        const steering=clamp(-Math.atan(2*2.6*Math.sin(Math.atan2(-dx,-dz)-p.yaw)/Math.max(3,Math.hypot(dx,dz)))/.5934*1.2,-1,1);
        const throttle=clamp((28-p.speed)*.22+.1,0,1),brake=clamp((p.speed-28)*.22,0,1);
        return [{connected:true,mapping:'standard',axes:[steering],buttons:Array.from({length:8},(_,i)=>({value:i===7?throttle:i===6?brake:0}))}];
      }});
    })()`);
    if(process.env.OCTANE_SDK_TELEMETRY){
      await waitJs('window.pumaJump?.telemetryAir',12000,'airborne wheel diagram');
      await shot('sdk-wheel-airborne');
    }
    const result=await waitJs('window.pumaJump?.done&&window.pumaJump',15000,'physical Alpine jump and landing');
    await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
    console.log('Puma Alpine jump',result);
    if(result.flight<=.1||result.settled<=.5||result.airForce!==0||result.bodyDepth>=.1)throw Error('Puma Alpine jump failed');
    if(process.env.OCTANE_SDK_TELEMETRY&&(!result.telemetryAir||!result.telemetryLanded))throw Error('Wheel contact diagram did not reflect airborne and landed states');
    if(process.env.OCTANE_SDK_FX&&!await evalJs('__game.sdkFx.landings>0'))throw Error('Physical landing feedback missing');
    if(process.env.OCTANE_SDK_FX)console.log('Landing FX',await evalJs('__game.sdkFx'));
    await shot('sdk-puma-landing');
  }
  if((process.env.OCTANE_PUMA_DRIVE&&puma)||(process.env.OCTANE_F1_DRIVE&&!puma)){
    // A test-only analog driver. It reads the existing route and sends a
    // standard gamepad response each frame. No pose writes or game autopilot.
    await evalJs(`(()=>{
      (async()=>{
        const {createRaceConfig,configureCourse}=await import('/src/race/config.js');
        const {COURSES}=await import('/src/tracks/courses.mjs');
        const {buildTrackData}=await import('/src/tracks/track-data.js');
        const course=COURSES[${JSON.stringify(expected.get('track')||'lake')}],alpine=Boolean(course.snow),f1=${!puma};
        const config=createRaceConfig();configureCourse(config,course);
        const route=buildTrackData(course,config);
        const start=__game.fixedClock.time;
        let lastS=__game.player.s,initialBarriers=__game.barrierHitCount;
        const result=window.pumaDrive={distance:0,length:route.length,maxLat:0,minGround:4,
          maxSpeed:0,maxSlip:0,minFps:Infinity,samples:0,seconds:0,barriers:0,done:false,
          maxFlight:0,maxAirForce:0,landings:0,surfaces:{},xSamples:0,zSamples:0};
        let air=false,aeroButton=false;
        const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
          if(result.done)return [];
          const p=__game.player,t=__game.driverTelemetry;
          const progress=(p.s-lastS+route.length*1.5)%route.length-route.length*.5;
          result.distance+=progress;lastS=p.s;
          result.seconds=__game.fixedClock.time-start;
          result.maxLat=Math.max(result.maxLat,Math.abs(p.lat));
          result.minGround=Math.min(result.minGround,t.chassis.groundedWheelCount);
          result.maxSpeed=Math.max(result.maxSpeed,t.chassis.speedKmh);
          result.maxSlip=Math.max(result.maxSlip,Math.abs(t.chassis.sideslipAngleDeg));
          result.minFps=Math.min(result.minFps,p.fps);
          result.barriers=__game.barrierHitCount-initialBarriers;
          if(t.aerodynamics.activeMode==='X_MODE')result.xSamples++;
          else result.zSamples++;
          for(const wheel of t.wheels){
            if(wheel.isGrounded)result.surfaces[wheel.surfaceId]=(result.surfaces[wheel.surfaceId]||0)+1;
          }
          if(t.chassis.groundedWheelCount===0){
            air=true;
            result.maxFlight=Math.max(result.maxFlight,t.chassis.airborneTimeSec);
            result.maxAirForce=Math.max(result.maxAirForce,...t.wheels.map(w=>Math.abs(w.longitudinalForceN)+Math.abs(w.lateralForceN)+w.normalLoadN));
          }else if(air&&t.chassis.groundedWheelCount===4){result.landings++;air=false;}
          result.samples++;
          if(result.distance>=route.length||result.maxLat>(alpine?5:5.8)||result.seconds>(alpine?650:180)){
            result.done=true;
            result.eligible=__game.fixedClock.eligible;
            result.finalGround=t.chassis.groundedWheelCount;
            return [];
          }
          const speed=p.speed,look=6+speed*(alpine?.38:.43);
          const aim=route.pos[route.sToIdx(p.s+look)];
          const dx=aim.x-p.x,dz=aim.z-p.z,error=Math.atan2(-dx,-dz)-p.yaw;
          const steering=clamp(-Math.atan(2*(f1?3.6:2.6)*Math.sin(error)/Math.max(3,Math.hypot(dx,dz)))/(f1?.384:.5934)*(f1?1.3:alpine?2:1.35),-1,1);
          let target=f1?65:alpine?28:32;
          for(let n=0;n<15;n++){
            const curvature=Math.max(.0001,route.kAbs[(p.idx+n)%route.N]);
            target=Math.min(target,Math.sqrt((f1?10:alpine?1.8:5)/curvature+2*(f1?7:alpine?2:4)*n*route.ds));
          }
          const throttle=clamp((target-speed)*.22+.12,0,1),brake=clamp((speed-target)*.22,0,1);
          const desiredX=f1&&speed>30&&target>=55&&Math.abs(steering)<.05&&brake<.05;
          aeroButton=f1&&!aeroButton&&desiredX!==(t.aerodynamics.activeMode==='X_MODE');
          return [{connected:true,mapping:'standard',axes:[steering],
            buttons:Array.from({length:8},(_,i)=>({value:i===7?throttle:i===6?brake:i===0&&aeroButton?1:0}))}];
        }});
        __game.setTimeScale(alpine?4:3);
      })().catch(error=>{window.pumaDrive={done:true,error:String(error)};});
    })()`);
    const alpine=expected.get('track')==='alpine';
    const result=await waitJs('window.pumaDrive?.done&&window.pumaDrive',alpine?240000:150000,'full physical circuit');
    await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
    console.log(puma?'Puma Sport full circuit':'McLaren Sport full circuit',result);
    if(result.error||result.distance<result.length||result.maxLat>(alpine?5:5.8)||result.barriers!==0
      ||(alpine?result.finalGround<3||result.maxFlight>2||result.maxAirForce!==0||!result.surfaces.ice:result.minGround<3))
      throw Error('SDK Sport circuit failed');
    if(!puma&&(result.xSamples===0||result.zSamples===0))throw Error('McLaren full circuit missed X/Z usage');
    await shot(puma?'sdk-puma-full-circuit':'sdk-mclaren-full-circuit');
  }
  if(process.env.OCTANE_BODY){
    await evalJs(`(()=>{
      const state=__game.driverState;
      const position={...state.position,y:state.position.y+1.5};
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position,quaternion:state.quaternion,linearVelocity:{x:0,y:-7,z:0}});
    })()`);
    await waitJs('__game.driverTelemetry.chassis.groundedWheelCount===0',2500,'SDK airborne drop');
    await waitJs('__game.driverTelemetry.chassis.groundedWheelCount===4 && Math.abs(__game.driverState.linearVelocity.y)<.15',10000,'SDK body landing settles');
    const landed=await evalJs('__game.driverTelemetry.chassis');
    if(!Number.isFinite(landed.position.y)||landed.speedMps>2)throw Error('SDK body landing unstable');
    console.log('SDK body drop settled on physical road',landed.position.y,landed.speedMps);
    await shot('sdk-body-landing');
  }
  if(process.env.OCTANE_BARRIER){
    await evalJs(`(()=>{
      const state=__game.driverState,p=__game.player;
      const right={x:Math.cos(p.yaw),z:-Math.sin(p.yaw)};
      const offset=2-p.lat;
      const origin={x:state.position.x+right.x*offset,y:state.position.y+5,z:state.position.z+right.z*offset};
      const hit=__game.probeGround(origin,{x:0,y:-1,z:0},20);
      const yaw=Math.atan2(-right.x,-right.z);
      __game.setTimeScale(.5);
      return __game.resetSdkPose({position:hit.point,surfacePoint:hit.point,quaternion:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},
        linearVelocity:{x:right.x*12,y:0,z:right.z*12}});
    })()`);
    await waitJs('__game.barrierHitCount>0',7000,'SDK physical barrier impact');
    const hit=await evalJs('({speed:__game.driverTelemetry.chassis.speedMps,lat:__game.player.lat,count:__game.barrierHitCount})');
    if(hit.speed>=12||Math.abs(hit.lat)>=7.48)throw Error('SDK barrier did not stop car '+JSON.stringify(hit));
    console.log('SDK barrier impact',hit);
    await shot('sdk-barrier');
  }
  if(process.env.OCTANE_SWEEP&&!puma){
    await evalJs(`(()=>{
      const state=__game.driverState,p=__game.player,right={x:Math.cos(p.yaw),z:-Math.sin(p.yaw)};
      const offset=4.4-p.lat;
      const origin={x:state.position.x+right.x*offset,y:state.position.y+5,z:state.position.z+right.z*offset};
      const hit=__game.probeGround(origin,{x:0,y:-1,z:0},20);
      const yaw=Math.atan2(-right.x,-right.z);
      __game.setTimeScale(.1);
      __game.resetSdkPose({position:hit.point,surfacePoint:hit.point,quaternion:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},
        linearVelocity:{x:right.x*90,y:0,z:right.z*90}});
      const start=__game.fixedClock.time,probe=window.sweepProbe={contact:null,maxLat:0,minSpeed:90,done:false};
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        const contact=__game.barrierContact;
        if(contact&&(!probe.contact||contact.impactSpeed>probe.contact.impactSpeed))probe.contact=contact;
        probe.maxLat=Math.max(probe.maxLat,__game.player.lat);
        probe.minSpeed=Math.min(probe.minSpeed,__game.driverTelemetry.chassis.speedMps);
        probe.done=__game.fixedClock.time-start>.4;
        return [];
      }});
    })()`);
    const probe=await waitJs('window.sweepProbe?.done&&window.sweepProbe',8000,'high-speed swept barrier contact');
    await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
    console.log('McLaren high-speed swept barrier',probe);
    if(!probe.contact?.swept||probe.contact.impactSpeed<60||probe.maxLat>4.9||probe.minSpeed>=90||probe.contact.time<0||probe.contact.time>1)
      throw Error('High-speed barrier escaped '+JSON.stringify(probe));
    if(process.env.OCTANE_SDK_FX&&!await evalJs('__game.sdkFx.barrierImpacts>0'))throw Error('Physical barrier FX missing');
    if(process.env.OCTANE_SDK_FX)console.log('Barrier FX',await evalJs('__game.sdkFx'));
  }
  if(process.env.OCTANE_MIXED&&!solo){
    if(!await evalJs('__game.ai.length==='+ (expectedGrid-1) +'&&!__game.settings.items'))throw Error('SDK mixed grid or item rules missing');
    const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
    const {buildTrackData}=await import('../src/tracks/track-data.js');
    const {DIMENSIONS}=await import('../src/vehicles/catalog.js');
    const {Quaternion,Vector3}=await import('../three.module.js');
    const config=createRaceConfig();configureCourse(config,COURSES[selection[0]]);
    const route=buildTrackData(COURSES[selection[0]],config);
    const rival=await evalJs('__game.ai.at(-1)');
    const index=route.sToIdx(rival.s),distance=(DIMENSIONS[rival.kind][0]+DIMENSIONS[selection[1]][0])/2+.12;
    const p=new Vector3(rival.px,route.pos[index].y,rival.pz).addScaledVector(route.tan[index],-distance);
    const ground=await evalJs(`__game.probeGround(${JSON.stringify({x:p.x,y:p.y+5,z:p.z})},{x:0,y:-1,z:0},10)`);
    const q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3().copy(ground.normal))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),route.yaw[index]));
    const spawn={position:p,surfacePoint:ground.point,quaternion:{x:q.x,y:q.y,z:q.z,w:q.w},
      linearVelocity:route.tan[index].clone().multiplyScalar(35)};
    await evalJs(`(()=>{
      __game.setTimeScale(.25);__game.resetSdkPose(${JSON.stringify(spawn)});
      const start=__game.fixedClock.time,probe=window.mixedProbe={contact:null,count:0,done:false};
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        const contact=__game.mixedContact;
        if(contact&&(!probe.contact||contact.impactSpeed>probe.contact.impactSpeed))probe.contact=contact;
        probe.count=__game.mixedContactCount;
        probe.done=__game.fixedClock.time-start>.6;
        return [];
      }});
    })()`);
    const probe=await waitJs('window.mixedProbe?.done&&window.mixedProbe',8000,'SDK and Arcade bilateral impact');
    await evalJs('delete navigator.getGamepads;__game.setTimeScale(1)');
    const hit=probe.contact;
    console.log('Actual mixed contact',probe);
    if(!hit||hit.impactSpeed<=2)throw Error('Mixed collision not detected '+JSON.stringify(probe));
    const change=(after,before)=>Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z);
    if(change(hit.afterA,hit.beforeA)<.05||change(hit.afterB,hit.beforeB)<.05)throw Error('Mixed impact did not affect both cars');
    await shot('sdk-mixed-contact');
  }
  if(process.env.OCTANE_RESCUE&&puma&&solo){
    const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
    const {buildTrackData}=await import('../src/tracks/track-data.js');
    const {Quaternion,Vector3}=await import('../three.module.js');
    const config=createRaceConfig();configureCourse(config,COURSES[selection[0]]);
    const route=buildTrackData(COURSES[selection[0]],config);
    const before=await evalJs('({safe:__game.rescue.safeS,lap:__game.player.lap,mask:__game.player.sectorsMask})');
    const index=route.sToIdx(before.safe+40),p=route.pos[index];
    const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),route.yaw[index])
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI));
    const spawn={position:{x:p.x,y:p.y+1.5,z:p.z},quaternion:{x:q.x,y:q.y,z:q.z,w:q.w}};
    await evalJs(`(()=>{
      __game.setTimeScale(1);__game.resetSdkPose(${JSON.stringify(spawn)});
      const probe=window.rescueProbe={startedAt:null,done:false};
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        const r=__game.rescue;
        if(r.waiting&&probe.startedAt===null){probe.startedAt=__game.time;probe.reason=r.reason;probe.safe=r.safeS;}
        if(r.count===1&&!probe.done){
          probe.done=true;probe.completedAt=__game.time;
          probe.after={s:__game.player.s,lap:__game.player.lap,mask:__game.player.sectorsMask,
            speed:__game.driverTelemetry.chassis.speedMps,grounded:__game.driverTelemetry.chassis.groundedWheelCount};
        }
        return [];
      }});
    })()`);
    const probe=await waitJs('window.rescueProbe?.done&&window.rescueProbe',12000,'persistent rollover rescue');
    await evalJs('delete navigator.getGamepads');
    console.log('Puma automatic rescue',probe);
    const delay=probe.completedAt-probe.startedAt;
    if(probe.reason!=='rollover'||Math.abs(delay-1.5)>.06||Math.abs(probe.after.s-before.safe)>.5
      ||probe.after.lap!==before.lap||probe.after.mask!==before.mask||probe.after.speed>.5||probe.after.grounded<3)
      throw Error('Rescue did not return safely without progress advance');
    await waitJs('__game.rescue.cooldown===0',3000,'rescue cooldown');
    await key('keyDown','Backspace','Backspace',8);await key('keyUp','Backspace','Backspace',8);
    await waitJs("__game.rescue.waiting&&__game.rescue.reason==='manual'",2000,'manual rescue');
    await waitJs('__game.rescue.count===2&&!__game.rescue.waiting',3500,'manual rescue complete');
    console.log('Manual SDK rescue and cooldown passed');
  }
  if(process.env.OCTANE_SDK_AUTOPILOT&&solo){
    const alpine=selection[0]==='alpine';
    await evalJs(`(()=>{
      const length=__game.trackLength(),start=__game.fixedClock.time;
      let lastS=__game.player.s;
      const result=window.autoDrive={length,distance:0,maxLat:0,maxSpeed:0,minFps:Infinity,
        barriers:0,rescues:0,maxBrake:0,maxThrottle:0,maxSteer:0,seconds:0,done:false};
      __game.autopilot(true);
      __game.setTimeScale(${alpine?4:3});
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
        if(result.done)return [];
        const p=__game.player,t=__game.driverTelemetry;
        result.distance+=(p.s-lastS+length*1.5)%length-length*.5;lastS=p.s;
        result.seconds=__game.fixedClock.time-start;
        result.maxLat=Math.max(result.maxLat,Math.abs(p.lat));
        result.maxSpeed=Math.max(result.maxSpeed,t.chassis.speedKmh);
        result.minFps=Math.min(result.minFps,p.fps);
        result.barriers=__game.barrierHitCount;
        result.rescues=__game.rescue.count;
        result.maxBrake=Math.max(result.maxBrake,t.input.brake);
        result.maxThrottle=Math.max(result.maxThrottle,t.input.throttle);
        result.maxSteer=Math.max(result.maxSteer,Math.abs(t.input.steering));
        if(result.distance>=length||result.seconds>${alpine?650:180}||result.rescues>0||result.maxLat>${alpine?5:5.8}){
          result.done=true;result.eligible=__game.fixedClock.eligible;
        }
        return [];
      }});
    })()`);
    const result=await waitJs('window.autoDrive?.done&&window.autoDrive',alpine?240000:150000,'production SDK autopilot circuit');
    await evalJs('delete navigator.getGamepads;__game.autopilot(false);__game.setTimeScale(1)');
    console.log('Production SDK autopilot circuit',result);
    if(result.distance<result.length||result.barriers!==0||result.rescues!==0||result.maxThrottle<.5||result.maxBrake<.05||result.maxSteer<.05)
      throw Error('Production SDK autopilot could not complete route');
    await shot('sdk-autopilot-complete');
  }
  if(process.env.OCTANE_SDK_ITEMS&&!solo){
    await evalJs('__game.autopilot(true);__game.setTimeScale(3)');
    for(const [keyName,code,vk] of [['f','KeyF',70],['e','KeyE',69]]){
      await key('keyDown',keyName,code,vk);await key('keyUp',keyName,code,vk);
    }
    await waitJs('__game.time>15',30000,'SDK mixed rivals have time to use items');
    const noItems="!__game.settings.items && __game.player.item.uses===0 && __game.player.item.hits===0"
      +" && __game.player.item.eggs===0 && __game.player.special.uses===0 && __game.player.special.hits===0"
      +" && __game.ai.every(p=>p.uses===0&&p.itemHits===0&&p.special.uses===0&&p.special.hits===0)"
      +" && document.getElementById('itemHud').classList.contains('hidden')";
    if(!await evalJs(noItems))throw Error('SDK race allowed an item or special');
    await evalJs('__game.setTimeScale(1);__game.restart()');
    await waitJs("__game.mode==='racing'",15000,'SDK item restart');
    if(!await evalJs(noItems))throw Error('SDK items unlocked on restart');
    await key('keyDown','p','KeyP',80);await key('keyUp','p','KeyP',80);
    await waitJs("__game.mode==='paused'",3000,'SDK pause before garage');
    await key('keyDown','g','KeyG',71);await key('keyUp','g','KeyG',71);
    await waitJs("window.__game?.ready&&__game.mode==='menu'&&"+loaded,30000,'return to SDK garage');
    await evalJs("__game.select('f1')");
    await waitJs("__game.engine==='arcade'&&document.getElementById('useItems').checked&&!document.getElementById('useItems').disabled",5000,'Arcade item preference restored after SDK race');
    console.log('SDK item lock on player and all rivals, restart and garage preference passed');
  }
  if(process.env.OCTANE_SDK_RACE){
    if(!await evalJs("(()=>{const before=JSON.stringify(__game.driverState);return __game.warp(.99)===false&&JSON.stringify(__game.driverState)===before})()"))
      throw Error('SDK legacy warp altered driver pose');
    const alpine=selection[0]==='alpine';
    await evalJs('__game.autopilot(true);__game.setTimeScale('+(alpine?4:3)+')');
    if(process.env.OCTANE_PROGRESS_RESCUE){
      await waitJs('__game.player.sectorsMask>=3',90000,'first legal SDK checkpoint');
      await evalJs('__game.autopilot(false);__game.setTimeScale(1)');
      const approach=await evalJs('__game.rescue.safeS');
      const {createRaceConfig,configureCourse}=await import('../src/race/config.js');
      const {buildTrackData}=await import('../src/tracks/track-data.js');
      const {Quaternion,Vector3}=await import('../three.module.js');
      const config=createRaceConfig();configureCourse(config,COURSES[selection[0]]);
      const route=buildTrackData(COURSES[selection[0]],config),index=route.sToIdx(approach+40),p=route.pos[index];
      const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),route.yaw[index])
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI));
      const spawn={position:{x:p.x,y:p.y+1.5,z:p.z},quaternion:{x:q.x,y:q.y,z:q.z,w:q.w}};
      const before=await evalJs("(()=>{const result={safe:__game.rescue.safeS,lap:__game.player.lap,mask:__game.player.sectorsMask,raceS:__game.player.raceS,time:__game.time};__game.resetSdkPose("+JSON.stringify(spawn)+");return result;})()");
      await waitJs('__game.rescue.count===1&&!__game.rescue.waiting',15000,'rescue after a legal checkpoint');
      const after=await evalJs('({s:__game.player.s,lap:__game.player.lap,mask:__game.player.sectorsMask,raceS:__game.player.raceS,time:__game.time})');
      console.log('Checkpoint rescue',before,after);
      if(after.mask!==before.mask||after.lap!==before.lap||Math.abs(after.s-before.safe)>.5||after.raceS>before.raceS+.5||after.time-before.time<2.5)
        throw Error('Rescue changed checkpoint or advanced ranking');
      await evalJs('__game.autopilot(true);__game.setTimeScale('+(alpine?4:3)+')');
    }
    if(process.env.OCTANE_INVALID_BEST){
      await waitJs('__game.time>5',10000,'driving before deliberate stall');
      await evalJs('(()=>{const end=performance.now()+350;while(performance.now()<end){}})()');
      await waitJs('__game.fixedClock.eligible===false',2500,'race result invalidated');
    }
    await waitJs("__game.mode==='finished'",alpine?240000:150000,'official SDK race finish');
    await waitJs("!document.getElementById('results').classList.contains('hidden')",5000,'SDK results visible');
    const result=await evalJs("({lap:__game.player.lap,lapTimes:__game.player.lapTimes,best:__game.player.best,total:__game.player.totalTime,time:__game.time,rank:__game.rank,clock:__game.fixedClock,summary:document.getElementById('resultsummary').textContent,rescues:__game.rescue.count})");
    console.log('Official SDK race result',result);
    if(result.lap!==Number(expected.get('laps')||1)||result.lapTimes.length!==result.lap||result.total!==result.time
      ||result.total!==result.clock.raceTime||result.rank<1||result.rank>(solo?1:11))throw Error('SDK official lap or result mismatch');
    if(process.env.OCTANE_INVALID_BEST){
      if(result.clock.eligible||result.best!==0||!result.summary.includes('best lap unavailable'))throw Error('Stalled SDK race recorded best lap');
    }else if(!result.clock.eligible||result.best!==Math.min(...result.lapTimes))throw Error('Valid SDK race did not record best lap');
    await sleep(300);
    if(await evalJs('__game.time')!==result.total)throw Error('Finished SDK race timer advanced');
    await shot('sdk-official-results');
  }
  const errors=[...(await evalJs('__game.errors')||[]),...exceptions,...consoleErrs.filter(e=>!e.includes('favicon'))];
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('SDK smoke: physical road contact, launch, pause, reverse, severe stall and restart passed.'+(process.env.OCTANE_SDK_RACE?' Official race completed.':' No completed race.'));
  process.exit(0);
}
for(const mode of ['paused','racing']){
  await key('keyDown','p','KeyP',80);
  await key('keyUp','p','KeyP',80);
  await waitJs(`__game.mode==='${mode}'`,2500,'toggle pause to '+mode);
}

if(process.env.OCTANE_INPUT){
  await evalJs(`(() => {
    __game.autopilot(false);
    window.testPads=[{connected:true,mapping:'standard',axes:[.25],
      buttons:Array.from({length:8},(_,i)=>({value:i===7?.6:0}))}];
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.testPads});
  })()`);
  await waitJs('__game.driverTelemetry.input.throttle===.6 && __game.driverTelemetry.input.steering===.25 && __game.speed>1',5000,'analog gamepad input');
  await evalJs('window.testPads=[]');
  await waitJs('__game.driverTelemetry.input.throttle===0 && __game.driverTelemetry.input.steering===0',2000,'gamepad disconnect');
  await key('keyDown','w','KeyW',87);
  await waitJs('__game.driverTelemetry.input.throttle===1',2000,'keyboard throttle');
  await evalJs("window.dispatchEvent(new Event('blur'))");
  await waitJs('__game.driverTelemetry.input.throttle===0',2000,'blur clears throttle');
  await key('keyUp','w','KeyW',87);
  await evalJs("window.dispatchEvent(new Event('focus'));delete navigator.getGamepads;delete window.testPads");
  await key('keyDown','w','KeyW',87);
  await waitJs('__game.driverTelemetry.input.throttle===1',2000,'keyboard restored after focus');
  await key('keyUp','w','KeyW',87);
  await evalJs('__game.restart()');
  await waitJs("__game.mode==='racing'",15000,'restart after input test');
  console.log('Analog gamepad, disconnect, keyboard and focus loss passed');
}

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

// Measure the actual driver rig, including a held pull and the return
// after a quick drift tap. Positions here are in cockpit millimetres.
const handPosition=`(() => {
  const car=__game.frontWheels[0].parent.parent;
  const part=name=>car.getObjectByName(name);
  const brake=part('Puma handbrake'),wheel=part('Puma steering wheel');
  const right=part('Right glove').position,left=part('Left glove').position;
  const offset=(hand,x)=>hand.clone().applyMatrix4(wheel.matrix.clone().invert()).distanceTo(hand.clone().set(x,0,0));
  return {pull:brake.rotation.x,brakeGap:right.distanceTo(right.clone().set(0,407,36).applyMatrix4(brake.matrix)),
    leftGap:offset(left,-157),rightGap:offset(right,157)};
})()`;
if(puma){
  await key('keyDown',' ','Space',32);
  await waitJs(`(${handPosition}).pull>.19`,3000,'handbrake held');
  const pose=await evalJs(handPosition);
  if(pose.brakeGap>1 || pose.leftGap>1 || pose.rightGap<100)throw Error('Handbrake grip '+JSON.stringify(pose));
  await key('keyUp',' ','Space',32);
  await waitJs(`(${handPosition}).rightGap<1 && (${handPosition}).pull===0`,3000,'release handbrake');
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
    if(puma){
      const pose=await evalJs(handPosition);
      if(pose.pull<=0 || pose.leftGap>1 || pose.brakeGap>1)throw Error('No drift pull '+JSON.stringify(pose));
    }
    await shot('drift-cockpit');
  }
  await sendKey('keyUp','d');
  await sendKey('keyDown','a');
  await waitJs('Math.abs(__game.player.drift)<.06',3000,'countersteer');
  await sendKey('keyUp','a');
  await sendKey('keyUp','w');
  if(puma)await waitJs(`(${handPosition}).rightGap<1`,3000,'glove returned to wheel');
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
if (!await evalJs(`(() => {
  const state=__game.driverState, telemetry=__game.driverTelemetry, p=__game.player;
  return Object.isFrozen(state) && Object.isFrozen(state.wheels)
    && state.position.x===p.x && state.position.y===p.y && state.position.z===p.z
    && telemetry.speedMps===p.speed && Number.isFinite(state.linearVelocity.z);
})()`)) throw Error('Arcade driver snapshot is missing or out of sync');
if(puma){
  await waitJs(`[-.26,-.32,-.38,-.44,-.50].some(y=>
    __game.pick(0,y)[0]?.name==='Puma instruments')`,3000,'visible Puma display');
}else if(solo){
  await waitJs(mclarenDisplay,3000,'visible steering wheel');
}
await shot('3-race-cockpit');
if(await evalJs("document.querySelector('#speedo').offsetWidth"))throw Error('Duplicate instruments in cockpit');
const mirrorDefault = !expected.has('lowfx');
await waitJs('__game.mirror===' + mirrorDefault, 3000, 'initial mirror visibility');
for (const visible of [!mirrorDefault, mirrorDefault]) {
  await key('keyDown', 'v', 'KeyV', 86);
  await key('keyUp', 'v', 'KeyV', 86);
  await waitJs('__game.mirror===' + visible, 3000, 'toggle rear-view mirror');
  if(await evalJs("['mclaren','puma','skoda','polo'].includes(__game.vehicleArt)")){
    await waitJs(`(()=>{
      let live=false;
      __game.vehicleGroup.traverse(o=>{if(o.material?.map?.isRenderTargetTexture)live=true;});
      return live===${visible};
    })()`,3000,'side mirrors follow the live rear-view toggle');
  }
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
await checkInstruments();
await shot('4-race-chase');
if (await evalJs('__game.mirror')) throw new Error('Mirror must hide in chase view');
if(puma || await evalJs("__game.vehicle.kind==='mclaren'")){
  const gap=`(() => {
    const {cam,mesh}=__game.camInfo();
    return Math.hypot(cam[0]-mesh[0],cam[2]-mesh[2]);
  })()`;
  const normal=await evalJs(gap);
  await cycleCamera('close');
  await checkInstruments();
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
await waitJs('__game.lap >= 1', selection[0]==='alpine'?270000:150000, 'lap >= 1');
if((solo||puma||process.env.OCTANE_MCLAREN) && await evalJs('__game.vehicleArt')!==selection[1]) throw new Error('Car art disappeared in race');
console.log('   lap done. rank =', await evalJs('__game.rank'), 'time =', await evalJs('__game.time'));
await shot('6-after-lap1');

const ai = await evalJs('__game.ai');
console.log('   AI state:', JSON.stringify(ai));
if(solo){
  if(ai.length||await evalJs('__game.rank!==1'))throw Error('Unexpected rival in solo run');
}else{
  if(ai.length!==expectedGrid-1 || new Set([selection[1],...ai.map(a=>a.kind)]).size!==expectedGrid)throw Error('Expected a unique configured '+expectedGrid+'-car grid');
  if(process.env.OCTANE_MCLAREN&&!ai.some(a=>a.kind==='f1'))throw Error('Original F1 missing from McLaren race');

  const aiMoving = ai.filter((a) => a.speed > 5).length;
  if (aiMoving < Math.min(6,expectedGrid-1)) throw new Error('AI cars not moving: ' + JSON.stringify(ai));
}

const gameErrors = [];
if (process.env.OCTANE_FULL_RACE) {
  await evalJs('__game.setTimeScale(4)');
  await waitJs("__game.mode==='finished'", 240000, 'race finish');
  await waitJs("!document.querySelector('#results').classList.contains('hidden')", 6000, 'results');
  await waitJs(`__game.lap===__game.settings.laps && document.querySelectorAll('#resultstable tr').length===${expectedGrid+1}`, 2000, 'configured laps and finish rows');
  const result=await evalJs(`[document.querySelector('#resultsummary').textContent,document.querySelector('#resultstable tr.me td').textContent,__game.rank]`);
  if(result[1]!=='P'+result[2]||!result[0].startsWith(solo?'Solo run ':'You finished '+result[1]+' of '+expectedGrid+' '))throw Error('Inconsistent result '+result);
  console.log(result[0]);
  await shot('7-results');
  for(const [width,height] of [[1366,768],[844,390],[390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
    await checkPicture();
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
  if(solo||puma)await waitJs(`__game.vehicleArt==='${selection[1]}'`,55000,'reload car model');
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
