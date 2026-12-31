import test from 'node:test';
import assert from 'node:assert/strict';
import {ARCADE_BALANCE_VERSION} from '../src/race/arcade-balance.mjs';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';

// Set the entry URL before the first import in this isolated test process.
globalThis.location=new URL('https://example.org/subdir/?edition=simulation');
const {editions,resolveEdition,compatibleRoom}=await import('../src/edition.mjs');
const {createMultiplayer}=await import('../src/net/multiplayer.mjs');

test('edition selection leaves driving mode and embedded room links alone',()=>{
  for(const query of ['', '?mode=simulation', '?edition=unknown','?edition=__proto__','?edition=cartoon']){
    assert.equal(resolveEdition(query),'cartoon');
  }
  assert.equal(resolveEdition('?room=A&edition=simulation&mode=fun'),'simulation');
  assert.equal(resolveEdition('?edition=modern'),'modern');
  assert.equal(typeof editions.modern.load,'function');
  assert.equal(editions.modern.rules,ARCADE_BALANCE_VERSION);
});

test('simulation uses the original roster, physics, settings and launch flags',async()=>{
  const {readLaunchOptions,configuredGridSize}=await import('../src/race/launch-options.mjs');
  const {nativeCars}=await import('../src/ui/native-menu-catalog.mjs');
  const {createVehicleCatalog,BASE_VEHICLE_ORDER}=await import('../src/vehicles/catalog.js');
  const cars=createVehicleCatalog();
  const launch=readLaunchOptions('?edition=simulation&mode=simulation&weather=rain&time=night&car=puma&grid=11&items=off&demo=0');
  assert.equal(launch.mode,'simulation');
  assert.equal(launch.engine,'simcade');
  assert.equal(launch.track,'lake');
  assert.equal(launch.weather,'rain');
  assert.equal(launch.time,'night');
  assert.equal(launch.car,'puma');
  assert.equal(launch.items,false);
  assert.equal(launch.demo,false);
  assert.equal(configuredGridSize(launch),11);
  assert.equal(configuredGridSize(readLaunchOptions('?full=0')),1);
  assert.equal(readLaunchOptions('').car,'mclaren');
  assert.equal(readLaunchOptions('').mode,'sport');
  assert.ok(nativeCars.mclaren && nativeCars.puma);
  assert.equal(BASE_VEHICLE_ORDER.length,11);
  assert.deepEqual(Object.keys(cars).sort(),[...BASE_VEHICLE_ORDER].sort());
  const {routes,chapterCast,tour}=await import('../src/cinema/screenplay.mjs');
  for(const route of routes){
    assert.ok(chapterCast(route).every(k=>BASE_VEHICLE_ORDER.includes(k)));
    assert.ok(tour[route].every(shot=>!shot.action),'Simulation opening must not invoke disabled arcade abilities');
  }
  for(const car of ['comet','manta','rose','ember','abyss','star','pelican','duck']){
    assert.equal(readLaunchOptions('?car='+car).car,'mclaren');
    assert.ok(!Object.hasOwn(nativeCars,car));
  }
  for(const key of Object.keys(nativeCars)){
    assert.ok(cars[key],key);
    assert.ok(!cars[key].balance,key);
  }
  assert.equal(Object.keys(nativeCars).filter(k=>cartoonVehicleKeys.includes(k)).length,2);
});

test('each client checks the server rules even for a shared car',()=>{
  const classic={mode:'fun',weather:'clear',time:'day'};
  assert.ok(compatibleRoom({...classic,edition:'simulation-realistic-v1'},'simulation'));
  const arcade={...classic,edition:ARCADE_BALANCE_VERSION};
  assert.equal(compatibleRoom(classic,'simulation'),false);
  assert.equal(compatibleRoom(classic,'cartoon'),false);
  assert.equal(compatibleRoom({...classic,edition:''},'simulation'),false);
  assert.equal(compatibleRoom(arcade,'cartoon'),true);
  assert.equal(compatibleRoom(arcade,'simulation'),false);
  for(const id of ['cartoon','simulation']){
    assert.equal(compatibleRoom({...classic,edition:'other'},id),false);
    assert.equal(compatibleRoom(null,id),false);
  }
  assert.equal(compatibleRoom({...arcade,mode:'simulation'},'cartoon'),false);
  assert.equal(compatibleRoom({...arcade,weather:'rain'},'cartoon'),false);
});

test('the common transport rejects a mismatched room before reconciling peers',t=>{
  const sends=[],events=[],storage=new Map();
  class Socket {
    static OPEN=1;
    constructor(){this.readyState=1;Socket.current=this;}
    send(text){sends.push(JSON.parse(text));}
    close(){this.readyState=3;}
    receive(data){this.onmessage({target:this,data:JSON.stringify(data)});}
  }
  for(const [name,value] of Object.entries({
    location:new URL('https://example.org/game/'),WebSocket:Socket,
    sessionStorage:{setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  })){
    const prior=globalThis[name];
    t.after(()=>{if(prior===undefined)delete globalThis[name];else globalThis[name]=prior;});
    globalThis[name]=value;
  }
  for(const id of ['simulation','cartoon','modern']){
    const session=createMultiplayer(e=>events.push(e),{rules:editions[id].rules,acceptRoom:r=>compatibleRoom(r.config,id)});
    session.setNetworkMode('wss');
    session.connect('wss://example.org/ws',{type:'create',config:{edition:editions[id].rules}});
    const socket=Socket.current;
    socket.onopen();
    const action=sends.at(-2);
    assert.equal(action.p2p,false);
    assert.equal(action.config.edition,id==='simulation'?'simulation-realistic-v1':'arcade-balance-v1');
    for(const type of ['join','configure','resume']){
      session.send({type,room:'abc',token:'test'});
      assert.equal(sends.at(-1).config.edition,editions[id].rules);
    }
    socket.receive({type:'joined',id:1,room:'abc',token:'test'});
    assert.equal(storage.size,1);
    const room={type:'room',members:[],phase:'lobby',config:{mode:'fun',weather:'clear',time:'day',edition:editions[id].rules}};
    socket.receive(room);
    assert.deepEqual(session.room,JSON.parse(JSON.stringify(room)));
    socket.receive({...room,config:{edition:'different'}});
    assert.equal(events.at(-1).type,'incompatible');
    assert.equal(session.room,null);
    assert.equal(storage.size,0);
    assert.equal(sends.at(-1).type,'leave');
  }
});
