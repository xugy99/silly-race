import {profile as activeProfile} from '../edition.mjs';
import {balancedProfile} from '../race/arcade-balance.mjs';
import {cartoonRacerNames} from './cartoon-names.mjs';
import {cartoonVehicleKeys} from '../../assets/vehicles/catalog.mjs';
import {polo2009} from '../simcade/presets/polo2009.js';
import {mazda6} from '../simcade/presets/mazda6.js';
import { DATA, limits, onSurface } from '../race/vehicle-physics.mjs';

const gg=mazda6.chassis.dimensions;
const poloRoad=polo2009.chassis.dimensions;
export const BASE_VEHICLE_ORDER = activeProfile.presentation.selectable;

// Length, body width (without mirrors) and height in metres. The last
// three values, when present, are the original shell measurements. Only
// the shell is fitted. Wheel spacing and tire radius stay in world metres.
// See the game guide for the reference models and measurement boundaries.
export const DIMENSIONS = {
  f1:      [5.625,2,1.134,           5.625,2,1.454],
  mclaren: [5.498,2,1.133],
  puma:    [4.289,1.875,1.430],
  ferrari: [4.565,1.958,1.187,       4.665,2.038,1.202],
  mazda6:  [gg.lengthM,gg.widthM,gg.heightM],
  polo2009:[poloRoad.lengthM,poloRoad.widthM,poloRoad.heightM],
  golf:    [4.287,1.789,1.463,       4.306,1.870,1.458],
  van:     [5.212,1.994,1.768,       5.149,2.072,1.851],
  truck:   [8.547,2.550,3.511,       8.547,2.649,3.133],
  polo:    [3.976,1.820,1.356],
  skoda:   [3.994,1.820,1.430],
  comet:   [3.261,2.052,1.770],
  manta:   [3.582,2.120,1.770],
  rose:    [4.05,2.22,1.20],
  ember:   [4.10,2.20,1.20],
  abyss:   [4.08,2.23,1.30],
  star:    [4.20,2.21,1.14],
  duck:    [2.222,1.260,1.737],
  pelican: [2.721,1.060,2.578],
};

