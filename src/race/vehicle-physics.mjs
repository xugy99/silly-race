import {cartoon} from '../edition.mjs';
import {polo2009} from '../simcade/presets/polo2009.js';
import {mazda6} from '../simcade/presets/mazda6.js';
import {isRallyCar} from './engine-selection.mjs';

const g = 9.80665;
const rho = 1.225;

// Power is at the crank, mass is a game running mass. Drag area, tire
// coefficients and compression of gear changes are declared tuning estimates.
export const DATA = {
  comet:   { mass: 690, kw: 328, top: 82, mu: 1.25, launch:.99, brakeMu:1.32, cda:.72, aero:.47, base:1.86, angle:.46, steer:8.1, roll:.012, tires:[.267,.31], gears:6 },
  manta:   { mass: 810, kw: 410, top: 88, mu: 1.17, launch:1.06, brakeMu:1.29, cda:.69, aero:.65, base:2.06, angle:.41, steer:7.8, roll:.013, tires:[.28,.32], gears:7 },
  rose:    {mass:690,kw:336,top:80,mu:1.28,launch:1.01,brakeMu:1.33,cda:.72,aero:.45,base:2.11,angle:.52,steer:8.4,roll:.012,tires:[.30,.33],gears:6},
  ember:   {mass:770,kw:370,top:85,mu:1.22,launch:1.04,brakeMu:1.31,cda:.70,aero:.55,base:2.11,angle:.48,steer:8.0,roll:.013,tires:[.30,.33],gears:6},
  abyss:   {mass:850,kw:360,top:82,mu:1.32,launch:.96,brakeMu:1.40,cda:.79,aero:.58,base:2.07,angle:.51,steer:8.1,roll:.015,tires:[.31,.34],gears:6},
  star:    {mass:830,kw:394,top:87,mu:1.26,launch:1.02,brakeMu:1.42,cda:.73,aero:.61,base:2.21,angle:.46,steer:8.2,roll:.013,tires:[.25,.34],gears:7},
  f1:      { mass: 798,   kw: 735, top: 96, mu: 1.65, launch: 1.16, brakeMu: 1.85, cda: 1.05, aero: 1.36, base: 3.6, angle: .31, steer: 8.5, roll: .007, tires: [0.36, .36], gears: 8 },
  ferrari: { mass: 1570,  kw: 610, top: 92, mu: 1.14, launch: 1.06, brakeMu: 1.27, cda: .74, aero: .12, base: 2.6, angle: .49, steer: 6.5, roll: .012, tires: [.35, .36], gears: 8 },
  mazda6:  { mass: mazda6.chassis.massKg, kw: 120, top: 201/3.6, mu: .96, launch: .53, brakeMu: 1.00, cda: .65, aero: 0, base: mazda6.chassis.dimensions.wheelbaseM,
    angle: mazda6.steering.maxSteerAngleDeg*Math.PI/180, steer: 4.7, roll: .013,
    tires: [mazda6.tires.front.radiusM, mazda6.tires.rear.radiusM], gears: 5 },
  polo2009: {mass:polo2009.chassis.massKg,kw:63,top:172/3.6,mu:.91,launch:.40,brakeMu:.92,cda:.634,aero:0,base:2.460,angle:polo2009.steering.maxSteerAngleDeg*Math.PI/180,steer:4.3,roll:.013,tires:[polo2009.tires.front.radiusM,polo2009.tires.rear.radiusM],gears:6},
  golf:    { mass: 1430,  kw: 180, top: 69.4, mu: 1.03, launch: .61, brakeMu: 1.08, cda: .69, aero: 0, base: 2.63, angle: .57, steer: 5.8, roll: .012, tires: [.325, .325], gears: 7 },
  van:     { mass: 2080,  kw: 209, top: 58, mu: .81, launch: .42, brakeMu: .87, cda: .89, aero: 0, base: 3.00, angle: .52, steer: 3.8, roll: .014, tires: [.36, .36], gears: 10 },
  truck:   { mass: 18000, kw: 368, top: 25, mu: .61, launch: .22, brakeMu: .57, cda: 6.2, aero: 0, base: 4.60, angle: .46, steer: 2.3, roll: .008, tires: [.50, .51], gears: 12 },

  polo:    { mass:1280, kw:234, top:200/3.6, mu:1.14, launch:.97, brakeMu:1.22, cda:.82, aero:.16, base:2.48, angle:.58, steer:8.3, roll:.015, tires:[.303,.303], gears:6 },
  skoda:   { mass:1310, kw:210, top:198/3.6, mu:1.12, launch:.9, brakeMu:1.18, cda:.85, aero:.13, base:2.47, angle:.55, steer:7.3, roll:.017, tires:[.322,.322], gears:5 },
};

