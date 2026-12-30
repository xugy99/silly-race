import * as T from 'three';
import {icon} from './menu-art.js';
import {menuShortcut} from '../race/controller-actions.mjs';
import {ARCADE_BALANCE} from '../race/arcade-balance.mjs';
import {nativeCircuitFacts} from './native-circuit-facts.mjs';
import {route} from './native-menus.js';
import {focusable,navigateControls} from './controller-navigation.mjs';
import {modernCars} from '../edition.mjs';
import {cartoonRacerNames as names} from '../vehicles/cartoon-names.mjs';

const $=id=>document.getElementById(id);
const number=id=>id==='comet'?' #36':id==='manta'?' #82':'';

// The live bay always belongs to live-setup. Render each small selector once
// on the same GPU, outside the boot path, and release the temporary car.
async function prepareCards(renderer,environment,load,release,active){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,2,.1,30);
  scene.environment=environment;
  const key=new T.DirectionalLight(0xfff6e8,2.6);
  key.position.set(3,5,-4);scene.add(key,new T.HemisphereLight(0xe2f2ff,0x574858,1.14));
  const target=new T.WebGLRenderTarget(384,192,{samples:2});
  target.texture.colorSpace=T.SRGBColorSpace;
  const data=new Uint8Array(384*192*4);
  try{
    const pending=new Set(modernCars);
    while(pending.size){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!active())break;
      const selected=$('garageGrid').querySelector('[aria-pressed=true]')?.dataset.choice;
      const id=pending.has(selected)?selected:pending.values().next().value;
      pending.delete(id);
      const canvas=$('card-'+id);
      let car;
      try{
        car=await load(id);
        if(!active())break;
        scene.add(car.group);
        // Show the turbine and the dorsal fins on their own cards.
        // This camera never enters the live preview or the driving scene.
        const rear=id==='manta'||id==='abyss';
        camera.position.set(3.91,1.72,rear?3.68:-3.68);
        camera.lookAt(rear ? .075 : -.14,.36,rear ? -.075 : -.14);
        key.position.z=rear?4:-4;
        const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
        try{
          renderer.setClearAlpha(0);renderer.setRenderTarget(target);
          renderer.render(scene,camera);
          renderer.readRenderTargetPixels(target,0,0,384,192,data);
        }finally{renderer.setRenderTarget(previous);renderer.setClearAlpha(alpha);}
        canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),384,192),0,0);
        canvas.dataset.ready='true';
        canvas.nextElementSibling.remove();
      }catch(error){
        canvas.nextElementSibling.textContent='Preview unavailable';
        console.warn('Car selector preview',id,error);
      }finally{if(car)release(car);}
    }
  }finally{target.dispose();}
}

function prepareRoom(panel){
  // The shared room is mounted after the garage, including on invite URLs.
  const mounted=new MutationObserver(()=>{
    const room=$('onlinePanel');
    if(!room)return;
    mounted.disconnect();
    const advanced=document.createElement('details');
    advanced.id='connectionOptions';
    advanced.innerHTML='<summary>Advanced connection</summary><p>Enter the server address from the host.</p>';
    function fields(first,second){
      const row=document.createElement('div');
      row.className='roomFields';
      row.append($(first).closest('label'),$(second).closest('label'));
      return row;
    }
    advanced.append(fields('netEndpoint','netNetwork'));
    $('netConnect').querySelector('.onlineActions').before(advanced);
    function checkAddress(){
      const missing=!$('netEndpoint').value.trim();
      advanced.querySelector('p').hidden=!missing;
      if(missing)advanced.open=true;
    }
    $('netEndpoint').addEventListener('input',checkAddress);
    for(const id of ['netCreate','netJoin','netWatch'])$(id).addEventListener('click',checkAddress);
    const syncRoom=()=>{
      const open=!room.classList.contains('hidden');
      panel.inert=open;
      if(open){
        checkAddress();
        room.scrollTop=0;
        $('netClose').focus({preventScroll:true});
      }
    };
    new MutationObserver(syncRoom).observe(room,{attributes:true,attributeFilter:['class']});
    syncRoom();
    room.setAttribute('role','dialog');
    room.setAttribute('aria-modal','true');
    room.setAttribute('aria-label','Online race');
    room.querySelector('header h1').textContent='Friends race';
    $('netOwnerAccess').querySelector('summary').textContent='Create a room · Server owner only';
    $('netOwnerAccess').querySelector('summary').insertAdjacentHTML('afterend',
      '<p>Use your nickname and a 4–64 character password above. Leave the room code blank.</p>');
    $('netOwnerAccess').append(fields('netName','netCreatorKey'),$('netCreate'));
    $('netCode').placeholder='Code from the host';
    $('netCar').parentNode.prepend('Car');
    $('netTrack').parentNode.prepend('Circuit');
    $('netConnect').append($('netOwnerAccess'));
    room.addEventListener('keydown',event=>{
      if(event.code==='Escape'&&event.target.matches('input,select')){
        event.stopPropagation();$('netClose').click();
      }
      if(event.code!=='Tab')return;
      const controls=focusable(room);
      const edge=event.shiftKey?controls[0]:controls.at(-1);
      if(event.target===edge||!controls.includes(event.target)){
        event.preventDefault();
        (event.shiftKey?controls.at(-1):controls[0]).focus();
      }
    });
  });
  mounted.observe(document.body,{childList:true});
}

