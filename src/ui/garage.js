import { clamp } from '../shared/math.js';

const byId=id=>document.getElementById(id);

// The browser scales one flat picture. No camera or GPU buffer changes size.
export const WIDTH=1280, HEIGHT=720;
export function fitScreen(){
  const screen=byId('screen');
  // Older browsers need a fallback for dividing two lengths in CSS.
  if(getComputedStyle(screen).getPropertyValue('--fit'))return;
  const fit=()=>screen.style.setProperty('--fit',Math.min(innerWidth/WIDTH,innerHeight/HEIGHT));
  fit();
  window.addEventListener('resize',fit);
}

export function showSpecs(vehicle,gravel,index,total){
  const name=byId('carName');
  const label=vehicle.label;
  name.textContent=vehicle.displayName??(label.length>10?label.replace(' ','\n'):label);
  if(total>1)byId('vehicleNumber').textContent='Car '+String(index+1).padStart(2,'0')+' / '+total;
  byId('topSpeed').textContent=Math.round(vehicle.top*3.6);
  byId('weight').textContent=vehicle.mass;
  byId('power').textContent=vehicle.kw;
  const bar=(id,value)=>byId(id).style.setProperty('--value',clamp(value*100,5,100)+'%');
  bar('acceleration',vehicle.accel/12);
  bar('grip',vehicle.grip/(gravel?10:24));
}

export function bindHelp(menu){
  const help=byId('help'),panel=byId('controls');
  function toggle(open){
    help.setAttribute('aria-expanded',String(open));
    panel.classList.toggle('hidden',!open);
  }
  help.onclick=()=>toggle(panel.classList.contains('hidden'));
  menu.addEventListener('pointerdown',event=>{
    if(!event.target.closest('#controls,#help'))toggle(false);
  });
  window.addEventListener('keydown',event=>{if(event.code==='Escape')toggle(false);});
}

// Each stage owns a range. Use actual bytes within the large model download,
// and report completion only after drawing the first frame behind the cover.
export function loadingScreen(menu){
  const overlay=byId('loading'),step=byId('loadStep'),bar=byId('loadBar'),percent=byId('percent');
  function report(value,label){
    bar.value=Math.floor(value);
    percent.textContent=bar.value+'%';
    step.textContent=label;
  }
  return {
    get active(){return !overlay.classList.contains('hidden');},
    begin(label){
      menu.inert=true;
      overlay.classList.remove('hidden');
      report(0,label);
    },
    report,
    model(event,label,start=20,span=60){
      if(event.total>0)report(start+span*event.loaded/event.total,
        (event.loaded===event.total?'Unpacking ':'Loading ')+label);
    },
    async reveal(){
      report(100,'Ready');
      await nextPaint();
      overlay.classList.add('hidden');
      menu.inert=false;
    }
  };
}

// Background tabs may stop receiving animation-frame callbacks entirely.
export function nextPaint(){
  return new Promise(resolve=>{
    let first,second,done=false;
    const finish=()=>{
      if(done)return;
      done=true;
      clearTimeout(timeout);
      if(first!==undefined)cancelAnimationFrame(first);
      if(second!==undefined)cancelAnimationFrame(second);
      resolve();
    };
    const timeout=setTimeout(finish,300);
    first=requestAnimationFrame(()=>{second=requestAnimationFrame(finish);});
  });
}

// The scene builders issue all their image requests synchronously. Three's
// counters include earlier loads, so subtract the count at the first request.
export async function loadCourse(manager,build,report){
  const {onStart,onProgress,onLoad,onError}=manager;
  try{
    await new Promise((resolve,reject)=>{
      let baseline;
      manager.onStart=(_,loaded)=>{baseline=loaded;};
      manager.onProgress=(_,loaded,total)=>report(42+48*(loaded-baseline)/(total-baseline),'Loading track textures');
      manager.onLoad=resolve;
      manager.onError=url=>reject(new Error('Could not load '+url));
      build();
      report(42,'Loading track textures');
      if(baseline===undefined)resolve();
    });
  }finally{
    Object.assign(manager,{onStart,onProgress,onLoad,onError});
  }
}
