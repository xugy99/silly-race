import {cartoon} from '../edition.mjs';
import {ARCADE_BALANCE} from '../race/arcade-balance.mjs';
import {icon,racerBadge} from './menu-art.js';
// UE SetupPage / Event / CarPage / TrackPage themes and navigation.
// Engine-specific rendering stays with its owning subsystem.
import {nativeCircuitFacts} from "./native-circuit-facts.mjs";
import {nativeCars,nativeCourses} from "./native-menu-catalog.mjs";
import { menuShortcut } from '../race/controller-actions.mjs';
import { navigateControls } from './controller-navigation.mjs';
const $=id=>document.getElementById(id);
const ASSETS='./native-ue/Content/UI/';

const makers={rose:'PIG RACERS',ember:'PIG RACERS',abyss:'PIG RACERS',star:'PIG RACERS',mazda6:'FAW MAZDA / 2008',polo2009:'SHANGHAI VOLKSWAGEN / 2009',golf:'VOLKSWAGEN / MK8',polo:'VOLKSWAGEN',skoda:'ŠKODA',puma:'FORD',mclaren:'McLAREN',ferrari:'FERRARI',f1:'FORMULA RACING',comet:'PIG RACERS',manta:'PIG RACERS',duck:'DUCK',pelican:'PELICAN',van:'VAN',truck:'TRUCK'};
const drive={mazda6:'FWD',polo2009:'FWD',golf:'FWD',polo:'AWD',puma:'AWD',skoda:'AWD',mclaren:'RWD',ferrari:'RWD',f1:'RWD'};
export function route(canvas,facts,bright=cartoon){
  const c=canvas.getContext('2d');
  const span=i=>Math.max(...facts.map.map(p=>p[i]))-Math.min(...facts.map.map(p=>p[i]));
  const orient=span(1)>span(0)?([x,z])=>[z,-x]:p=>p;
  const points=bright?facts.map.map(orient):facts.map;
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,h=Math.max(...zs)-z0;
  const scale=Math.min((canvas.width-32)/Math.max(1,w),(canvas.height-24)/Math.max(1,h));
  const p=v=>[(canvas.width-w*scale)/2+(v[0]-x0)*scale,(canvas.height-h*scale)/2+(v[1]-z0)*scale];
  c.clearRect(0,0,canvas.width,canvas.height);c.beginPath();points.forEach((v,i)=>i?c.lineTo(...p(v)):c.moveTo(...p(v)));c.closePath();c.lineJoin='round';c.lineCap='round';c.strokeStyle=bright?'#132957':'#090c10c0';c.lineWidth=bright?canvas.width/18:10;c.stroke();c.strokeStyle=bright?'#fff7cb':'#090c10c0';c.lineWidth=bright?canvas.width/31:10;c.stroke();c.beginPath();c.arc(...p(orient(facts.start)),9,0,Math.PI*2);c.fillStyle=bright?'#ec102d':'#ff8000';c.fill();c.lineWidth=bright?3:10;c.strokeStyle=bright?'white':'#090c10c0';c.stroke();
}
export function makeNativeMenus(callbacks){
  const menu=$('menu');
  if(cartoon){
    for(const [id,name] of Object.entries({nativeTitleStart:'paw',nativeRace:'flag',nativeOnline:'people',nativeMainOptions:'gear',nativeQuit:'back',nativeOnlineSetup:'people'})){
      $(id).insertAdjacentHTML('afterbegin',icon(name));
    }
    $('startbtn').innerHTML=icon('flag')+' START RACE '+icon('flag');
  }
  let selected=0,previous='setup',page='setup',paintIndex=0;
  const labels={title:'TITLE',graphics:'GRAPHICS',setup:'RACE SETUP',main:'MAIN MENU',garage:'CHOOSE CAR',track:'CHOOSE CIRCUIT',track3d:'3D TRACK + CAR',event:'CONFIGURE RACE',options:'OPTIONS'};
  if(cartoon)Object.assign(labels,{title:'TITLE',graphics:'GRAPHICS',setup:'RACE SETUP',main:'MAIN MENU',garage:'SELECT CAR',track:'CHOOSE CIRCUIT',track3d:'3D TRACK + CAR',event:'RACE SETUP',options:'OPTIONS'});
  function show(next){
    if(next==='options'&&page!=='graphics')previous=page;
    page=next;menu.dataset.page=next;$('nativePageTitle').textContent=labels[next];
    if(next==='garage')callbacks.garage();
    if(next==='track')callbacks.garage();
    if(next==='track3d')callbacks.track();
    if(next==='setup'||next==='title'||next==='main'||next==='options'||next==='graphics')callbacks.garage();
    if(next==='options'||next==='graphics')callbacks.syncGraphics();
    $('nativeHints').innerHTML=next==='setup'?'<kbd>↑ ↓ / D-PAD</kbd> Focus / change <kbd>Enter / A</kbd> Configure <kbd>P / RB</kbd> Garage <kbd>LB</kbd> Options <kbd>Esc / B</kbd> Back':next==='garage'?'<kbd>← →</kbd> Car <kbd>↑ ↓</kbd> Paint <kbd>Enter / A</kbd> Confirm <kbd>Esc / B</kbd> Back':next==='title'?'<kbd>Enter / A</kbd> Start':next==='track'?'<kbd>← →</kbd> Circuit <kbd>Y</kbd> 3D <kbd>Enter / A</kbd> Confirm <kbd>Esc / B</kbd> Back':'<kbd>↑ ↓ / D-PAD</kbd> Move <kbd>← →</kbd> Change <kbd>Enter / A</kbd> Select <kbd>Esc / B</kbd> Back';
    focus(selected);
    callbacks.refresh();
  }
  function focus(index){
    selected=(index+3)%3;
    $('nativeConfigure').classList.toggle('focus',selected===2);
    $('nativeCarChoice').classList.toggle('focus',selected===0);$('nativeTrackChoice').classList.toggle('focus',selected===1);
  }
  function update({car,course,carKeys,courseKeys,vehicles,courses,track}){
    const v=vehicles[car],t=courses[course],carInfo=nativeCars[car]||{maker:makers[car]||'Silly Race',name:v.label,class:cartoon?'Racer':'Road',drive:'',story:'Ready for the next adventure!'},trackInfo=nativeCourses[course];
    const carLabel=k=>nativeCars[k]?.name??vehicles[k].label;
    $('nativeTitleCircuit').textContent=t.name.toUpperCase();$('nativeMainCar').textContent=carInfo.name;$('nativeMainTrack').textContent=t.name;
    $('nativeMaker').textContent=makers[car]||v.label;
    $('nativeCarName').textContent=carInfo.name.toUpperCase();
    $('nativeCarName').style.fontSize=carInfo.name.length>27?'41px':'52px';
    if(cartoon){
      $('nativeSpecs').textContent=[Math.round(v.top*3.6)+' km/h',carInfo.class].filter(Boolean).join('   /   ');
    }else{
      $('nativeSpecs').textContent=[v.kw+' kW',drive[car],v.mass+' kg'].filter(Boolean).join('   /   ');
    }
    $('nativeTrackName').textContent=t.name;
    $('nativeTrackInfo').textContent=[(track.length/1000).toFixed(2)+' km',t.snow?'SNOW':t.gravel?'GRAVEL':'ASPHALT',t.night?'NIGHT':''].filter(Boolean).join('   /   ');
    $('nativeEventTrack').textContent=t.name.toUpperCase();$('nativeEventCar').textContent=carInfo.name.toUpperCase();
    const neighbor=(keys,key,d)=>keys[(keys.indexOf(key)+d+keys.length)%keys.length];
    for(const [id,k] of [['nativeCarPrev',neighbor(carKeys,car,-1)],['nativeCarCurrent',car],['nativeCarNext',neighbor(carKeys,car,1)]])$(id).textContent=carLabel(k);
    for(const [id,k] of [['nativeTrackPrev',neighbor(courseKeys,course,-1)],['nativeTrackCurrent',course],['nativeTrackNext',neighbor(courseKeys,course,1)]])$(id).textContent=courses[k].name;
    const facts=nativeCircuitFacts(track);
    if(cartoon){
      for(const canvas of menu.querySelectorAll('.courseShot'))canvas.hidden=canvas.dataset.course!==course;
    }
    route($('nativeRoute'),facts);
    route($('nativeDetailRoute'),facts);
    if(cartoon){
      route($('cartoonEventRoute'),facts);
      $('nativeDetailMeta').textContent=page==='track'?(trackInfo.place+' / '+trackInfo.surface).toUpperCase():(carInfo.maker||'Silly Race').toUpperCase();
    }else{
      $('nativeDetailMeta').textContent=page==='track'?(trackInfo.place+' / '+trackInfo.surface).toUpperCase():carInfo.maker.toUpperCase();
    }
    $('nativeDetailTitle').textContent=(page==='track'?t.name:carInfo.name).toUpperCase();
    $('nativeDetailStory').textContent=page==='track'?trackInfo.story:carInfo.story;
    if(cartoon){
      const details=v.balance?[['ACCELERATION',ARCADE_BALANCE[car].sprint.toFixed(2),'s 0–100'],['HANDLING',Math.round(100*v.mu/1.27),'%'],['BRAKING',Math.round(100*v.brakeMu/1.35),'%'],['TOP SPEED',Math.round(v.top*3.6),'km/h'],['GEARS',carInfo.gears??'—','']]:[['POWER',v.kw,'kW'],['MASS',v.mass,'kg'],['POWER PER TONNE',Math.round(v.kw*1000/v.mass),'kW'],['TOP SPEED',Math.round(v.top*3.6),'km/h'],['GEARS',carInfo.gears??'—','']];
      $('nativeCarFacts').replaceChildren(...details.map(([name,value,unit])=>{const el=document.createElement('div');el.innerHTML='<span>'+name+'</span><strong>'+value+' <small>'+unit+'</small></strong>';if(['POWER','MASS','TOP SPEED','ACCELERATION','HANDLING'].includes(name)){el.insertAdjacentHTML('afterbegin',icon(({POWER:'power',MASS:'mass','TOP SPEED':'speed',ACCELERATION:'power',HANDLING:'gear',BRAKING:'speed'})[name]));const meter=document.createElement('i');meter.className='cartoonStatMeter';meter.style.setProperty('--value',Math.min(100,Math.max(8,(name==='ACCELERATION'?100*3/Number(value):100*Number(value)/({POWER:400,MASS:1800,'TOP SPEED':350,HANDLING:100,BRAKING:100}[name]))))+'%');el.append(meter);}return el;}));
      const driveLine=document.createElement('p');driveLine.textContent=(carInfo.drive||'').toUpperCase();driveLine.className='nativeDriveLine';$('nativeCarFacts').append(driveLine);
    }else{
      $('nativeTrackDetailPhoto').src=ASSETS+'TrackPreviews/'+course+'.jpg';
      const details=[['POWER',v.kw,'kW'],['MASS',v.mass,'kg'],['POWER PER TONNE',Math.round(v.kw*1000/v.mass),'kW'],['TOP SPEED',Math.round(v.top*3.6),'km/h'],['GEARS',carInfo.gears??'—','']];
      $('nativeCarFacts').replaceChildren(...details.map(([name,value,unit])=>{const el=document.createElement('div');el.innerHTML='<span>'+name+'</span><strong>'+value+' <small>'+unit+'</small></strong>';return el;}));
      const driveLine=document.createElement('p');driveLine.textContent=(carInfo.drive||'').toUpperCase();driveLine.className='nativeDriveLine';$('nativeCarFacts').append(driveLine);
    }
    $('nativeTrackFacts').replaceChildren(...[['LAP LENGTH',(facts.length/1000).toFixed(2)+' km'],['CORNERS',facts.corners],['LONGEST STRAIGHT',Math.round(facts.straight).toLocaleString('en-US')+' m'],['CLIMB PER LAP',Math.round(facts.climb)+' m']].map(([name,value])=>{const el=document.createElement('div');el.innerHTML='<span>'+name+'</span><strong>'+value+'</strong>';return el;}));
    const heights=facts.elevation,lo=facts.minZ,hi=facts.maxZ,chart=$('nativeElevation'),ctx=chart.getContext('2d');
    ctx.clearRect(0,0,chart.width,chart.height);ctx.beginPath();heights.forEach((h,i)=>{const x=i/(heights.length-1)*chart.width,y=chart.height-3-(h-lo)/Math.max(1,hi-lo)*(chart.height-6);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.strokeStyle='#ff8000';ctx.lineWidth=3;ctx.stroke();$('nativeElevationRange').textContent=(hi-lo).toFixed(1)+' m';
    const strip=$('nativeDetailStrip'),keys=page==='track'?courseKeys:carKeys;
    if(cartoon){
      strip.replaceChildren(...keys.map(k=>{const button=document.createElement('button');button.textContent=page==='track'?courses[k].name:carLabel(k);button.dataset.choice=k;button.setAttribute('aria-pressed',String(k===(page==='track'?course:car)));const sub=document.createElement('small');sub.textContent=page==='track'?nativeCourses[k]?.surface:nativeCars[k]?.class??'Road';button.append(sub);
        if(page==='garage')button.insertAdjacentHTML('afterbegin',racerBadge(k));
        button.classList.toggle('active',k===(page==='track'?course:car));button.onclick=()=>page==='track'?callbacks.selectTrack(k):callbacks.selectCar(k);return button;}));
    }else{
      strip.replaceChildren(...keys.map(k=>{const button=document.createElement('button');button.textContent=page==='track'?courses[k].name:carLabel(k);const sub=document.createElement('small');sub.textContent=page==='track'?nativeCourses[k]?.surface:nativeCars[k]?.class??'Road';button.append(sub);button.classList.toggle('active',k===(page==='track'?course:car));button.onclick=()=>page==='track'?callbacks.selectTrack(k):callbacks.selectCar(k);return button;}));
    }

    $('nativePaintChips').classList.toggle('hidden',v.fixedPaint===true||callbacks.paintDisabled(car));
    $('nativeRallyAutoRow').classList.toggle('hidden',!$('pumaSetupOption').classList.contains('hidden'));
  }
  const choose=(which,d)=>{focus(which);(which===0?callbacks.cycleCar:callbacks.cycleTrack)(d);};
  for(const [id,fn] of Object.entries({
    nativeCarPrev:()=>choose(0,-1),nativeCarNext:()=>choose(0,1),nativeCarCurrent:()=>show('garage'),
    nativeTrackPrev:()=>choose(1,-1),nativeTrackNext:()=>choose(1,1),nativeTrackCurrent:()=>show('track'),
    ...(cartoon ? {
      cartoonDetailContinue:()=>show(page==='track'?'event':'setup'),cartoonEventPrev:()=>callbacks.cycleTrack(-1),cartoonEventNext:()=>callbacks.cycleTrack(1),nativeConfigure:()=>show('event'),nativeEventBack:()=>show('setup'),nativeMenu:()=>show('main'),
    } : {
      nativeConfigure:()=>show('event'),nativeEventBack:()=>show('setup'),nativeMenu:()=>show('main'),
    }),
    nativeTitleStart:()=>show('main'),nativeQuit:()=>show('title'),nativeRace:()=>show('setup'),nativeGarage:()=>show('garage'),nativeCarPage:()=>show('garage'),nativeTrackPage:()=>show('track'),nativeTrack3D:()=>show('track3d'),
    nativeOptions:()=>show('options'),nativeMainOptions:()=>show('options'),nativeOptionsBack:()=>show(previous),nativeGraphicsPage:()=>show('graphics'),nativeGraphicsBack:()=>show('options'),
    nativeWatch:()=>{$('watchDemo').click();show('setup');}
  }))$(id).onclick=fn;
  function key(code){
    if(code==='Escape'){show(page==='title'?'main':page==='main'?'title':page==='setup'?'main':page==='graphics'?'options':page==='options'?previous:'setup');return true;}
    if(page==='title'&&code==='Enter'){show('main');return true;}
    if(page==='options'&&code==='KeyG'){show('graphics');return true;}
    if(code==='KeyP'){show(page==='garage'?'setup':'garage');return true;}
    if(page==='setup'){
      if(code==='ArrowUp'||code==='ArrowDown'){focus(selected+(code==='ArrowUp'?-1:1));return true;}
      if(code==='ArrowLeft'||code==='ArrowRight'||code==='KeyA'||code==='KeyD'){if(selected<2)choose(selected,code==='ArrowLeft'||code==='KeyA'?-1:1);return true;}
      if(code==='Enter'){show('event');return true;}
    }
    if(page==='garage'&&code==='Enter'){show('setup');return true;}
    if(page==='track'&&(code==='ArrowLeft'||code==='ArrowRight')){callbacks.cycleTrack(code==='ArrowLeft'?-1:1);return true;}
    if(['track','track3d'].includes(page)&&code==='Enter'){show('event');return true;}
    if(page==='main'){
      const buttons=[...menu.querySelectorAll('.nativeMain button')].filter(b=>!cartoon||b.getClientRects().length),i=buttons.indexOf(document.activeElement);
      if(code==='ArrowUp'||code==='ArrowDown'){buttons[(i+(code==='ArrowUp'?-1:1)+buttons.length)%buttons.length].focus();return true;}
      if(code==='Enter'){(i>=0?buttons[i]:buttons[0]).click();return true;}
    }
    if(page==='event'&&code==='Enter'){callbacks.start();return true;}
    if(!cartoon&&page==='event'&&code==='KeyG'){
      if(!$('sdkAssistSettings').classList.contains('hidden')){$('sdkAssistSettings').open=!$('sdkAssistSettings').open;}
      return true;
    }
    if(page==='event'&&['ArrowUp','ArrowDown'].includes(code)){
      const rows=[...document.querySelectorAll('#raceSetup select,#raceSetup input:not([type=range]),#raceSetup summary,#startbtn')].filter(el=>el.getClientRects().length&&!el.disabled);
      const i=rows.indexOf(document.activeElement);rows[(i+(code==='ArrowUp'?-1:1)+rows.length)%rows.length]?.focus();return true;
    }
    return false;
  }
  const paintColors=[['Factory',null],['Racing Red','#c81218'],['Papaya','#ff8000'],['Solar Yellow','#f5ba18'],['British Green','#1b613e'],['Riviera Blue','#2497c6'],['Midnight Blue','#1b315e'],['Violet','#7745a6'],['Pearl White','#e6e6e0'],['Graphite','#4a4d52']];
  paintColors.forEach(([name,color])=>{const button=document.createElement('button');button.title=name;button.style.background=color||'#ff8000';button.textContent=color?'':'F';button.onclick=()=>{if(!$('paintColor').disabled){callbacks.paint(color);$('nativePaintName').textContent=name;}};$('nativePaintChips').lastElementChild.append(button);});
  focus(0);
  function gamepad(button){
    const code=menuShortcut(button);
    if(button==='RB'){
      if(page==='options'||page==='graphics'){show(page==='options'?'graphics':'options');return true;}
      if(page==='setup'||page==='garage'){show(page==='setup'?'garage':'setup');return true;}
    }
    if(button==='LB'&&page==='setup'){show('options');return true;}
    if(page==='track'&&button==='Y'){show('track3d');return true;}
    if(!code)return false;
    if(page==='garage'&&(code==='ArrowLeft'||code==='ArrowRight')){
      callbacks.cycleCar(code==='ArrowLeft'?-1:1);return true;
    }
    if(page==='garage'&&(code==='ArrowUp'||code==='ArrowDown')){
      const chips=[...$('nativePaintChips').querySelectorAll('button')];
      if(!chips.length||$('nativePaintChips').classList.contains('hidden'))return true;
      paintIndex=(paintIndex+(code==='ArrowUp'?-1:1)+chips.length)%chips.length;
      chips[paintIndex].click();chips[paintIndex].focus();return true;
    }
    if(['options','graphics','event'].includes(page)&&code!=='Escape'){
      const root=page==='options'?' .nativeOptionsPanel':page==='graphics'?' .nativeGraphicsMenu':' #raceSetup';
      return navigateControls(cartoon&&page==='event'?menu:menu.querySelector(root),code);
    }
    if(page==='setup'&&code==='Enter'){
      show('event');return true;
    }
    return key(code);
  }
  return {show,update,key,gamepad,get page(){return page;}};
}