export function makeMenu(actions){
  const menu=$('menu');
  // Move existing controls so shared input, setup, loading and online handlers
  // continue to own their state. One page covers main, event, car and track.
  const panel=document.createElement('section');
  panel.id='extreme';
  panel.innerHTML=`
    <nav aria-label="Race menu"><button id="brandHome" aria-label="Title"></button><strong>Extreme Circuit <i></i></strong>
      <span id="soloTab" aria-current="page">Solo</span><button id="onlineTab">${icon('people')}Online</button><button id="settingsTab">${icon('gear')}Settings</button></nav>
    <aside class="eventBoard">
      <h3>Event setup</h3>
      <div class="raceDistance">${icon('flag')}<b>Total distance</b><span id="raceLength"></span></div>
      <div id="eventControls"></div>
      <section class="carFacts">
        <h3>Selected car <small id="carIndex"></small></h3>
        <h1 id="heroName"></h1>
        <div class="metric">${icon('speed')}<label for="speedMeter">Top speed</label><b id="heroSpeed"></b>
          <meter id="speedMeter" min="0" max="360"></meter></div>
        <div class="metric">${icon('power')}<label for="sprintMeter">0–100 km/h · Asphalt</label><b id="sprint"></b>
          <meter id="sprintMeter" min="0" max="1"></meter></div>
      </section>
    </aside>
    <aside class="routeBoard">
      <h3>Circuit <button id="allCourses" title="Toggle circuit list (L or View)" aria-expanded="false" aria-controls="circuitList">All 9</button><small id="circuitIndex"></small></h3>
      <div class="routeHeading"><button id="prevCourse" aria-label="Previous circuit">‹</button><h1 id="circuitName"></h1><button id="nextCourse" aria-label="Next circuit">›</button></div>
      <canvas id="liveRoute" width="480" height="204" aria-label="Selected circuit layout"></canvas>
      <div class="routeFacts"><div>Surface<b id="surface"></b></div><div>Lap length<b id="lengthKm"></b></div></div>
      <div id="circuitList" role="group" aria-label="Circuit selection"></div>
    </aside>
    <footer>
      <div class="selectorLabel"><h3>Select car</h3>
        <div class="browseKeys"><kbd>← →</kbd> Car <kbd>Q E</kbd> Circuit <kbd>↑ ↓</kbd> Setup <kbd>O</kbd> Online <kbd>P</kbd> Settings <kbd>Enter</kbd> Start</div>
        <div class="browsePad"><kbd>← →</kbd> Car <kbd>LB RB</kbd> Circuit <kbd>↑ ↓</kbd> Setup <kbd>X</kbd> Online <kbd>Y</kbd> Settings <kbd>A</kbd> Start</div>
        <div class="editKeys"><kbd>↑ ↓</kbd> Setting <kbd>← →</kbd> Change <kbd>Esc</kbd> Done <kbd>Enter</kbd> Start</div>
        <div class="editPad"><kbd>↑ ↓</kbd> Setting <kbd>← →</kbd> Change <kbd>B</kbd> Done <kbd>Menu</kbd> Start</div>
      </div>
      <div id="garageGrid" role="group" aria-label="Car selection"></div>
    </footer>`;
  menu.append(panel);
  panel.append($('carStage'));
  $('eventControls').append($('raceSetup'));
  panel.querySelector('.routeBoard').append($('startbtn'));
  $('startbtn').innerHTML='Start race <i aria-hidden="true">»</i>';
  $('carStage').title='Drag to rotate the car';
  $('nativeTitleCircuit').hidden=false;
  $('nativeTitleStart').textContent='Enter garage  »';
  $('nativeTitleStart').setAttribute('aria-keyshortcuts','Enter');
  menu.querySelector('.nativeOptionsPanel h1').textContent='Settings';
  menu.querySelector('.nativeGraphicsMenu>span').textContent='Graphics';
  menu.querySelector('.nativeOptionsPanel>span').textContent='Driving & sound';
  $('nativeOptionsBack').textContent='Back to garage';
  // Keep the existing settings controls and B / Escape history. Both
  // sections also have a direct pointer exit to the garage.
  const graphics=menu.querySelector('.nativeGraphicsMenu');
  graphics.querySelector('h1').textContent='Settings';
  $('nativeGraphicsPage').textContent='Graphics';
  $('nativeGraphicsBack').textContent='Driving & sound';
  const done=document.createElement('button');
  done.className='graphicsDone';
  done.textContent='Back to garage';
  done.onclick=()=>show('setup');
  graphics.append(done);
  // Translate only the shared loader's technical label. Its real progress
  // and completion still come from loadingScreen.
  const step=$('loadStep');
  new MutationObserver(()=>{
    if(step.textContent==='Preparing imported rivals')step.textContent='Preparing opponents';
  }).observe(step,{childList:true});
  $('loading').insertAdjacentHTML('afterbegin',`
    <section id="raceBrief" hidden>
      <div><h3>Extreme Circuit</h3><h1 id="loadCourse"></h1><b id="loadCar"></b><p id="loadEvent"></p></div>
      <canvas id="loadRoute" width="480" height="204" aria-hidden="true"></canvas>
    </section>`);
  prepareRoom(panel);
  document.querySelector('#paused h1').textContent='Paused';
  document.querySelector('#results h1').textContent='Race finish';
  document.querySelector('.nativeTitle h1').textContent='Extreme Circuit';
  for(const id of ['nativeMusic','pauseMusic','nativeSmoothing','nativeShake','nativeTelemetry']){
    $(id).closest('label').hidden=true;
  }
  for(const row of document.querySelectorAll('.nativePauseGuide tr')){
    if(row.textContent.includes('telemetry'))row.hidden=true;
  }
  function expandCourses(open){
    $('allCourses').setAttribute('aria-expanded',String(open));
    $('allCourses').textContent=open?'Map':'All 9';
    const list=$('circuitList'),selected=list.querySelector('[aria-pressed=true]');
    list.scrollTop=open?0:selected.offsetTop-(list.clientHeight-selected.offsetHeight)/2;
  }
  $('allCourses').onclick=()=>expandCourses($('allCourses').getAttribute('aria-expanded')!=='true');
  const cards=new Map(),tracks=new Map();
  const index=(i,count)=>String(i+1).padStart(2,'0')+' / '+String(count).padStart(2,'0');
  let lapLength=0;
  function raceDistance(){
    const inRoom=$('onlinePanel')?.matches('[data-page=lobby]:not(.hidden)');
    const laps=Number($(inRoom?'netLaps':'lapCount').value);
    const lapLabel=laps+(laps===1?' lap':' laps');
    $('raceLength').textContent=(lapLength*laps/1000).toFixed(2)+' km';
    $('loadEvent').textContent=[$('surface').textContent,lapLabel,$('raceLength').textContent].join('  ·  ');
    $('opponents').hidden=$('gridCount').value==='1';
  }
  // Controller navigation sends a non-bubbling change directly to the field.
  for(const id of ['lapCount','gridCount'])$(id).addEventListener('change',raceDistance);
  for(const id of modernCars){
    const b=document.createElement('button');
    b.dataset.choice=id;
    b.innerHTML=`<canvas id="card-${id}" width="384" height="192"></canvas><small class="cardState">Loading preview</small><span>${names[id]}<b>${number(id)}</b></span>`;
    b.onclick=()=>actions.selectCar(id);
    $('garageGrid').append(b);cards.set(id,b);
  }
  function update({car,course,courseKeys,vehicles,courses,track}){
    if(!tracks.size)courseKeys.forEach((id,i)=>{
      const b=document.createElement('button');
      b.innerHTML=`<small>${String(i+1).padStart(2,'0')}</small>${courses[id].name}`;
      b.dataset.course=id;b.onclick=()=>{expandCourses(false);actions.selectTrack(id);};
      tracks.set(id,b);$('circuitList').append(b);
    });
    for(const [id,b] of cards)b.setAttribute('aria-pressed',String(id===car));
    for(const [id,b] of tracks)b.setAttribute('aria-pressed',String(id===course));
    const list=$('circuitList'),active=tracks.get(course);
    list.scrollTop=active.offsetTop-Math.floor((list.clientHeight-active.offsetHeight)/2);
    $('circuitIndex').textContent=index(courseKeys.indexOf(course),courseKeys.length);
    $('carIndex').textContent=modernCars.includes(car)?index(modernCars.indexOf(car),modernCars.length):'';
    const t=courses[course],v=vehicles[car],stats=ARCADE_BALANCE[car];
    $('circuitName').textContent=$('loadCourse').textContent=t.name;
    $('nativeTitleCircuit').textContent=t.name+'  /  '+v.label;
    $('loadCar').textContent=v.label+number(car);
    $('heroName').textContent=v.label;
    const badge=document.createElement('b');
    badge.textContent=number(car);
    $('heroName').append(badge);
    $('speedMeter').value=Math.round(v.top*3.6);
    $('heroSpeed').textContent=Math.round(v.top*3.6)+' km/h';
    $('sprint').textContent=stats?stats.sprint.toFixed(2)+' s':'—';
    $('sprintMeter').value=stats?3/stats.sprint:0;
    $('surface').textContent=t.snow?'Packed snow':t.gravel?'Gravel':'Asphalt';
    $('lengthKm').textContent=(track.length/1000).toFixed(2)+' km';
    lapLength=track.length;
    raceDistance();
    route($('liveRoute'),nativeCircuitFacts(track),true);
    const ctx=$('loadRoute').getContext('2d');
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.drawImage($('liveRoute'),0,0);
    $('raceBrief').hidden=false;
  }
  // Shared setup handlers blur after a value change. Keep the adjusted row
  // active for repeated D-pad steps until the driver leaves it.
  const editing=()=>$('eventControls').contains(document.activeElement);
  menu.addEventListener('pointerdown',()=>delete menu.dataset.pad);
  menu.addEventListener('keydown',event=>{
    delete menu.dataset.pad;
    if(!event.target.matches('select,input')||event.altKey||event.ctrlKey||event.metaKey)return;
    const code=event.code;
    if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Escape','Enter','KeyQ','KeyE','KeyO','KeyP','KeyG'].includes(code))return;
    event.stopPropagation();event.preventDefault();
    if(!event.repeat)key(code);
  });
  let page='setup';
  function show(next){
    page=['title','options','graphics'].includes(next)?next:'setup';
    menu.dataset.page=page;
    menu.scrollTop=0;
    actions.garage();
    if(page==='options'||page==='graphics')actions.syncGraphics();
    actions.refresh();
    if(next==='track')$('nextCourse').focus();
  }
  $('prevCourse').onclick=()=>actions.cycleTrack(-1);
  $('nextCourse').onclick=()=>actions.cycleTrack(1);
  $('brandHome').onclick=()=>show('title');
  $('nativeTitleStart').onclick=$('nativeOptionsBack').onclick=()=>show('setup');
  $('settingsTab').onclick=$('nativeGraphicsBack').onclick=()=>show('options');
  $('nativeGraphicsPage').onclick=()=>show('graphics');
  $('onlineTab').onclick=()=>$('nativeOnlineSetup').click();
  function key(code,pad=false){
    if(!pad)delete menu.dataset.pad;
    if(page==='setup'&&code==='Escape'&&$('allCourses').getAttribute('aria-expanded')==='true'){
      expandCourses(false);return true;
    }
    if(page==='setup'&&editing()&&code==='Escape'){document.activeElement.blur();return true;}
    if(code==='Escape'){show(page==='graphics'?'options':page==='setup'?'title':'setup');return true;}
    if(page==='title'){if(code==='Enter')show('setup');return true;}
    if(page!=='setup'){
      if(code==='KeyG'&&page==='options')show('graphics');
      else navigateControls(menu.querySelector(page==='options'?'.nativeOptionsPanel':'.nativeGraphicsMenu'),code);
      return true;
    }
    if(code==='KeyL'){$('allCourses').click();return true;}
    if(code==='KeyO'){$('onlineTab').click();return true;}
    if(code==='KeyP'){show('options');return true;}
    if(code==='KeyQ'||code==='KeyE'){actions.cycleTrack(code==='KeyQ'?-1:1);return true;}
    if(code==='Enter'&&(!editing()||!pad)){$('startbtn').click();return true;}
    if(code==='ArrowDown'||code==='ArrowUp'||editing()){
      const row=document.activeElement;
      const handled=navigateControls($('eventControls'),code);
      if(handled){
        if(document.activeElement===document.body&&row!==document.body)row.focus();
        return true;
      }
    }
    if(code==='ArrowLeft'||code==='ArrowRight'){actions.cycleCar(code==='ArrowLeft'?-1:1);return true;}
    return false;
  }
  function gamepad(button){
    menu.dataset.pad='true';
    if(page==='setup'){
      if(button==='LB'||button==='RB')return key(button==='LB'?'KeyQ':'KeyE',true);
      if(button==='VIEW')return key('KeyL',true);
      if(button==='Y')return key('KeyP',true);
      if(button==='MENU'){$('startbtn').click();return true;}
    }
    const code=menuShortcut(button);
    return code?key(code,true):false;
  }
  return {update,show,key,gamepad,prepareCards,get page(){return page;}};
}