// Visual dimensions and default paint for each vehicle. Physics comes from DATA.
const artFor = arcade => ({
  pelican: {
    ...(arcade ? { label: 'Pelican Sprint', tint: 0x08b8ac, } : { label: 'Pelican Sprint', tint: 0x00bca7, }),
    smoke: 4, smokeCol: [0.78,0.87,0.99], exhaust: [0,0.6,1.12],
    wheelX: 0.41, wheelFZ: -0.79, wheelRZ: 0.79,
    cock: [1.89,-0.355], wheelC: [1.3,-0.72],
  },
  f1: {
    label: 'F1 Prototype', tint: 0xe10600,
    smoke: 6, smokeCol: [0.35,0.35,0.38], exhaust: [0,0.5,2.5],
    wheelX: .7875, wheelFZ: -1.78, wheelRZ: 1.82,
    cock: [1.11,-0.26], wheelC: [0.79,-0.28],
  },
  ferrari: {
    label: 'Ferrari GT', tint: 0xd8182c,
    smoke: 7, smokeCol: [0.38,0.38,0.4], exhaust: [0,0.574,2.35],
    wheelX: .804, wheelFZ: -1.31, wheelRZ: 1.29,
    cock: [0.955,-0.13], wheelC: [0.72,-0.48], seatX: -0.32,
  },
  mazda6: {
    label: '2008 Mazda6', displayName:'Mazda6\n2.3 5AT', tint: 0xa6aaad, fixedPaint:true,
    smoke: 4, smokeCol: [0.45,0.45,0.47], exhaust: [0.621,0.24,2.266],
    wheelX: gg.trackFrontM/2, wheelFZ: -1.39, wheelRZ: gg.wheelbaseM-1.39,
    eyeX:-.105, cock: [1.15,-.075], wheelC: [.87,-.449], seatX: -.364,
  },
  polo2009: {
    label:'2009 Shanghai VW Polo Highline',displayName:'Polo 1.4\nHighline',tint:0xa7abad,fixedPaint:true,
    smoke:3,smokeCol:[.45,.45,.47],exhaust:[.40,.24,1.85],
    wheelX:poloRoad.trackFrontM/2,wheelRearX:poloRoad.trackRearM/2,wheelFZ:-1.23,wheelRZ:1.23,
    eyeX:-.335,cock:[1.135,-.075],seatX:-.354,wheelC:[.838,-.393]
  },
  golf: {
    label: 'Golf GTI', tint: 0xd7dde2,
    smoke: 9, smokeCol: [0.45,0.45,0.47], exhaust: [0.621,0.24,2.15],
    wheelX: .758, wheelFZ: -1.34, wheelRZ: 1.291,
    cock: [1.275,-0.11], wheelC: [1.02,-0.49], seatX: -0.35,
  },
  van: {
    label: 'Family Van', tint: 0x8f98a3,
    smoke: 14, smokeCol: [0.52,0.52,0.54], exhaust: [0.621,0.24,2.56],
    wheelX: .863, wheelFZ: -1.5, wheelRZ: 1.5,
    cock: [1.5,0.26], wheelC: [1.21,-0.83], seatX: -0.41,
  },
  truck: {
    label: 'Haul Truck', tint: 0x2a6b4f,
    smoke: 20, smokeCol: [0.55,0.55,0.57], exhaust: [1,0.6,-1.4],
    wheelX: 1.084, wheelFZ: -2.71, wheelRZ: 1.89, tagAxleZ: 3.26,
    cock: [2.24,2.92], wheelC: [1.88,-3.45], seatX: -0.56,
  },
  puma: {
    label: 'Ford Puma Rally1', displayName: 'Ford Puma\nRally1', tint: 0x3048bc,
    smoke: 2, smokeCol: [0.65,0.67,0.71], exhaust: [0,0.33,1.91],
    wheelX: .813, wheelFZ: -1.305, wheelRZ: 1.295,
    cock: [1.074,.033], wheelC: [.824,-.405], seatX: -.319,
  },
  polo: {
    label: 'Volkswagen Polo WRC Edition', displayName: 'Volkswagen\nPolo WRC Edition', tint: 0x168ddc,
    smoke: 3, smokeCol: [.71,.71,.72], exhaust: [.48,.38,1.93],
    wheelX: .805, wheelFZ: -1.10, wheelRZ: 1.38,
    cock: [1.115,-.055], wheelC: [.85,-.342], seatX: -.319,
  },
  skoda: {
    label: 'Škoda Fabia R5', tint: 0x53be31,
    smoke: 3, smokeCol: [.71,.71,.72], exhaust: [.47,.28,1.94],
    wheelX: .786, wheelFZ: -1.143, wheelRZ: 1.327,
    cock: [1.119,-.12], wheelC: [.862,-.277], seatX: -.319,
  },
  comet: {
    ...(arcade ? { label: cartoonRacerNames.comet, displayName:cartoonRacerNames.comet, tint: 0xdf4825, fixedPaint:true, } : { label: 'Comet 36', tint: 0xdf4825, fixedPaint:true, }),
    smoke: 6, smokeCol: [0.53,0.49,0.48], exhaust: [0.349,0.35,1.51],
    wheelX: 0.812, wheelFZ: -0.93, wheelRZ: 0.93,
    cock: [1.315,-.17], wheelC: [.985,-.355],
  },
  manta: {
    ...(arcade ? { label: cartoonRacerNames.manta, displayName:cartoonRacerNames.manta, tint: 0x4053d7, fixedPaint:true, } : { label: 'Manta 82', tint: 0x4053d7, fixedPaint:true, }),
    smoke: 6, smokeCol: [0.49,0.54,0.57], exhaust: [0.349,0.35,1.67],
    wheelX: 0.856, wheelFZ: -1.03, wheelRZ: 1.03,
    cock: [1.315,-.17], wheelC: [.985,-.355],
  },
  rose:{label:cartoonRacerNames.rose,displayName:cartoonRacerNames.rose,tint:0xf36ea9,fixedPaint:true,smoke:4,smokeCol:[.88,.73,.91],exhaust:[.34,.35,1.85],wheelX:.86,wheelFZ:-1.06,wheelRZ:1.05,cock:[.92,-.11],wheelC:[.64,-.25]},
  ember:{label:cartoonRacerNames.ember,displayName:cartoonRacerNames.ember,tint:0xff6f1a,fixedPaint:true,smoke:4,smokeCol:[.81,.73,.62],exhaust:[.31,.35,1.84],wheelX:.89,wheelFZ:-1.08,wheelRZ:1.03,cock:[.92,-.12],wheelC:[.64,-.25]},
  abyss:{label:cartoonRacerNames.abyss,displayName:cartoonRacerNames.abyss,tint:0x36a769,fixedPaint:true,smoke:4,smokeCol:[.62,.77,.72],exhaust:[.31,.34,1.85],wheelX:.89,wheelFZ:-1.06,wheelRZ:1.01,cock:[.92,-.12],wheelC:[.64,-.25]},
  star:{label:cartoonRacerNames.star,displayName:cartoonRacerNames.star,tint:0xe1ecf0,fixedPaint:true,smoke:4,smokeCol:[.70,.89,.93],exhaust:[.31,.35,1.9],wheelX:.86,wheelFZ:-1.17,wheelMidZ:-.63,wheelRZ:1.04,cock:[.92,-.12],wheelC:[.64,-.25]},
  duck: {
    label: 'Duck Kart · F1', tint: 0xffb91c,
    smoke: 4, smokeCol: [0.75,0.75,0.75], exhaust: [0,0.5,0.9],
    wheelX: 0.54, wheelFZ: -0.59, wheelRZ: 0.56,
    cock: [1.61,0.39], wheelC: [1.23,-0.89],
  },
});

