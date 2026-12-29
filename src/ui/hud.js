import {cartoon} from '../edition.mjs';
import { ITEMS } from '../race/items.mjs';
import { SPECIALS } from '../race/abilities.mjs';
import { DRIFT_MAX_ANGLE } from '../race/vehicle-physics.mjs';
import { nextNote } from '../tracks/courses.mjs';
import { rpmFor, shiftLights } from '../vehicles/instruments.js';

export function bindRaceUI() {
  const ui = {};

  for (const id of ['hud', ...(cartoon?['lapCurrent','lapTotal','bestSplit']:['lapval']), 'posval', 'timeval', 'bestval', 'speed', 'gear', 'speedo', 'rpm', 'shiftLights',
    'lights', 'countnum', 'msg', 'wrongway', 'assist', 'menu', 'paused', 'results',
    'startbtn', 'againbtn', 'loading', 'err', 'resultstable', 'resultsummary', 'minimap', 'hint',
    'itemHud','itemTitle','itemWait','specialTitle','specialWait','specialBar','itemBar','handling','carName', 'carStats', 'carPrev', 'carNext','trackName','trackStats','route','trackPrev','trackNext','pace','handbrake','drift','angle','driftDistance'])
    ui[id] = document.getElementById(id);
  if(cartoon){
    ui.leds=Array.from({length:9},(_,i)=>{
      const led=ui.shiftLights.appendChild(document.createElement('i'));
      led.style.setProperty('--hue',Math.max(54,175-i*23));
      return led;
    });
  }else{
    ui.leds=Array.from({length:15},()=>ui.shiftLights.appendChild(document.createElement('i')));
  }
  ui.tl = Array.from(document.querySelectorAll('#lights .tl'));
  ui.mm = ui.minimap.getContext('2d');
  return ui;
}

export function createToast(ui) {
  let msgTimer = 0;
  return function showToast(text, dur) {
    ui.msg.textContent = text;
    ui.msg.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => ui.msg.classList.remove('show'), dur || 1600);
  };
}

export function fmtTime(t) {
  if (!t || t < 0) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

export function updateHud({ ui, G, player, playerV, CFG, track, gravel, itemsEnabled, itemSystem, telemetry }) {
  const P = player;
  ui.hud.classList.toggle('inside',G.camMode==='cockpit');
  if(cartoon){
    ui.assist.classList.toggle('hidden', !G.assist);
  }else{
    ui.hint.classList.toggle('hidden',G.time>6 || G.camMode==='cockpit');
  }
  const kmh=telemetry?.chassis.speedKmh??Math.abs(P.speed)*3.6;
  const mph=G.speedUnit==='mph';ui.speed.textContent=String(Math.round(kmh*(mph?.621371:1)));
  document.getElementById('hudSpeedUnits').textContent=mph?'mph':'km/h';
  ui.gear.textContent=P.gear<0?'R':P.gear||'N';
  ui.rpm.textContent=telemetry?Math.round(telemetry.drivetrain.rpm):rpmFor(P.car.kind,P.rev);
  const lit=cartoon ? Math.round(shiftLights(P.rev)*ui.leds.length/15) : shiftLights(P.rev);
  if(lit!==ui.lit){
    ui.leds.forEach((led,i)=>led.classList.toggle('lit',i<lit));
    ui.speedo.classList.toggle('limit',lit===ui.leds.length);
    ui.lit=lit;
  }
  if(cartoon){
    ui.lapCurrent.textContent = Math.min(P.lap + 1, CFG.laps);
    ui.lapTotal.textContent = CFG.laps;
    ui.bestSplit.hidden = !(P.best > 0 && Number.isFinite(P.best));
  }else{
    ui.lapval.textContent = Math.min(P.lap + 1, CFG.laps) + '/' + CFG.laps;
  }
  ui.posval.textContent = 'P' + G.rank;
  ui.timeval.textContent = fmtTime(G.mode === 'finished' ? (P.totalTime || G.time) : G.time - P.lapStart);
  ui.bestval.textContent = fmtTime(P.best);
  const call=gravel && G.mode==='racing'?nextNote(track,P.s):null;
  const show=call && call.distance<=Math.max(135,P.speed*5);
  ui.pace.classList.toggle('hidden',!show);
  if(show)ui.pace.textContent=(call.side==='LEFT'?'↰ ':'↱ ')+call.side+' '+call.grade+'  ·  '+call.distance+' m';
  const drifting=G.mode==='racing' && Math.abs(P.drift)>.085;
  ui.drift.classList.toggle('hidden',!drifting);
  if(drifting){
    const degrees=Math.round(Math.abs(P.drift)*180/Math.PI);
    ui.angle.textContent=degrees+'°';
    ui.driftDistance.textContent=Math.floor(P.driftDistance)+' m';
    ui.drift.style.setProperty('--slip',Math.abs(P.drift)/DRIFT_MAX_ANGLE);
    ui.drift.classList.toggle('left',P.drift<0);
  }
  const spec=ITEMS[P.car.kind],state=P.item;
  ui.itemHud.classList.toggle('hidden',!itemsEnabled || G.mode!=='racing');
  ui.itemTitle.textContent=spec.name;
  const wait=Math.max(state.wait,state.stun);
  ui.itemWait.textContent=state.active>0?'FIRING':wait>0?Math.max(.1,wait).toFixed(1)+'s':P.motion.air?'IN AIR':P.speed<0?'REVERSE':'READY';
  ui.itemBar.style.setProperty('--charge',Math.max(0,1-state.wait/spec.reload));
  const a=P.special,skill=SPECIALS[P.car.kind];
  ui.specialTitle.textContent=skill.name;
  ui.specialBar.style.setProperty('--charge',Math.max(0,1-a.wait/skill.reload));
  const targets=itemsEnabled&&!a.wait?itemSystem.skills.targets(P):[];
  ui.specialWait.textContent=a.shield?'ON '+a.shield.toFixed(1)+'s':a.wait?Math.max(.1,a.wait).toFixed(1)+'s':
    state.stun?'STUN':P.motion.air?'IN AIR':P.speed<0?'REVERSE':skill.type==='shield'?'READY':
    !targets.length?'NO TARGET':skill.type==='missile'?'LOCK '+Math.round(targets[0].distance)+' m':'READY × '+targets.length;
  const d=P.motion;
  const upcoming=track.jumps.find(([index])=>{
    const gap=index*track.ds-P.s;return gap>0 && gap<Math.max(65,P.speed*3.4);
  });
  const status=a.pulse?'SHIELD BLOCK':a.incoming?'⚠  MISSILE INCOMING':
    a.ice?'FROZEN  '+a.ice.toFixed(1)+' s':a.shock?'POWER CUT  '+a.shock.toFixed(1)+' s':d.air?(telemetry?'AIR  '+telemetry.chassis.airborneTimeSec.toFixed(2)+' s':'AIR  '+d.clearance.toFixed(1)+' m'):d.landed>0?'LANDED  '+d.airTime.toFixed(2)+' s':
    d.flash>0?d.lastHit+'  ·  '+(d.front>.11?'STEERING':d.rear>.12?'GRIP':'RECOVERING'):
    upcoming?'JUMP  '+Math.round(upcoming[0]*track.ds-P.s)+' m':'';
  ui.handling.classList.toggle('hidden',!status || G.mode!=='racing');
  ui.handling.classList.toggle('air',d.air || d.landed>0);
  ui.handling.textContent=status;
  ui.wrongway.classList.toggle('hidden', !P.wrongWay);
}
