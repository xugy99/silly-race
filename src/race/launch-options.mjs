import {cartoonVehicleKeys} from '../../assets/vehicles/catalog.mjs';
export const STARTUP_DEFAULTS=Object.freeze({
  full:true,grid:8,car:'comet',track:'lake',engine:'arcade',time:'day',
  weather:'clear',laps:3,difficulty:'Normal',items:true,mute:false,
  lowfx:false,blur:true,demo:false,view:'car',mode:'fun',setup:'auto'
});
const trueValues=new Set(['1','on','true']),falseValues=new Set(['0','off','false']);
function boolean(params,key,fallback,bare=false){
  const value=params.get(key)?.trim().toLowerCase();
  if(value===''&&bare||trueValues.has(value))return true;
  if(falseValues.has(value))return false;
  return fallback;
}
function choice(params,key,values,fallback){
  const value=params.get(key);
  return values.includes(value)?value:fallback;
}
export function readLaunchOptions(search,{embedded=false}={}){
  const p=new URLSearchParams(search),d=STARTUP_DEFAULTS;
  const reel=embedded&&boolean(p,'reel',false);
  return {
    full:true,grid:Number(choice(p,'grid',['1','2','3','4','5','6','7','8'],String(d.grid))),car:choice(p,'car',cartoonVehicleKeys,d.car),track:p.get('track')||d.track,
    engine:'arcade',
    time:'day',
    weather:'clear',
    laps:Number(choice(p,'laps',['1','2','3','4','5','8','10'],String(d.laps))),
    difficulty:choice(p,'difficulty',['Easy','Normal','Hard','Expert'],d.difficulty),
    items:boolean(p,'items',d.items),mute:boolean(p,'mute',d.mute,true),
    lowfx:boolean(p,'lowfx',d.lowfx,true),
    blur:boolean(p,'blur',d.blur)&&!boolean(p,'sharp',false,true),
    demo:false,view:choice(p,'view',['car','track'],d.view),
    mode:'fun',
    setup:'auto',
    reel,captureDemo:boolean(p,'cinemaCapture',false),returning:p.get('resume')==='garage',physicsDebug:boolean(p,'physicsDebug',false)
  };
}

// Normal races have eight total cars unless explicitly overridden. The
// original limited solo-practice mode and cinematic chapter cast stay intact.
export function configuredGridSize(options,maxGrid=8){
  return Math.max(1,Math.min(8,maxGrid,options.grid));
}