export function createVehicleCatalog({balanced=false,profile=activeProfile}={}) {
  const vehicles = {};
  for (const [kind, art] of Object.entries(artFor(profile.rules.balanced))) vehicles[kind] = { ...art };
  vehicles.mclaren = { ...vehicles.f1, label: 'McLaren F1 Concept', tint: 0xff8600 };
  for (const [kind, original] of Object.entries(DATA)) {
    const data=(balanced&&balancedProfile(kind,original))||original;
    const [length,width,height,l=length,w=width,h=height]=DIMENSIONS[kind];
    Object.assign(vehicles[kind], data, {
      length,width,height, shellScale:[width/w,height/h,length/l],
      accel: data.launch * 9.81,
      brake: data.brakeMu * 9.81,
      grip: limits(data, 40).lateral
    });
  }
  if(!profile.rules.balanced){
    for(const id of Object.keys(vehicles))if(!profile.rules.roomCars.includes(id))delete vehicles[id];
  }
  if(profile.presentation.cameraStyle==='modern'){
    // Remote drivers may use any Arcade car. Only BASE_VEHICLE_ORDER is selectable.
    for(const id of Object.keys(vehicles))if(!cartoonVehicleKeys.includes(id))delete vehicles[id];
  }
  return vehicles;
}

export function applyCourseSurface(vehicles, kinds, course, rules=activeProfile.rules) {
  const gravel = !!course.gravel;
  for(const kind of kinds){
    const v=vehicles[kind];
    Object.assign(v,(v.balance&&balancedProfile(kind,DATA[kind],gravel,course.snow))||onSurface(kind,gravel,course.snow,rules),{gravel});
    v.grip=limits(v,40).lateral;
    v.accel=v.launch*9.81;
    v.brake=v.brakeMu*9.81;
  }
}
