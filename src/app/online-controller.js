import * as THREE from '../../three.module.js';
import {engineRev,gearFor} from '../vehicles/instruments.js';
import {dynamics} from '../race/race-dynamics.mjs';
import {F1_YOKE_LOCK_RAD} from '../vehicles/steering-grip.mjs';
import {createDrivingCamera} from '../render/driving-camera.js';
import {clamp} from '../shared/math.js';
const $=id=>document.getElementById(id);

function drawRemote(a,p,dt,{track,minimap,player}){
  a.pos.set(p.x,p.y,p.z);a.yaw=p.yaw;a.speed=p.speed;a.steer=p.steer;a.s=p.s;a.lat=p.lat;a.lap=p.lap;a.idx=track.sToIdx(p.s);
  a.finished=!!(p.flags&4);a.motion??=dynamics();if(a!==player)a.drift=0;a.car.group.position.copy(a.pos);a.car.group.rotation.set(0,a.yaw,0);
  for(const q of a.car.steerPivots)q.rotation.y=-a.steer*.35;
  for(const w of a.car.spinners)w.rotation.x-=a.speed*dt/Math.max(.08,w.userData.radius);
  a.car.turnWheel?.(-a.steer*F1_YOKE_LOCK_RAD,0,false,dt);a.car.setBrakeLights?.(false);
  a.gear=a.speed<-.5?-1:gearFor(a.car.v,a.speed);a.rev=engineRev(a.car.v,a.speed);a.car.paintInstruments?.(a.speed,a.rev,a.gear,minimap.points,a.idx);
}
export function onlineFrame(now,dt,{onlineRace,G,fixedClock,player,ais,track,minimap,state}){
  const {session,role,local}=onlineRace,r=session.room;if(!r)return;
  if(G.mode==='online-wait'&&['countdown','racing'].includes(r.phase)){G.mode='countdown';G.countdown=Math.max(0,(r.startAt-session.serverNow)/1000);G.lastCountInt=5;fixedClock.reset();}
  if(G.mode==='countdown'&&r.phase==='countdown')G.countdown=Math.max(.02,(r.startAt-session.serverNow)/1000);
  if(G.mode==='countdown'&&r.phase==='racing')G.countdown=0;
  const poses=session.poses(now),mine=poses.find(p=>p.id===local.id);
  if(r.phase==='racing'&&G.mode==='racing')G.time=Math.max(0,(session.serverNow-r.startAt)/1000);
  if(mine){
    G.rank=1+poses.filter(p=>p.id!==mine.id&&(p.lap>mine.lap||p.lap===mine.lap&&p.s>mine.s)).length;
    if(role==='spectator'||state.paused||state.handoff||(mine.flags&2)){
      drawRemote(player,mine,dt,{track,minimap,player});
      if(role==='player'&&!state.paused&&!state.handoff&&(mine.flags&2)&&session.connected&&r.phase==='racing'){state.handoff=true;session.send({type:'drive'});}
    }
    if(role==='player'&&r.phase==='racing'&&!state.paused&&!state.handoff&&!(mine.flags&6)){
      session.publish({x:player.pos.x,y:player.pos.y,z:player.pos.z,yaw:player.yaw,speed:player.speed,steer:player.steer},now);
    }
  }
  for(const a of ais){const p=poses.find(p=>p.id===a.onlineID);if(p)drawRemote(a,role==='player'?session.visual(p,now):p,dt,{track,minimap,player});}
  const net=session.networkStatus,links=net.peers.filter(p=>p.path!=='WSS'),netLabel=$('onlineRaceNetwork');
  const direct=links.filter(p=>p.path==='Direct').length,relay=links.length-direct;
  const meanRTT=links.length?Math.round(links.reduce((n,p)=>n+(p.rtt??0),0)/links.length):null;
  const loss=links.length?Math.max(...links.map(p=>p.loss)):0;
  netLabel.textContent=links.length===1&&net.peers.length===1?links[0].path+' '+(meanRTT??'–')+'ms / '+loss+'%':links.length?[
    direct?'Direct '+direct:'',relay?'Relay '+relay:'',net.peers.length>links.length?'WSS '+(net.peers.length-links.length):'',meanRTT+'ms / '+loss+'%'].filter(Boolean).join(' · '):'WSS '+(net.serverRTT??'–')+'ms';
  netLabel.title=net.peers.length?net.peers.map(p=>'Driver '+p.id+': '+p.path+' '+(p.rtt??'–')+'ms, loss '+p.loss+'%, jitter '+p.jitter+'ms').join('\n'):'Authoritative WSS server '+(net.serverRTT??'–')+'ms';
  netLabel.hidden=role==='spectator';
  $('onlineRaceStatus').textContent=(session.connected?'ONLINE':'RECONNECTING')+' · '+r.phase.toUpperCase()+' · '+r.members.filter(m=>m.online).length+' connected';
  if(!session.connected&&role==='player'){state.handoff=true;onlineRace.resumePending=true;}
  if(session.connected&&onlineRace.resumePending&&r.phase==='racing'&&role==='player'&&!state.paused){onlineRace.resumePending=false;session.send({type:'drive'});}
}
export function spectatorView(dt,{onlineRace,G,player,ais,camera,track,CFG,keys,VEHICLES,gravel,state}){
  const id=Number($('onlineTarget').value),target=id===onlineRace.local.id?player:ais.find(a=>a.onlineID===id)||player;
  const view=$('onlineView').value;
  if(state.subject!==target||!state.camera){
    if(state.subject){for(const p of state.subject.car.interior)p.visible=false;for(const p of state.subject.car.driverParts)p.visible=true;state.subject.car.setDriverView?.('chase');}
    state.subject=target;state.camera=createDrivingCamera(camera,G,target);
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
  state.camera.setCamera(view);if(view==='close')G.camMode='close';state.camera.updateCamera(dt,VEHICLES[target.car.kind],gravel);
}
