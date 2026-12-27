// Headless Chrome CDP smoke test for Octane GP
import { readLaunchOptions, configuredGridSize } from '../src/race/launch-options.mjs';
import { DIMENSIONS } from '../src/vehicles/catalog.js';
import {VEHICLE_ASSETS} from '../assets/vehicles/catalog.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PORT = Number(process.env.OCTANE_DEBUG_PORT || 9333);
const TARGET = process.env.OCTANE_URL || 'http://127.0.0.1:8123/index.html?lowfx=1';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const output=process.env.OCTANE_SHOT_DIR||'/tmp';
const PROFILE = '/tmp/f1gp-cdp-profile-' + Date.now();

const chrome = spawn(CHROME, [
  '--headless=new','--mute-audio',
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
  const r = await send('Runtime.evaluate', { expression, awaitPromise:true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) {
    const d = r.result.exceptionDetails;
    exceptions.push('eval[' + expression + ']: ' + ((d.exception && d.exception.description) || d.text));
  }
  return r.result && r.result.result ? r.result.result.value : undefined;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${output}/f1gp-${name}.png`, Buffer.from(r.result.data, 'base64'));
  console.log('  screenshot -> '+output+'/f1gp-' + name + '.png');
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


// Measure indexed geometry in metres, independent of the showroom spin.
// Ignore shadows, mirrors and aerials when comparing body dimensions.
async function measureCar(){
  const T=await import('three');
  const group=__game.vehicleGroup,puma=__game.vehicle.kind==='puma',fabia=__game.vehicle.kind==='skoda',poloRoad=__game.vehicle.kind==='polo2009';
  group.updateWorldMatrix(true,true);
  const local=group.parent.matrixWorld.clone().invert();
  const bounds=new T.Box3(),m=new T.Matrix4(),point=new T.Vector3();
  group.traverseVisible(mesh=>{
    if(!mesh.isMesh || !mesh.material.depthWrite || ['Side mirror','Antenna'].includes(mesh.name))return;
    // The road Polo's body measurement excludes its detachable side mirrors and
    // a legacy donor brake-disc mesh at the origin (not part of the wheel envelope).
    if(poloRoad&&['Polo side mirror glass','Polo batched Steel disc'].includes(mesh.name))return;
    const {attributes,index}=mesh.geometry;
    for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(n,m);
        m.premultiply(mesh.matrixWorld);
      }else m.copy(mesh.matrixWorld);
      m.premultiply(local);
      for(let i=0;i<(index?.count??attributes.position.count);i++){
        point.fromBufferAttribute(attributes.position,index?index.getX(i):i).applyMatrix4(m);
        // The Puma's mirror housings share the livery mesh with the doors.
        if(puma && point.y>.8 && point.y<1.04 &&
           point.z>-.94 && point.z<-.65 && Math.abs(point.x)>.86)continue;
        // The Polo's mirror housings share the paint mesh with the body.
        if(poloRoad&&mesh.material.name==='Polo China 2009 OEM silver metallic'&&point.y>.82&&point.y<1.1&&point.z>-.85&&point.z<-.42&&Math.abs(point.x)>.825)continue;
        // The Fabia aerial is in the black trim mesh.
        if(fabia&&mesh.material.name==='mat_9'&&point.y>1.43)continue;
        bounds.expandByPoint(point);
      }
    }
  });
  const {x,z}=bounds.getSize(point);
  // Factory height is measured above the road plane; ground penetration is checked separately.
  return [z,x,bounds.max.y,bounds.min.y];
}

const garage=new URL(TARGET);
garage.searchParams.set('full','1');
garage.searchParams.set('demo','0');
await send('Page.navigate',{url:garage.href});
await waitJs("window.__game?.ready && __game.vehicleOptions.includes('f1')",30000,'full garage');
const kinds=await evalJs('__game.vehicleOptions');
const expectedKinds=Object.keys(VEHICLE_ASSETS);
if(kinds.length!==expectedKinds.length||!expectedKinds.every(k=>kinds.includes(k)))throw Error('Missing garage cars');
for(const kind of kinds){
  if(!await evalJs(`__game.select('${kind}') && document.querySelector('#loading').classList.contains('hidden')`))
    throw Error('Garage blocked on '+kind);
  await waitJs("!document.querySelector('#carStage').hasAttribute('aria-busy')",25000,'preview '+kind);
  const actual=await evalJs('('+measureCar.toString()+')()');
  const target=DIMENSIONS[kind].slice(0,3);
  if(!actual || Math.abs(actual[3])>.01 || target.some((v,i)=>Math.abs(actual[i]-v)>.01))
    throw Error(kind+' geometry '+actual+' expected '+target);
  console.log(kind,'size and ground contact OK',actual.map(n=>n.toFixed(3)));
}
if(await evalJs("performance.getEntriesByType('resource').some(e=>e.name.endsWith('.glb') && !e.name.endsWith('-garage.glb') && !e.name.endsWith('/assets/vehicle-previews/polo2009.glb'))"))
  throw Error('Race art downloaded during selection');

const paintChoices={};
for (const kind of ['pelican','comet','manta','f1','ferrari','mazda6','golf','van','truck','duck']) {
  const url=new URL(TARGET);url.searchParams.set('demo','0');url.searchParams.set('full','1');
  await send('Page.navigate',{url:url.href});
  await waitJs("window.__game?.ready && __game.mode==='menu'",25000,'garage');
  if(!await evalJs(`__game.select('${kind}')`))throw Error('Selection failed: '+kind);
  await waitJs("!document.querySelector('#carStage').hasAttribute('aria-busy')",25000,'preview '+kind);
  const current=await evalJs('__game.vehicle.color');
  if(kind==='mazda6' && (current!==0xa6aaad || !await evalJs('document.querySelector("#paintColor").disabled')))
    throw Error('Expected fixed Cloud Silver Metallic');
  const requested=(current+0x487115)&0xffffff;
  paintChoices[kind]=kind==='mazda6'?current:requested;
  await evalJs(`(()=>{
    const input=document.getElementById('paintColor');
    input.value='#${requested.toString(16).padStart(6,'0')}';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  })()`);
  await sleep(600);await shot('garage-'+kind);
  await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await new Promise(r=>setTimeout(r,100));await key('keyDown','Enter','Enter',13);await key('keyUp','Enter','Enter',13);
  await waitJs("__game.mode === 'racing'",16000,'racing '+kind);
  const v=await evalJs('__game.vehicle');
  if(v?.kind!==kind)throw Error('Wrong class: '+JSON.stringify(v));
  const grid=[v,...await evalJs('__game.ai')];
  const expectedGrid=configuredGridSize(readLaunchOptions(url.search));
  if(grid.length!==expectedGrid || new Set(grid.map(car=>car.kind)).size!==expectedGrid)throw Error('Incomplete or duplicate grid');
  for(const car of grid)if(car.kind in paintChoices && car.color!==paintChoices[car.kind])
    throw Error('Paint not retained for '+car.kind);
  await shot('cockpit-'+kind);
  const blocked=await evalJs(`(() => {
    const a=__game.camInfo().mesh;
    return [-.4,-.25,.20,.4].map(x=>__game.pick(x,.105)[0]).filter(h=>h && Math.hypot(h.pt[0]-a[0],h.pt[2]-a[2]) < 3 && h.geo!=='PlaneGeometry').length;
  })()`);
  if(blocked>0)throw Error('Driving sightline blocked: '+kind+' '+blocked);
  console.log(kind,v, 'center-view obstruction samples:',blocked);
  if(kind==='mazda6'){
    const gaps=await evalJs('('+checkMazdaGrips.toString()+')()');
    if(!Array.isArray(gaps)||gaps.length!==2)throw Error('Mazda6 control check failed '+JSON.stringify(exceptions));
    console.log('Mazda6 glove clearance in mm (rim, brake)',gaps);
  }
}
console.log('errors',exceptions,consoleErrs);
process.exit(exceptions.length+consoleErrs.length ? 1 : 0);

// Run the player rig separately so these poses cannot change the race.
async function checkMazdaGrips(){
  const {createVehicleCatalog}=await import('./src/vehicles/catalog.js');
  const {makeCar}=await import('./src/vehicles/car-factory.js');
  const car=makeCar(null,createVehicleCatalog(),0,'mazda6',{player:true});
  const {fitMazda}=await import('./src/vehicles/mazda-art.js');
  await fitMazda(car,1);
  const find=name=>car.group.getObjectByName('Mazda6 '+name);
  const tach=find('tachometer needle'),speed=find('speedometer needle');
  if(!tach||!speed)throw Error('Missing Mazda6 moving instruments');
  for(const [rpm,kph] of [[850,0],[6000,95],[4200,110],[1200,20]]){
    car.paintInstruments(kph/3.6,0,2,[],0,null,rpm);
    const expectedRpm=-(Math.PI*.75+1.5*Math.PI*rpm/8000);
    const expectedSpeed=-(Math.PI*.75+1.5*Math.PI*kph/240);
    if(Math.abs(tach.rotation.z-expectedRpm)>.00001||Math.abs(speed.rotation.z-expectedSpeed)>.00001)
      throw Error('Mazda6 needle did not track RPM/speed');
  }
  const hand=find('right grip'),wheel=find('steering wheel');
  const stick=find('5AT selector'),brake=find('parking brake');
  if(!wheel.getObjectByName('SteeringBlack')||!wheel.getObjectByName('SteeringChrome'))
    throw Error('Imported wheel must move with the driver');
  const point=hand.position.clone(),matrix=hand.matrix.clone();
  const closest=[Infinity,Infinity];
  // Signed distances to the rim, knob envelope and rounded brake handle.
  function sample(){
    car.group.updateMatrixWorld(true);
    const inverse=[wheel,brake].map(part=>part.matrixWorld.clone().invert());
    hand.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(let j=0;j<2;j++){
        matrix.multiplyMatrices(inverse[j],mesh.matrixWorld);
        for(let i=0;i<mesh.geometry.attributes.position.count;i++){
          const {x,y,z}=mesh.getVertexPosition(i,point).applyMatrix4(matrix);
          const d=j===0?Math.hypot(Math.hypot(x,y)-.173,z)-.019
            :Math.hypot(Math.max(0,Math.abs(x)-.0005),Math.max(0,Math.abs(y)-.0025),
              Math.max(0,Math.abs(z+.232)-.0605))-.019;
          closest[j]=Math.min(closest[j],d);
        }
      }
    });
  }
  for(const angle of [-7.98,0,7.98]){
    car.resetHands();
    for(let frame=0;frame<66;frame++){
      car.turnWheel(angle,0,frame>0&&frame<32,1/120,{gear:1});
      sample();
      if(frame===30&&brake.rotation.x<.59)throw Error('Parking brake did not lift');
    }
    if(brake.rotation.x>.22)throw Error('Parking brake did not release');
    car.turnWheel(angle,0,false,1/120,{gear:1});
    const drive=stick.position.z;
    for(const gear of [2,3,4,5,1]){
      car.turnWheel(angle,0,false,1/120,{gear,isShifting:true,pendingGear:gear});
      if(stick.position.z!==drive)throw Error('AT selector must remain in D');
      sample();
    }
    car.turnWheel(angle,0,false,1/120,{gear:-1});
    if(stick.position.z>=drive)throw Error('AT reverse not selected');
    car.turnWheel(angle,0,false,1/120,{gear:0});
    if(stick.position.z>=drive)throw Error('AT neutral not selected');
    car.turnWheel(angle,0,false,1/120,{gear:1});
    if(stick.position.z!==drive)throw Error('AT did not return to D');
  }
  if(!closest.every(d=>d>=0&&d<.002))throw Error('Mazda6 grip clearance in metres '+closest);
  return closest.map(d=>d*1000);
}
