import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrivingControls, sampleDrivingInput, createSimcadeInputFilter } from '../src/race/driving-controls.mjs';

const gamepad = (steering, throttle, brake, handbrake) => ({
  connected: true, mapping: 'standard', axes: [steering],
  buttons: Array.from({ length: 8 }, (_, i) => ({ value: ({ 0: handbrake, 6: brake, 7: throttle })[i] ?? 0 }))
});

test('keyboard mapping is preserved and analog gamepad values are retained', () => {
  assert.deepEqual(sampleDrivingInput({ KeyW: true, ArrowLeft: true, Space: true }), {
    throttle: 1, brake: 0, steering: -1, handbrake: 1
  });
  const pad = gamepad(0.37, 0.6, 0.2, 0.4);
  assert.deepEqual(sampleDrivingInput({}, pad), { throttle: 0.6, brake: 0.2, steering: 0.37, handbrake: 0.4 });
  assert.deepEqual(sampleDrivingInput({ KeyW: true, KeyS: true, KeyA: true, KeyD: true }, pad), {
    throttle: 1, brake: 1, steering: 0, handbrake: 0.4
  });
});

test('disconnect and focus loss clear controls and the gamepad handbrake edge', () => {
  const keys = {};
  let pads = [gamepad(-0.3, 0.7, 0, 1)];
  const controls = createDrivingControls(keys, () => pads);
  assert.equal(controls.sample().gamepadHandbrakePressed, true);
  assert.equal(controls.sample().gamepadHandbrakePressed, false);
  pads = [];
  assert.deepEqual(controls.sample().input, { throttle: 0, brake: 0, steering: 0, handbrake: 0 });
  keys.KeyW = true;
  assert.equal(controls.sample().input.throttle, 1);
  controls.setActive(false);
  pads = [gamepad(0, 1, 0, 1)];
  assert.equal(controls.sample().input.throttle, 0);
  assert.equal(keys.KeyW, false);
  pads = [];
  controls.setActive(true);
  assert.equal(controls.sample().input.throttle, 0);
});

test('gamepad permission failure leaves keyboard controls usable', () => {
  const controls = createDrivingControls({ KeyW: true }, () => { throw Error('Gamepad permission denied'); });
  assert.equal(controls.sample().input.throttle, 1);
});

test('Puma keyboard steering limits at speed and centers quickly while analog values remain exact',()=>{
  const filter=createSimcadeInputFilter('puma'),keys={steering:'keyboard',throttle:'keyboard'};
  const input={steering:1,throttle:1,brake:0,handbrake:0};
  let result;
  for(let i=0;i<60;i++)result=filter.update(input,1/120,{speedMps:25,sources:keys});
  assert.ok(result.steering>.33&&result.steering<.35);
  assert.ok(result.throttle>.99);
  for(let i=0;i<18;i++)result=filter.update({...input,steering:0},1/120,{speedMps:25,sources:keys});
  assert.ok(Math.abs(result.steering)<.02);
  for(let i=0;i<24;i++)result=filter.update(input,1/120,{speedMps:25,sideslipDeg:12,sources:keys});
  assert.ok(result.steering>.98);
  result=filter.update({...input,steering:-.37,throttle:.62},1/120,{speedMps:25,sources:{steering:'gamepad',throttle:'gamepad'}});
  assert.equal(result.steering,-.37);
  assert.equal(result.throttle,.62);
  result=filter.update({...input,steering:0,throttle:0},1/120,{speedMps:25,sources:keys,revision:1});
  assert.equal(result.steering,0);
  assert.equal(result.throttle,0);
});

test('Puma low grip countersteer is proportional for small slides and full for a large slide',()=>{
  const filter=createSimcadeInputFilter('puma'),sources={steering:'keyboard',throttle:'keyboard'};
  const input={steering:1,throttle:0,brake:0,handbrake:0};
  let result;
  for(let i=0;i<60;i++)result=filter.update(input,1/120,{speedMps:16,sideslipDeg:8,sources,lowGrip:true});
  assert.ok(result.steering>.19&&result.steering<=.2);
  for(let i=0;i<60;i++)result=filter.update(input,1/120,{speedMps:16,sideslipDeg:45,sources,lowGrip:true});
  assert.ok(result.steering>.99);
  result=filter.update({...input,steering:.8},1/120,{speedMps:16,sideslipDeg:8,lowGrip:true,sources:{steering:'gamepad',throttle:'keyboard'}});
  assert.equal(result.steering,.8);
});

