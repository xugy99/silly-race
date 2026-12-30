import {edition,editions,arcade,cartoon,compatibleRoom,onlineKey} from '../edition.mjs';
import {icon,racerBadge} from './menu-art.js';
import {createMultiplayer,validateServerEndpoint} from '../net/multiplayer.mjs';
const $=id=>document.getElementById(id);
export function multiplayerMenu({vehicles,selectable=Object.keys(vehicles),courses,current,onRoom,onContact,onHandoff,onResults,onItem}){
 const driverBadge=car=>cartoon?racerBadge(car):icon('people');
 const panel=document.createElement('section');panel.id='onlinePanel';panel.className='onlinePanel hidden';panel.setAttribute('aria-label','Multiplayer');
 panel.innerHTML=`<header><div><small>SILLY RACE / ONLINE</small><h1>ONLINE / FRIENDS RACE</h1></div><button id="netClose">BACK</button></header>
 <div id="netConnect"><h2>${icon('people')} Friends race</h2><p>Private password-protected race · 8 drivers + 8 spectators</p>
 <label>SERVER <input id="netEndpoint" type="url" placeholder="wss://server.example/ws"></label>
 <label>NETWORK <select id="netNetwork"><option value="auto">Auto (P2P / WSS)</option><option value="wss">Server only (WSS)</option></select></label>
 <label>NICKNAME <input id="netNick" maxlength="24" placeholder="Enter nickname" autocomplete="nickname"></label>
 <label>ROOM NAME <input id="netName" maxlength="40" placeholder="New room"></label>
 <label>ROOM CODE <input id="netCode" maxlength="16" placeholder="Join an existing room"></label>
 <label>PASSWORD <input placeholder="Room password" id="netPassword" type="password" minlength="4" maxlength="64" autocomplete="off"></label>
 <details id="netOwnerAccess"><summary>OWNER ACCESS · CREATE ONLY</summary><label>OWNER CREATION KEY <input id="netCreatorKey" type="password" maxlength="128" autocomplete="off" placeholder="Only the server owner needs this"></label></details>
 <div class="onlineActions"><button id="netJoin">${icon('paw')} JOIN RACE »</button><button id="netWatch">${icon('eye')} SPECTATE</button><button id="netCreate">${icon('plus')} CREATE ROOM (OWNER)</button></div></div>
 <div id="netLobby" hidden><section class="onlineRosterCard"><h2 id="netRoom"></h2><p id="netPhase"></p><div class="onlineReadiness"><progress id="netReadyProgress" max="1" value="0"></progress><span id="netReadyCount"></span></div><div id="netPlayers" class="onlinePlayers"></div></section><section class="onlineRulesCard"><h2>RACE SETUP</h2>
 <div class="onlineConfig"><label><span id="netPortrait"></span><select aria-label="Car" id="netCar"></select></label><label><canvas class="courseShot" width="420" height="236" hidden></canvas><select aria-label="Circuit" id="netTrack"></select></label>
 <label class="${arcade?'cartoonCompatibility':''}">DRIVING <select id="netMode">${arcade?'<option>fun</option>' : '<option>fun</option><option>sport</option><option>pro</option><option>simulation</option>'}</select></label>
 <label>LAPS <select id="netLaps"></select></label><label>GRID <select id="netGrid"></select></label>
 <label>DIFFICULTY <select id="netDifficulty"><option>Easy</option><option>Normal</option><option>Hard</option><option>Expert</option></select></label>
 <label class="${arcade?'cartoonCompatibility':''}">TIME <select id="netTime">${arcade?'<option>day</option>' : '<option>day</option><option>dusk</option><option>night</option>'}</select></label><label class="${arcade?'cartoonCompatibility':''}">WEATHER <select id="netWeather">${arcade?'<option>clear</option>' : '<option>clear</option><option>rain</option><option>snow</option>'}</select></label>
 <label><input type="checkbox" id="netItems"> POWER-UPS</label><label><input type="checkbox" id="netAssist"> DRIVE ASSIST</label><label><input type="checkbox" id="netSpectate"> SPECTATORS</label></div>
 <div class="onlineActions"><button id="netReady">READY</button><button id="netStart">${icon('flag')}START RACE</button><button id="netCopy">COPY ROOM LINK</button><button id="netLeave">${icon('back')}LEAVE</button></div></section></div>
 <section id="netWaiting" hidden><div>${icon('flag')} ${icon('flag')}</div><small></small><h2>Waiting for drivers</h2><progress></progress><strong></strong></section>
 <div id="netStatus" role="status"></div>`;
 document.body.append(panel);
 for(const [id,symbol] of Object.entries({netLaps:'flag',netGrid:'people',netDifficulty:'speed',netItems:'power',netAssist:'gear',netSpectate:'eye'})){
   const field=$(id);
   field.parentNode.insertAdjacentHTML(field.type==='checkbox'?'beforeend':'afterbegin',icon(symbol));
 }
 panel.querySelectorAll('#netConnect>label').forEach((label,i)=>{
   label.insertAdjacentHTML('afterbegin',icon(['server','gear','people','flag','power','key'][i]));
 });
 const opts=(id,entries)=>{for(const [value,label] of entries){const o=new Option(label,value);$(id).append(o);}};
 opts('netCar',selectable.map(k=>[k,vehicles[k].label]));opts('netTrack',Object.entries(courses).map(([k,v])=>[k,v.name]));opts('netLaps',[1,2,3,4,5,8,10].map(v=>[v,v]));opts('netGrid',Array.from({length:7},(_,i)=>[i+2,i+2]));
 const controlIds={Track:'netTrack',Mode:'netMode',Laps:'netLaps',Grid:'netGrid',Difficulty:'netDifficulty',Time:'netTime',Weather:'netWeather',Items:'netItems',Assist:'netAssist',Spectate:'netSpectate'};
 const setStatus=s=>{$('netStatus').textContent=s;panel.dataset.status=s==='Connecting…'?'connecting':s==='Connected'?'connected':'message';};
 let session,loading=false,loadError=false,priorPhase;
 function config(){return {edition:editions[edition].rules,...Object.fromEntries(Object.entries(controlIds).map(([k,id])=>[k.toLowerCase(),['Laps','Grid'].includes(k)?Number($(id).value):['Items','Assist','Spectate'].includes(k)?$(id).checked:$(id).value]))};}
 function applyConfig(config){
  for(const [key,id] of Object.entries(controlIds)){
   const control=$(id),value=config[key.toLowerCase()];
   if(control.type==='checkbox')control.checked=value;
   else control.value=String(value);
  }
 }
 function event(e){
  if(e.type==='incompatible'){
   $('netConnect').hidden=false;$('netLobby').hidden=true;panel.dataset.page='connect';
   loading=false;setStatus('Room rules or cars do not match this edition.');return;
  }
  if(e.type==='joined'){$('netCreatorKey').value='';$('netOwnerAccess').open=false;setStatus('Connected');}
  if(e.type==='room'){
   $('netConnect').hidden=true;$('netLobby').hidden=false;panel.dataset.page='lobby';
   $('netRoom').textContent=e.name+' / '+e.room;$('netPhase').textContent=e.phase.toUpperCase()+' · '+e.members.filter(m=>m.role==='player').length+'/'+e.config.grid+' drivers';
   const me=e.members.find(m=>m.id===session.id),host=e.host===session.id,lobby=e.phase==='lobby';applyConfig(e.config);
   const players=e.members.filter(m=>m.role==='player'),ready=players.filter(m=>m.online&&(m.ready||m.loaded)).length;
   $('netReadyProgress').max=Math.max(1,players.length);$('netReadyProgress').value=ready;$('netReadyCount').textContent=ready+' / '+players.length+' READY';
   panel.dataset.phase=e.phase;
   panel.querySelector('header h1').textContent='ROOM LOBBY';
   const wait=$('netWaiting'),loaded=players.filter(m=>m.online&&m.loaded).length;
   wait.hidden=e.phase!=='preparing';
   wait.querySelector('small').textContent='ROOM CODE · '+e.room;
   wait.querySelector('progress').max=Math.max(1,players.length);
   wait.querySelector('progress').value=loaded;
   wait.querySelector('strong').textContent=loaded+' / '+players.length+' LOADED';
   const shot=panel.querySelector('.courseShot'),source=document.querySelector('.nativeCircuit .courseShot');
   if(source?.dataset.course===e.config.track&&shot.dataset.course!==e.config.track){
     shot.getContext('2d').drawImage(source,0,0);
     shot.dataset.course=e.config.track;
   }
   shot.hidden=shot.dataset.course!==e.config.track;
   const portrait=$('netPortrait');
   if(portrait.dataset.car!==me?.car){
     portrait.dataset.car=me?.car??'';
     portrait.innerHTML=vehicles[me?.car]?driverBadge(me.car):icon('eye');
   }
   $('netPlayers').replaceChildren(...e.members.map(m=>{const d=document.createElement('div'),name=document.createElement('strong'),car=document.createElement('small'),badge=document.createElement('span');name.textContent=m.nick+(m.id===e.host?' · HOST':'');car.textContent=m.role==='spectator'?'WATCHING':(vehicles[m.car]?.label??m.car.toUpperCase());badge.textContent=!m.online?'OFFLINE':m.loaded?'LOADED':m.ready?'READY':'WAITING';badge.dataset.state=badge.textContent.toLowerCase();d.insertAdjacentHTML('afterbegin',m.role==='spectator'?icon('eye'):vehicles[m.car]?driverBadge(m.car):icon('people'));
     if(m.id===e.host)d.classList.add('roomHost');
     d.append(name,car,badge);return d;}));
   if(lobby){for(let i=players.length;i<e.config.grid;i++){const d=document.createElement('div'),name=document.createElement('strong'),badge=document.createElement('span');d.className='onlineAISlot';name.textContent='AI SLOT '+(i-players.length+1);badge.textContent='OPEN';badge.dataset.state='ai';d.append(name,badge);$('netPlayers').append(d);}}
   for(const id of Object.values(controlIds))$(id).disabled=!host||!lobby;
   $('netCar').disabled=!lobby||me?.role!=='player';if(me?.car)$('netCar').value=me.car;
   $('netReady').disabled=!lobby||me?.role!=='player';$('netReady').textContent=me?.ready?'NOT READY':'READY';
   $('netStart').disabled=!lobby||!host||e.members.filter(m=>m.role==='player').length<2||!e.members.filter(m=>m.role==='player').every(m=>m.ready&&m.online);
   if(['preparing','countdown','racing'].includes(e.phase)&&!loading){loading=true;onRoom(e,session,me).catch(err=>{loadError=true;$('netWaiting').hidden=true;setStatus(err.message);});}
   if(e.phase==='lobby'&&loading){setStatus('Preparation ended; return to the garage to retry.');}
   if(e.phase==='results'&&priorPhase!=='results')onResults(e);priorPhase=e.phase;
  }else if(e.type==='error'||e.type==='status'){setStatus(e.message);if(e.type==='error'&&e.message.includes('resume token'))sessionStorage.removeItem(onlineKey);}
  else if(e.type==='contact')onContact(e);
  else if(e.type==='item')onItem(e);
  else if(e.type==='handoff')onHandoff(e.pose);
  else if(e.type==='quick'){setStatus(e.nick+' · '+e.message.toUpperCase());const badge=$('onlineRaceStatus');if(badge){badge.dataset.quick=e.nick+' · '+e.message.toUpperCase();setTimeout(()=>delete badge.dataset.quick,2500);}}
 }
 const networkMode=new URLSearchParams(location.search).get('p2p')==='off'?'wss':localStorage.getItem('octane.network')==='wss'?'wss':'auto';
 session=createMultiplayer(event,{
   p2p:networkMode==='auto',
   acceptRoom:room=>compatibleRoom(room.config) &&
     !room.members?.some(member=>member.id===session.id&&member.role==='player'&&member.car&&!selectable.includes(member.car)) &&
     !room.members?.some(member=>member.role==='player'&&member.car&&!Object.hasOwn(vehicles,member.car)) &&
     !room.racers?.some(racer=>!Object.hasOwn(vehicles,racer.car))
 });
 $('netNetwork').value=networkMode;
 function open(){
  const c=current();$('netCar').value=c.car;applyConfig({...c,grid:Math.max(2,Math.min(8,c.grid)),assist:true,spectate:true});
  const p=new URLSearchParams(location.search);$('netEndpoint').value=p.get('server')||localStorage.getItem('octane.server')||(location.hostname==='localhost'||location.hostname==='127.0.0.1'?'ws://127.0.0.1:8080/ws':'');$('netCode').value=p.get('room')||'';$('netNick').value=localStorage.getItem('octane.nick')||'';
  panel.classList.remove('hidden');if(!$('netConnect').hidden)panel.dataset.page='connect';
 }
 function connect(type,role){try{
  session.setNetworkMode($('netNetwork').value);localStorage.setItem('octane.network',$('netNetwork').value);
  const c=current();const url=validateServerEndpoint($('netEndpoint').value.trim(),location),nick=$('netNick').value.trim();
  if(session.connected&&!session.id&&session.endpoint!==url)throw Error('Server changed. Reload the page before connecting to the new server.');
  const q={type,role,nick,room:$('netCode').value.trim(),name:$('netName').value.trim(),password:$('netPassword').value,car:c.car,config:config()};
  if(type==='create'){
   const key=$('netCreatorKey').value;
   if(!key){$('netOwnerAccess').open=true;$('netCreatorKey').focus();throw Error('Only the server owner can create a room. Enter the owner creation key.');}
   q.creatorKey=key;$('netCreatorKey').value='';
  }
  localStorage.setItem('octane.server',url);localStorage.setItem('octane.nick',nick);
  if(session.connected&&!session.id)session.send(q);else session.connect(url,q);setStatus('Connecting…');
 }catch(e){setStatus(e.message);}}
 $('netCreate').onclick=()=>connect('create','player');$('netJoin').onclick=()=>connect('join','player');$('netWatch').onclick=()=>connect('join','spectator');
 $('netClose').onclick=()=>{if(!loading||loadError)panel.classList.add('hidden');};$('netLeave').onclick=()=>{session.leave();location.reload();};
 $('netCopy').onclick=async()=>{const url=new URL(location.href);url.searchParams.set('edition',edition);url.searchParams.set('room',session.room.room);url.searchParams.set('server',$('netEndpoint').value);url.searchParams.set('demo','0');await navigator.clipboard.writeText(url.href);setStatus('Room link copied. Share password separately.');};
 $('netCar').onchange=()=>session.send({type:'choose',car:$('netCar').value});
 for(const id of Object.values(controlIds))$(id).onchange=()=>session.send({type:'configure',config:config()});
 $('netReady').onclick=()=>session.send({type:'ready',ready:!session.room.members.find(m=>m.id===session.id)?.ready});
 $('netStart').onclick=()=>session.send({type:'prepare'});
 return {open,hide:()=>panel.classList.add('hidden'),session,setStatus};
}
