// Each take names a car, camera rig, road sample, screen time, simulation
// speed, surrounding cast and (occasionally) one stunt. A null sample
// keeps the cars moving in the same scene across an edit.
const shot=(car,rig,start,seconds,rate,cast=[],action='')=>({car,rig,start,seconds,rate,cast,action});
export const tour={
  cape:[
    shot('f1','crane',12,4.6,.88,['ferrari','mazda6','golf','comet','van']),
    shot('f1','axle',null,2.3,.55),
    shot('ferrari','reverse',null,3.4,.76)
  ],
  blossom:[
    shot('pelican','profile',13,3.9,.8,['comet','duck']),
    shot('pelican','bend',52,3.3,.83,['manta']),
    shot('duck','tail',102,2.8,.63,['comet'],'egg')
  ],
  forest:[
    shot('truck','low',24,3.8,.9,['van','rally']),
    shot('van','trackside',92,2.9,.74,['golf','rally']),
    shot('rally','sweep',187,3.6,.88,['golf','mazda6'])
  ],
  alpine:[
    shot('rally','glide',290,3.9,.68,['manta','golf']),
    shot('rally','jump',316,3.4,.69,[]),
    shot('manta','pursuit',1430,3.1,.74,['comet','golf'],'ice')
  ],
  mesa:[
    shot('comet','reverse',73,3.3,.84,['golf','manta']),
    shot('golf','jump',212,3.2,.71),
    shot('golf','overhead',312,3.6,.89,['rally','comet','van'])
  ],
  lake:[
    shot('mazda6','bridge',202,4.4,.86,['ferrari','f1','golf']),
    shot('mazda6','profile',null,2.7,.73),
    shot('ferrari','viaduct',null,3.2,.9)
  ],
  city:[
    shot('van','reverse',35,3.5,.83,['truck','comet']),
    shot('truck','guard',134,3.6,.78,['comet'],'shield'),
    shot('mazda6','trackside',283,2.8,.68,['van','golf'])
  ],
  neon:[
    shot('golf','axle',54,2.7,.92,['ferrari','mazda6']),
    shot('ferrari','orbit',368,4.2,.81,['golf']),
    shot('mazda6','tail',538,2.6,1,['f1','ferrari'])
  ],
  orbit:[
    shot('manta','launch',10,4.2,.78,['pelican','duck','comet']),
    shot('f1','pursuit',48,3.2,.77,['ferrari','manta'],'bolt'),
    shot('f1','finish',15,4.5,.97,['ferrari','mazda6','comet','duck','pelican'])
  ]
};
export const routes=Object.keys(tour);