DATA.mclaren={...DATA.f1,tires:[...DATA.f1.tires]};
// Rally tuning with the Puma model's axle spacing and rolling radius.
DATA.puma={mass:1260,kw:235,top:59,mu:1.1,launch:.94,brakeMu:1.19,cda:.85,aero:.16,base:2.6,angle:.53,steer:7.6,roll:.016,tires:[.323,.323],gears:5};
// The Duck uses F1 handling but keeps its own wheel size and spin rate.
DATA.duck={...DATA.f1,tires:[.15,.17]};

// Same power-to-weight ratio and drag per kg as the GT, with a shorter bike frame.
DATA.pelican={...DATA.ferrari,mass:157,kw:61,cda:.074,base:1.58,tires:[.41,.41]};

export function onSurface(kind, gravel, snow=false){
  const v=DATA[kind];
  if(cartoon&&['polo2009','mazda6'].includes(kind)){
    const dry={...v,mu:1.10,brakeMu:1.20,launch:kind==='polo2009'?.76:.82,angle:.55,steer:8.6};
    return !gravel?dry:{...dry,gravel:true,mu:snow?.90:1.02,brakeMu:snow?1.02:1.14,launch:snow?.69:dry.launch,top:snow?Math.min(v.top,45):v.top,angle:.56,steer:9.1,roll:v.roll+.025};
  }
  if(!gravel)return v;
  // These fantasy racers are Arcade/Fun-only. Give them loose-road tires and
  // a lower loose-road speed ceiling; keep their distinct asphalt profiles.
  if(['comet','manta','rose','ember','abyss','star'].includes(kind)){
    const red=['comet','rose','abyss'].includes(kind);
    return {...v,gravel:true,
      mu:snow?(red?.97:.91):(red?1.12:1.05),
      brakeMu:snow?(red?1.04:.98):(red?1.20:1.14),
      launch:snow?(red?.78:.82):(red?.88:.93),
      top:snow?(red?45:48):(red?58:61),
      angle:red?.58:.54,steer:red?10.2:9.4,
      aero:v.aero*(snow?.21:.27),roll:v.roll+(snow?.034:.026)};
  }
  const prepared=isRallyCar(kind);
  if(snow)return {...v,gravel:true,mu:prepared?.78:Math.min(.57,v.mu*.58),
    brakeMu:prepared?.82:Math.min(.61,v.brakeMu*.59),
    launch:prepared?.72:Math.min(.5,v.launch*.61),aero:v.aero*.21,roll:v.roll+.034};
  return {...v,gravel:true,mu:prepared?.92:Math.min(.70,v.mu*.7),
    brakeMu:prepared?.93:Math.min(.74,v.brakeMu*.71),
    launch:prepared?.81:Math.min(.61,v.launch*.69),
    aero:v.aero*.27,roll:v.roll+.026};
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function limits(v, speed) {
  const load = g + v.aero * g * (speed / 80) ** 2;
  return { lateral: v.mu * load, brake: v.brakeMu * load };
}
export function steerYaw(v, speed) {
  const s = Math.abs(speed);
  return Math.min(s * Math.tan(v.angle) / v.base, limits(v, s).lateral / Math.max(3, s));
}
export function accelerate(v, s, throttle, brake, dt, lateralUse = 0, grade = 0) {
  const reserve = Math.sqrt(1 - .77 * clamp(lateralUse, 0, 1) ** 2);
  const drag = g * v.roll + .5 * rho * v.cda * s * s / v.mass;
  // A crawler gear lets a loaded truck restart on a steep gravel ramp.
  const crawl=clamp(grade*10,0,1)*clamp((9-s)/5,0,1);
  const launch=v.launch+Math.max(0,Math.min(.32,v.mu)-v.launch)*crawl;
  const engine = Math.min(launch * g, v.kw * 860 / v.mass / Math.max(4, s));
  const limiter = clamp((v.top - s) / Math.max(1.5, v.top * .045), 0, 1);
  const braking = limits(v, s).brake * brake;
  const next=s + (engine * limiter * throttle * reserve - braking * reserve - drag - g*grade) * dt;
  // Boost exit coasts back to base pace instead of an abrupt clamp.
  return clamp(next,0,v.balance&&s>v.top?Math.max(v.top,s-1.6*dt):v.top);
}

// Rally cars can point into a corner while still travelling along the
// original line. Positive slip means nose right, tail left. Angles in radians.
export const DRIFT_MIN_SPEED=10; // 36 km/h
export const DRIFT_MAX_ANGLE=.63;

// Integrate the rotation of the body relative to its velocity. Rear brake
// pressure builds before breakaway. The tire restoring moment returns as
// the wheels start rolling again. This is tuned for keyboard control.
export function driftStep(v, speed, state, steer, input, throttle, handbrake, dt) {
  let {angle,rate,lock}=state;
  let arc=0, lateral=0;
  const count=Math.max(1, Math.ceil(dt*120-1e-8)), h=dt/count;
  const response=clamp(Math.sqrt(2.56/v.base)*(.68+.32*v.steer/7.6),.62,1.1);
  for(let i=0;i<count;i++){
    const side=Math.sign(angle)||Math.sign(input);
    const counter=input*side<0;
    const grab=handbrake && !counter && speed>=DRIFT_MIN_SPEED && (input || angle);
    lock+=((grab?1:0)-lock)*(1-Math.exp(-h*(grab?29:16)));
    const rolling=clamp((speed-5)/9,0,1);
    const pace=clamp((speed-10)/27,0,1);
    const alignment=clamp(steer*side,0,1);
    // A short tap only starts rotation. Sustained power and steering
    // influence how far the rear tires continue to break away.
    const power=counter ? 0 : throttle*alignment*clamp(Math.abs(angle)/.21,0,1);
    const drive=(.27+.23*pace)*power*response;
    const release=counter ? 0 : lock*(.58+.13*pace)*(.68+.32*alignment);
    const moment=side*rolling*(drive*(1-lock)+release)*(v.gravel?1:.84);
    const frequency=(grab?17:counter?14:!throttle?10.6:input?7.1:4.3)*response;
    const damping=grab?.76:counter?.94:.89;
    const acceleration=(moment-angle)*frequency*frequency-2*damping*frequency*rate;
    const limit=(counter?2.65:3.35)*response;
    rate=clamp(rate+h*acceleration,-limit,limit);
    angle+=rate*h;
    if(Math.abs(angle)>DRIFT_MAX_ANGLE){
      angle=Math.sign(angle)*DRIFT_MAX_ANGLE;
      rate=0;
    }
    if(!grab && (angle*side<0 || (Math.abs(angle)<.004 && Math.abs(rate)<.071))){
      angle=0;rate=0;
    }
    const slip=angle/DRIFT_MAX_ANGLE;
    // Residual sideways force bends the path slightly even when the
    // steering unwinds. Locked rears have less lateral grip.
    const turn=clamp(steer*(1-.52*Math.abs(slip))+.74*slip,-1.1,1.1);
    const angularSpeed=turn*steerYaw(v,speed)*(1-.26*lock);
    lateral=angularSpeed*speed;
    arc+=angularSpeed*h;
    const scrub=.18*slip*slip+.065*Math.abs(slip);
    speed*=Math.exp(-h*(.43*lock+scrub));
    if(speed<=5){angle=0;rate=0;lock=0;}
  }
  return {angle,rate,lock,speed,arc,lateral};
}
