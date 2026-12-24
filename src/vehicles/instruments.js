import { clamp } from '../shared/math.js';

export function engineRev(v,speed){
  const gear=Math.max(1,gearFor(v,speed));
  const redline=v.top*Math.pow(gear/v.gears,1/.76);
  return clamp(Math.abs(speed)/redline,0,1);
}
export function gearFor(v,speed) {
  if(Math.abs(speed)<.45)return 0;
  return Math.min(v.gears, 1+Math.floor(Math.pow(Math.min(1,Math.abs(speed)/v.top),.76)*v.gears));
}

// Use the same scales as the wheel LCD and digital dash.
export function rpmFor(kind,rev){
  if(kind==='polo2009')return Math.round(750+5500*rev);
  if(kind==='mazda6')return Math.round(750+5750*rev);
  if(kind==='polo')return Math.round(1450+6050*rev);
  if(kind==='skoda')return Math.round(1250+5650*rev);
  if(kind==='mclaren')return Math.round(18+rev*122)*100;
  const scale=kind==='f1'||kind==='duck'?14500:kind==='truck'?2400:7800;
  return Math.round((.13+Math.floor(rev*20)*.043)*scale);
}

export function shiftLights(rev){
  return clamp(Math.ceil((rev-.56)/.028),0,15);
}

// One short squeeze per change of forward gear. Positive is the right hand.
// Ease into the paddle, then let it spring back a little more slowly.
export function updateShift(driver,gear,dt){
  if(gear<=0 || !driver.gear || driver.gear<0)driver.shiftTime=0;
  else if(gear!==driver.gear){
    driver.shiftTime=.24;
    driver.shiftSide=Math.sign(gear-driver.gear);
  }
  driver.gear=gear;
  driver.shiftTime=Math.max(0,driver.shiftTime-dt);
  const f=Math.min((.24-driver.shiftTime)/.075,driver.shiftTime/.165);
  driver.shift=driver.shiftTime?driver.shiftSide*f*f*(3-2*f):0;
}
