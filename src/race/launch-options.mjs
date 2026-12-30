import {modern,modernCars,arcade,realCars,practiceCars} from '../edition.mjs';
import {cartoonVehicleKeys} from '../../assets/vehicles/catalog.mjs';
export const STARTUP_DEFAULTS=Object.freeze(arcade ? {
  full:true,grid:modern?modernCars.length:8,car:'comet',track:'lake',engine:'arcade',time:'day',
  weather:'clear',laps:3,difficulty:'Normal',items:true,mute:false,
  lowfx:false,blur:true,demo:false,view:'car',mode:'fun',setup:'auto'
} : {
  full:true,grid:8,car:'mclaren',track:'lake',engine:'simcade',time:'day',
  weather:'clear',laps:3,difficulty:'Normal',items:true,mute:false,
  lowfx:false,blur:true,demo:true,view:'car',mode:'sport',setup:'auto'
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
  const reel=!modern&&embedded&&boolean(p,'reel',false);
  const requested=p.get('car')==='rally'?'skoda':p.get('car');
  const roster=reel||boolean(p,'full',d.full)?realCars:[...practiceCars,'polo2009'];
  const allowedCar=roster.includes(requested)?requested:(reel?'f1':d.car);
  return {
    ...(arcade ? {
      full:true,grid:Math.min(modern?modernCars.length:8,Number(choice(p,'grid',['1','2','3','4','5','6','7','8'],String(d.grid)))),
      car:choice(p,'car',modern?modernCars:cartoonVehicleKeys,d.car),track:p.get('track')||d.track,
      engine:'arcade',
      time:'day',
      weather:'clear',
    } : {
      full:boolean(p,'full',d.full),grid:Number(choice(p,'grid',['1','2','3','4','5','6','7','8','9','10','11'],String(d.grid))),
      car:allowedCar,track:p.get('track')||d.track,
      engine:choice(p,'engine',['arcade','simcade'],reel?'arcade':d.engine),
      time:reel?null:choice(p,'time',['day','dusk','night'],d.time),
      weather:reel?'clear':choice(p,'weather',['clear','rain','snow'],d.weather),
    }),
    laps:Number(choice(p,'laps',['1','2','3','4','5','8','10'],String(d.laps))),
    difficulty:choice(p,'difficulty',['Easy','Normal','Hard','Expert'],d.difficulty),
    items:boolean(p,'items',d.items),mute:boolean(p,'mute',d.mute,true),
    lowfx:boolean(p,'lowfx',d.lowfx,true),
    blur:boolean(p,'blur',d.blur)&&!boolean(p,'sharp',false,true),
    ...(arcade ? {
      demo:false,view:choice(p,'view',['car','track'],d.view),
      mode:'fun',
      setup:'auto',
    } : {
      demo:boolean(p,'demo',d.demo),view:choice(p,'view',['car','track'],d.view),
      mode:choice(p,'mode',['fun','sport','pro','simulation'],d.mode),
      setup:choice(p,'setup',['auto','tarmac','gravel','snow'],d.setup),
    }),
    reel,captureDemo:boolean(p,'cinemaCapture',false),returning:p.get('resume')==='garage',physicsDebug:boolean(p,'physicsDebug',false)
  };
}

// Normal races have eight total cars unless explicitly overridden. The
// original limited solo-practice mode and cinematic chapter cast stay intact.
export function configuredGridSize(options,maxGrid=arcade?8:11){
  if(arcade)return Math.max(1,Math.min(modern?modernCars.length:8,maxGrid,options.grid));
  return options.reel?maxGrid:options.full?Math.min(maxGrid,options.grid):1;
}
