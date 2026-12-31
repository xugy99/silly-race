import {Vector3} from '../../three.module.js';

/** Mutable state lives per session, never in a singleton domain module. */
export function createGameSession({lowFX=false,gridSize=8,cameraMode='chase'}={}){
  const G = {
    mode: 'boot',        // boot | menu | countdown | racing | paused | finished
    prevMode: null,
    time: 0,             // race clock (s)
    countdown: 0,
    timeScale: 1,
    assist: false,
    mirror: !lowFX,
    speedUnit:'km/h',
    camMode: cameraMode,  // cockpit | chase | close
    shake: 0,
    rank: gridSize,
    rankTimer: 0,
    frames: 0,
    fpsT: 0,
    fpsEst: 0,
  };

  const player = {
    car: null,
    pos: new Vector3(),
    yaw: 0,
    speed: 0,
    steer: 0,
    slide: 0,
    driftDistance:0,
    skid:{angle:0,rate:0,lock:0,lateral:0}, kick:0,
    get drift(){return this.skid.angle;},
    get locked(){return this.skid.lock>.45;},
    idx: 0,
    s: 0,
    sPrev: 0,
    lat: 0,
    lap: 0,
    lapStart: 0,
    lapTimes: [],
    best: 0,
    sectorsMask: 0,
    wrongWay: false,
    scraping: false,
  };

  const ais = [];
  return {G,player,ais};
}