test('McLaren high-speed keyboard steering is small while analog demand remains direct',()=>{
  const filter=createSimcadeInputFilter('mclaren'),sources={steering:'keyboard',throttle:'keyboard'};
  const input={steering:1,throttle:1,brake:0,handbrake:0};
  let result;
  for(let i=0;i<60;i++)result=filter.update(input,1/120,{speedMps:75,sources});
  assert.ok(result.steering>.05&&result.steering<.06);
  for(let i=0;i<18;i++)result=filter.update({...input,steering:0},1/120,{speedMps:75,sources});
  assert.ok(Math.abs(result.steering)<.01);
  result=filter.update({...input,steering:.35,throttle:.6},1/120,{speedMps:75,sources:{steering:'gamepad',throttle:'gamepad'}});
  assert.equal(result.steering,.35);assert.equal(result.throttle,.6);
});

test('all standard racing shortcuts are edge-triggered and share the native mapping',async()=>{
  const {controllerEdges,drivingShortcut,menuShortcut}=await import('../src/race/controller-actions.mjs');
  const sample=controllerEdges();
  const pad={axes:[0,0],buttons:Array.from({length:16},()=>({value:0}))};
  pad.buttons[14].value=1;pad.buttons[3].value=1;
  assert.deepEqual(sample(pad),['Y','LEFT']);
  assert.deepEqual(sample(pad),[]);
  pad.buttons[14].value=0;pad.buttons[3].value=0;assert.deepEqual(sample(pad),[]);
  pad.buttons[14].value=1;assert.deepEqual(sample(pad),['LEFT']);
  for(const [b,k] of Object.entries({Y:'KeyC',LEFT:'KeyB',RIGHT:'KeyV',LB:'KeyM',MENU:'Escape',UP:'KeyT',DOWN:'KeyY'}))assert.equal(drivingShortcut(b),k);
  assert.equal(drivingShortcut('B',{items:true}),'KeyF');
  assert.equal(drivingShortcut('X',{items:true}),'KeyE');
  assert.equal(drivingShortcut('B',{items:false}),null);
  assert.equal(drivingShortcut('RB',{physical:true,mclaren:true}),'KeyF');
  assert.equal(drivingShortcut('VIEW',{physical:true}),'Backspace');
  assert.equal(menuShortcut('A'),'Enter');assert.equal(menuShortcut('B'),'Escape');
});

test('universal controller actions and explicit capability gates for every car, track and driving mode',async()=>{
  const {drivingShortcut,unavailableDrivingAction}=await import('../src/race/controller-actions.mjs');
  const {selectPhysicsEngine}=await import('../src/race/engine-selection.mjs');
  const cars=['mclaren','puma','skoda','polo','mazda6','polo2009','golf','f1','ferrari','comet','manta','duck','pelican','van','truck'];
  const tracks=['cape','blossom','orbit','lake','forest','city','mesa','alpine','neon'];
  const modes=['fun','sport','pro','simulation'];
  let n=0;
  for(const car of cars)for(const track of tracks)for(const mode of modes){
    const physical=selectPhysicsEngine('simcade',car,track,mode)==='simcade';
    const caps={physical,mclaren:car==='mclaren',items:!physical};
    for(const [key,code] of Object.entries({Y:'KeyC',LEFT:'KeyB',RIGHT:'KeyV',LB:'KeyM',MENU:'Escape',VIEW:'Backspace'})){
      assert.equal(drivingShortcut(key,caps),code);assert.equal(unavailableDrivingAction(key,caps),null);
    }
    assert.equal(Boolean(unavailableDrivingAction('RB',caps)),!(physical&&car==='mclaren'));
    assert.equal(Boolean(unavailableDrivingAction('B',caps)),physical);
    assert.equal(Boolean(unavailableDrivingAction('X',caps)),physical);
    assert.equal(Boolean(unavailableDrivingAction('UP',caps)),!physical);
    assert.equal(Boolean(unavailableDrivingAction('DOWN',caps)),!physical);
    assert.notEqual(drivingShortcut('X',caps),'Backspace');
    n++;
  }
  assert.equal(n,540);
});

test('gamepad stick dead zone matches native .09 and ignores residual drift',()=>{
  assert.equal(sampleDrivingInput({},gamepad(-.079,0,0,0)).steering,0);
  assert.equal(sampleDrivingInput({},gamepad(.091,0,0,0)).steering,.091);
});
