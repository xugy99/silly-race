export const STARTUP_DEFAULTS=Object.freeze({
  full:false,car:'mclaren',track:'lake',engine:'simcade',time:'day',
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
  const reel=embedded&&boolean(p,'reel',false);
  return {
    full:boolean(p,'full',d.full),car:p.get('car')==='rally'?'skoda':p.get('car')||(reel?'f1':d.car),track:p.get('track')||d.track,
    engine:choice(p,'engine',['arcade','simcade'],reel?'arcade':d.engine),
    time:reel?null:choice(p,'time',['day','dusk','night'],d.time),
    weather:reel?'clear':choice(p,'weather',['clear','rain','snow'],d.weather),
    laps:Number(choice(p,'laps',['1','2','3','4','5','8','10'],String(d.laps))),
    difficulty:choice(p,'difficulty',['Easy','Normal','Hard','Expert'],d.difficulty),
    items:boolean(p,'items',d.items),mute:boolean(p,'mute',d.mute,true),
    lowfx:boolean(p,'lowfx',d.lowfx,true),
    blur:boolean(p,'blur',d.blur)&&!boolean(p,'sharp',false,true),
    demo:boolean(p,'demo',d.demo),view:choice(p,'view',['car','track'],d.view),
    mode:choice(p,'mode',['fun','sport','pro','simulation'],d.mode),
    setup:choice(p,'setup',['auto','tarmac','gravel','snow'],d.setup),
    reel,captureDemo:boolean(p,'cinemaCapture',false),returning:p.get('resume')==='garage',physicsDebug:boolean(p,'physicsDebug',false)
  };
}
