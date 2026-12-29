import test from 'node:test';
import assert from 'node:assert/strict';
import {pickupLayout,collectPickup,itemState,activate,ITEMS} from '../src/race/items.mjs';
import {SPECIALS} from '../src/race/abilities.mjs';
import {ITEM_CUES,playItemCue} from '../src/render/audio/item-sounds.mjs';
const p=(kind='comet')=>({car:{kind},s:55,lat:0,speed:22,motion:{air:false},finished:false,item:itemState(6),special:{wait:7}});
test('pickup layout uses three reachable lanes and deterministic stations',()=>{
  for(const width of [3,5,7,10]){
    const a=pickupLayout(920,width,()=>.01);
    assert.deepEqual(a,pickupLayout(920,width,()=>.01));
    assert.ok(a.length>=9&&a.length<=36);
    assert.ok(a.every(box=>box.s>=0&&box.s<920&&Math.abs(box.lat)<width));
    assert.ok(a.every((box,i)=>box.row===Math.floor(i/3)));
  }
});
test('pickup refreshes both items, reserves a discounted next boost, respawns later',()=>{
  const box={s:55,lat:0,wait:0},racer=p(),other=p();
  assert.equal(collectPickup(box,[racer,other],1000,1/60,false),null);
  assert.equal(racer.item.wait,6);
  assert.equal(collectPickup(box,[racer,other],1000,1/60,true),racer);
  assert.equal(racer.item.pickups,1);
  assert.equal(other.item.pickups,0);
  assert.equal(racer.item.wait,0);
  assert.equal(racer.special.wait,0);
  assert.ok(activate(racer));
  assert.equal(racer.item.wait,ITEMS.comet.reload*.55);
  assert.equal(racer.item.reserve,0);
  assert.equal(collectPickup(box,[other],1000,1/60,true),null);
  collectPickup(box,[],1000,6,true);
  assert.equal(collectPickup(box,[other],1000,1/60,true),other);
});
test('pickups skip airborne, stopped, reversing or finished vehicles; wrap start line',()=>{
  const box={s:0,lat:0,wait:0};
  const racer=p();racer.s=999.5;
  for(const [key,value] of [['air',true],['speed',0],['finished',true],['speed',-10],['lat',3]]){
    const r=p();r.s=999.5;
    if(key==='air')r.motion.air=value;else r[key]=value;
    assert.equal(collectPickup(box,[r],1000,.013,true),null);
  }
  assert.equal(collectPickup(box,[racer],1000,.013,true),racer);
});
test('four additional racers have complete, distinct item and special specs',()=>{
  const kinds=['rose','ember','abyss','star'];
  assert.equal(new Set(kinds.map(k=>ITEMS[k].name)).size,4);
  assert.equal(new Set(kinds.map(k=>SPECIALS[k].type)).size,4);
  for(const kind of kinds)assert.ok(activate({...p(kind),item:itemState()}));
});
test('all sound cues are distinct and release every oscillator after its bounded lifetime',()=>{
  assert.equal(new Set(Object.values(ITEM_CUES).map(JSON.stringify)).size,Object.keys(ITEM_CUES).length);
  const calls=[], param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const ctx={currentTime:1,createGain:()=>({gain:param(),connect(){},disconnect(){calls.push('gain released');}}),createOscillator:()=>({
    frequency:param(),connect(){},disconnect(){calls.push('oscillator released');},
    start(at){calls.push(['start',at]);},stop(at){calls.push(['stop',at]);this.onended();}
  })};
  for(const cue of Object.keys(ITEM_CUES))assert.ok(playItemCue(ctx,{},cue));
  const voices=Object.values(ITEM_CUES).flat().length;
  assert.equal(calls.filter(x=>x==='gain released').length,voices);
  assert.equal(calls.filter(x=>x==='oscillator released').length,voices);
  assert.ok(calls.filter(Array.isArray).every(([,at])=>at>=1&&at<=1.5));
  assert.equal(playItemCue(ctx,{},'unknown'),false);
});
test('distinct pickup types reward lane choice with boost, special or both',()=>{
  const racer=p();
  const layout=pickupLayout(920,7);
  assert.deepEqual(new Set(layout.map(box=>box.type)),new Set(['boost','special','dual']));
  const box={s:racer.s,lat:racer.lat,wait:0,type:'special'};
  collectPickup(box,[racer],1000,.02,true);
  assert.equal(racer.special.wait,0);assert.equal(racer.item.wait,6);
  racer.special.wait=7;box.wait=0;box.type='boost';
  collectPickup(box,[racer],1000,.02,true);
  assert.equal(racer.item.wait,0);assert.equal(racer.special.wait,7);
});
