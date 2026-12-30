import * as T from 'three';
import {menuShortcut} from '../race/controller-actions.mjs';
import {ARCADE_BALANCE} from '../race/arcade-balance.mjs';
import {nativeCircuitFacts} from './native-circuit-facts.mjs';
import {route} from './native-menus.js';
import {navigateControls} from './controller-navigation.mjs';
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
    for(const id of modernCars){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!active())break;
      const car=await load(id);
      try{
        if(!active())break;
        scene.add(car.group);
        camera.position.set(4.11,1.97,-4.15);
        camera.lookAt(0,.56,0);
        const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
        try{
          renderer.setClearAlpha(0);renderer.setRenderTarget(target);
          renderer.render(scene,camera);
          renderer.readRenderTargetPixels(target,0,0,384,192,data);
        }finally{renderer.setRenderTarget(previous);renderer.setClearAlpha(alpha);}
        const canvas=$('card-'+id);
        canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),384,192),0,0);
        canvas.dataset.ready='true';
      }finally{release(car);}
    }
  }catch(error){console.error('Car selector preview',error);}
  finally{target.dispose();}
}

export function makeMenu(actions){
  const menu=$('menu');
  // Move existing controls so shared input, setup, loading and online handlers
  // continue to own their state. One page covers main, event, car and track.
  const panel=document.createElement('section');
  panel.id='extreme';
  panel.innerHTML=`
    <nav><button id="brandHome" aria-label="Title"></button><strong>EXTREME CIRCUIT <i>❯❯</i></strong>
      <button id="soloTab">Solo</button><button id="onlineTab">Online</button><button id="settingsTab">Settings</button></nav>
    <aside class="eventBoard"><h3>Event setup</h3><h1 id="eventName"></h1><div id="eventControls"></div>
      <h3>Selected car</h3><h1 id="heroName"></h1>
      <div class="dataLine">Top speed <b id="heroSpeed"></b></div><meter id="speedMeter" min="0" max="360"></meter>
      <div class="dataLine">0–100 · Asphalt <b id="sprint"></b></div><meter id="sprintMeter" min="0" max="1"></meter>
    </aside>
    <aside class="routeBoard"><h3>Circuit</h3>
      <div class="routeHeading"><button id="prevCourse" aria-label="Previous circuit">‹</button><h1 id="circuitName"></h1><button id="nextCourse" aria-label="Next circuit">›</button></div>
      <canvas id="liveRoute" width="480" height="188" aria-label="Selected circuit layout"></canvas>
      <div class="dataLine"><b id="surface"></b><b id="lengthKm"></b></div>
      <div id="circuitList" aria-label="Circuit selection"></div>
    </aside>
    <footer><div class="selectorLabel">Select car <small>← → Car &nbsp; / &nbsp; Q E or LB RB Circuit &nbsp; / &nbsp; ↑ ↓ Setup &nbsp; / &nbsp; P or Y Settings &nbsp; / &nbsp; O or X Online &nbsp; / &nbsp; Enter or A Start</small></div>
      <div id="garageGrid"></div></footer>`;
  menu.append(panel);
  panel.append($('carStage'));
  $('eventControls').append($('raceSetup'));
  panel.querySelector('.routeBoard').append($('startbtn'));
  $('startbtn').textContent='Start race  »';
  document.querySelector('#paused h1').textContent='Paused';
  document.querySelector('#results h1').textContent='Race finish';
  document.querySelector('.nativeTitle h1').textContent='Extreme Circuit';
  for(const id of ['nativeMusic','pauseMusic','nativeSmoothing','nativeShake','nativeTelemetry']){
    $(id).closest('label').hidden=true;
  }
  for(const row of document.querySelectorAll('.nativePauseGuide tr')){
    if(row.textContent.includes('telemetry'))row.hidden=true;
  }
  const cards=new Map(),tracks=new Map();
  for(const id of modernCars){
    const b=document.createElement('button');
    b.dataset.choice=id;
    b.innerHTML=`<canvas id="card-${id}" width="384" height="192"></canvas><span>${names[id]}<b>${number(id)}</b></span>`;
    b.onclick=()=>actions.selectCar(id);
    $('garageGrid').append(b);cards.set(id,b);
  }
  function update({car,course,courseKeys,vehicles,courses,track}){
    if(!tracks.size)courseKeys.forEach((id,i)=>{
      const b=document.createElement('button');
      b.innerHTML=`<small>${String(i+1).padStart(2,'0')}</small>${courses[id].name}`;
      b.dataset.course=id;b.onclick=()=>actions.selectTrack(id);
      tracks.set(id,b);$('circuitList').append(b);
    });
    for(const [id,b] of cards)b.setAttribute('aria-pressed',String(id===car));
    for(const [id,b] of tracks)b.setAttribute('aria-pressed',String(id===course));
    const list=$('circuitList'),active=tracks.get(course);
    list.scrollTop=active.offsetTop-2*active.offsetHeight;
    const t=courses[course],v=vehicles[car],stats=ARCADE_BALANCE[car];
    $('circuitName').textContent=$('eventName').textContent=t.name;
    $('heroName').textContent=v.label+number(car);
    $('speedMeter').value=Math.round(v.top*3.6);
    $('heroSpeed').textContent=Math.round(v.top*3.6)+' km/h';
    $('sprint').textContent=stats?stats.sprint.toFixed(2)+' s':'—';
    $('sprintMeter').value=stats?3/stats.sprint:0;
    $('surface').textContent=t.snow?'Packed snow':t.gravel?'Gravel':'Asphalt';
    $('lengthKm').textContent=(track.length/1000).toFixed(2)+' km';
    route($('liveRoute'),nativeCircuitFacts(track),true);
  }
  let page='setup';
  function show(next){
    page=['title','options','graphics'].includes(next)?next:'setup';
    menu.dataset.page=page;
    actions.garage();
    if(page==='options'||page==='graphics')actions.syncGraphics();
    actions.refresh();
    if(next==='track')$('nextCourse').focus();
  }
  $('prevCourse').onclick=()=>actions.cycleTrack(-1);
  $('nextCourse').onclick=()=>actions.cycleTrack(1);
  $('brandHome').onclick=()=>show('title');
  $('nativeTitleStart').onclick=$('soloTab').onclick=$('nativeOptionsBack').onclick=()=>show('setup');
  $('settingsTab').onclick=$('nativeGraphicsBack').onclick=()=>show('options');
  $('nativeGraphicsPage').onclick=()=>show('graphics');
  $('onlineTab').onclick=()=>$('nativeOnlineSetup').click();
  function key(code){
    if(code==='Escape'){show(page==='graphics'?'options':page==='setup'?'title':'setup');return true;}
    if(page==='title'){if(code==='Enter')show('setup');return true;}
    if(page!=='setup'){
      if(code==='KeyG'&&page==='options')show('graphics');
      else navigateControls(menu.querySelector(page==='options'?'.nativeOptionsPanel':'.nativeGraphicsMenu'),code);
      return true;
    }
    if(code==='KeyO'){$('onlineTab').click();return true;}
    if(code==='KeyP'){show('options');return true;}
    if(code==='KeyQ'||code==='KeyE'){actions.cycleTrack(code==='KeyQ'?-1:1);return true;}
    if(code==='ArrowDown'||code==='ArrowUp'||$('eventControls').contains(document.activeElement)){
      const result=navigateControls($('eventControls'),code);
      if(result)return true;
    }
    if(code==='ArrowLeft'||code==='ArrowRight'){actions.cycleCar(code==='ArrowLeft'?-1:1);return true;}
    if(code==='Enter'){$('startbtn').click();return true;}
    return false;
  }
  function gamepad(button){
    if(page==='setup'){
      if(button==='LB'||button==='RB')return key(button==='LB'?'KeyQ':'KeyE');
      if(button==='Y')return key('KeyP');
      if(button==='MENU'){$('startbtn').click();return true;}
      if(button==='B'&&$('eventControls').contains(document.activeElement)){document.activeElement.blur();return true;}
    }
    const code=menuShortcut(button);
    return code?key(code):false;
  }
  return {update,show,key,gamepad,prepareCards,get page(){return page;}};
}
