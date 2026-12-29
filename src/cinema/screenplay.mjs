import {cartoon} from '../edition.mjs';
// Screen seconds, independent of simulation speed. null stages a match cut
// in the current scene. The breathing beats never extend screen time.
const shot=(car,rig,start,seconds,rate,cast=[],action='',beat='')=>({car,rig,start,seconds,rate,cast:[...new Set(cast)].filter(k=>k!==car),action,beat});
export const tour=cartoon ? {
  lake:[
    shot('comet','bridge',202,.95,1.12,['ember','star','rose']),
    shot('comet','wheel',null,.50,1.32,[],'','impact'),
    shot('comet','cockpit',null,.80,1.20),
    shot('ember','reverse',null,.85,1.24)
  ],
  alpine:[
    shot('abyss','glide',290,.75,1.1,['polo2009','manta','rose']),
    shot('abyss','cockpit',null,.48,1.25),
    shot('abyss','jump',316,1.18,1.13,['polo2009'],'','slow'),
    shot('manta','pursuit',1430,.90,1.12,['abyss','polo2009'],'ice')
  ],
  cape:[
    shot('star','crane',12,.88,1.04,['ember','mazda6','rose','comet','mazda6']),
    shot('star','cockpit',null,.65,1.20),
    shot('mazda6','profile',null,.62,1.21),
    shot('ember','trackside',91,.95,1.25,['star','rose'])
  ],
  blossom:[
    shot('manta','bend',13,.78,1.13,['comet','rose']),
    shot('manta','profile',null,.42,1.26),
    shot('rose','tail',102,1.08,1.10,['comet'],'shield'),
    shot('comet','pursuit',null,.72,1.25)
  ],
  forest:[
    shot('rose','low',24,.84,1.12,['mazda6','polo2009']),
    shot('mazda6','trackside',92,.74,1.21,['rose','rose','polo2009']),
    shot('polo2009','sweep',187,.82,1.2,['manta','mazda6']),
    shot('pelican','wheel',187,.55,1.25,[],'','impact')
  ],
  mesa:[
    shot('abyss','overhead',31,.95,1.17,['polo2009','rose']),
    shot('abyss','cockpit',null,.55,1.15),
    shot('abyss','jump',88,1.10,1.15,['polo2009'],'','slow'),
    shot('polo2009','reverse',null,.65,1.23)
  ],
  city:[
    shot('mazda6','reverse',35,.75,1.20,['mazda6','rose','comet']),
    shot('mazda6','cockpit',null,.55,1.14),
    shot('rose','guard',134,1.06,1.12,['comet'],'shield','ramp'),
    shot('polo2009','trackside',283,.75,1.28,['mazda6','rose'])
  ],
  neon:[
    shot('ember','cockpit',54,.49,1.15,['rose','mazda6']),
    shot('ember','wheel',null,.75,1.26,[],'','impact'),
    shot('star','reverse',368,.84,1.23,['ember','rose']),
    shot('rose','tail',null,.99,1.25)
  ],
  orbit:[
    shot('star','launch',10,.85,1.11,['manta','manta','rose','comet']),
    shot('star','pursuit',48,1.05,1.12,['ember','manta'],'bolt','ramp'),
    shot('star','wheel',null,.45,1.35,[],'','impact'),
    shot('star','finish',15,1.31,1.15,['ember','mazda6','comet','rose','manta'],'','finish')
  ]
} : {
  lake:[
    shot('mclaren','bridge',202,.95,1.12,['ferrari','f1','golf']),
    shot('mclaren','wheel',null,.50,1.32,[],'','impact'),
    shot('mclaren','cockpit',null,.80,1.20),
    shot('ferrari','reverse',null,.85,1.24)
  ],
  alpine:[
    shot('puma','glide',290,.75,1.1,['polo','skoda','golf']),
    shot('puma','cockpit',null,.48,1.25),
    shot('puma','jump',316,1.18,1.13,['skoda'],'','slow'),
    shot('skoda','pursuit',1430,.90,1.12,['puma','polo'],'')
  ],
  cape:[
    shot('f1','crane',12,.88,1.04,['ferrari','mazda6','golf','truck','van']),
    shot('f1','cockpit',null,.65,1.20),
    shot('mazda6','profile',null,.62,1.21),
    shot('ferrari','trackside',91,.95,1.25,['f1','golf'])
  ],
  blossom:[
    shot('mazda6','bend',13,.78,1.13,['truck','golf']),
    shot('mazda6','profile',null,.42,1.26),
    shot('golf','tail',102,1.08,1.10,['truck'],''),
    shot('truck','pursuit',null,.72,1.25)
  ],
  forest:[
    shot('truck','low',24,.84,1.12,['van','skoda']),
    shot('van','trackside',92,.74,1.21,['truck','golf','skoda']),
    shot('skoda','sweep',187,.82,1.2,['polo','mazda6']),
    shot('polo','wheel',187,.55,1.25,[],'','impact')
  ],
  mesa:[
    shot('puma','overhead',31,.95,1.17,['skoda','golf']),
    shot('puma','cockpit',null,.55,1.15),
    shot('puma','jump',88,1.10,1.15,['skoda'],'','slow'),
    shot('skoda','reverse',null,.65,1.23)
  ],
  city:[
    shot('mazda6','reverse',35,.75,1.20,['van','truck']),
    shot('mazda6','cockpit',null,.55,1.14),
    shot('truck','guard',134,1.06,1.12,[],'shield','ramp'),
    shot('van','trackside',283,.75,1.28,['mazda6','golf'])
  ],
  neon:[
    shot('ferrari','cockpit',54,.49,1.15,['golf','mazda6']),
    shot('ferrari','wheel',null,.75,1.26,[],'','impact'),
    shot('f1','reverse',368,.84,1.23,['ferrari','golf']),
    shot('golf','tail',null,.99,1.25)
  ],
  orbit:[
    shot('f1','launch',10,.85,1.11,['skoda','mazda6','golf','truck']),
    shot('f1','pursuit',48,1.05,1.12,['ferrari','skoda'],'','ramp'),
    shot('f1','wheel',null,.45,1.35,[],'','impact'),
    shot('f1','finish',15,1.31,1.15,['ferrari','mazda6','truck','golf'],'','finish')
  ]
};
export const routes=Object.keys(tour);
export const reelSeconds=routes.reduce((sum,key)=>sum+tour[key].reduce((n,s)=>n+s.seconds,0),0);
export const titleSeconds=30-reelSeconds;
export const shotOffset=key=>routes.slice(0,routes.indexOf(key)).reduce((n,k)=>n+tour[k].length,0);
export const chapterCast=key=>[...new Set(tour[key].flatMap(s=>[s.car,...s.cast]))];

const smooth=(a,b,t)=>{const n=Math.max(0,Math.min(1,(t-a)/(b-a)));return n*n*(3-2*n);};
export function shotMotion(shot,clock) {
  const t=Math.max(0,Math.min(1,clock/shot.seconds));
  if(shot.beat==='impact'){
    // A short freeze on the editorial beat, then a speed ramp out.
    const rate=shot.rate*(1-smooth(.22,.34,t)+1.35*smooth(.64,.86,t));
    return {rate,pose:t<.34?t:t<=.64?.34:.34+.66*smooth(.64,1,t)};
  }
  if(shot.beat==='slow')return {rate:shot.rate*(1-.76*Math.exp(-((t-.57)**2)/.038)+.24*smooth(.76,1,t)),pose:t};
  if(shot.beat==='ramp')return {rate:shot.rate*(1-.58*Math.exp(-((t-.47)**2)/.025)+.4*smooth(.62,.95,t)),pose:t};
  if(shot.beat==='finish')return {rate:shot.rate*(1-.68*smooth(.32,.84,t)),pose:t};
  if(['wheel','trackside','reverse'].includes(shot.rig))return {rate:shot.rate*(.9+.28*smooth(0,1,t)),pose:t};
  return {rate:shot.rate,pose:t};
}
