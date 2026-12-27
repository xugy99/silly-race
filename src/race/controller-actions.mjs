// Physical Xbox-style button positions from the standard Gamepad mapping.
export const BUTTON = Object.freeze({ A:0, B:1, X:2, Y:3, LB:4, RB:5, LT:6, RT:7, VIEW:8, MENU:9, L3:10, R3:11, UP:12, DOWN:13, LEFT:14, RIGHT:15 });
export function heldControllerButtons(pad) {
  if (!pad) return [];
  const held=Object.entries(BUTTON).filter(([,i])=>pad.buttons[i]?.pressed||pad.buttons[i]?.value>.5).map(([name])=>name);
  if(pad.axes[0]<-.65)held.push('STICK_LEFT');
  if(pad.axes[0]>.65)held.push('STICK_RIGHT');
  if(pad.axes[1]<-.65)held.push('STICK_UP');
  if(pad.axes[1]>.65)held.push('STICK_DOWN');
  return held;
}
export function controllerEdges() {
  let previous=new Set();
  return pad=>{
    const next=new Set(heldControllerButtons(pad));
    const edges=[...next].filter(key=>!previous.has(key));
    previous=next;
    return edges;
  };
}
export function drivingShortcut(button,{items=false,physical=false,mclaren=false}={}) {
  const shared={Y:'KeyC',LEFT:'KeyB',RIGHT:'KeyV',LB:'KeyM',MENU:'Escape',UP:'KeyT',DOWN:'KeyY',VIEW:'Backspace'};
  if(button==='A')return physical&&mclaren?null:'Space';
  if(button==='RB')return physical&&mclaren?'KeyF':null;
  if(button==='B')return items?'KeyF':null;
  if(button==='X')return items?'KeyE':null;
  return shared[button]??null;
}
export function menuShortcut(button) {
  return ({A:'Enter',B:'Escape',MENU:'Enter',UP:'ArrowUp',DOWN:'ArrowDown',LEFT:'ArrowLeft',RIGHT:'ArrowRight',STICK_UP:'ArrowUp',STICK_DOWN:'ArrowDown',STICK_LEFT:'ArrowLeft',STICK_RIGHT:'ArrowRight'})[button]??null;
}

export function unavailableDrivingAction(button,{items=false,physical=false,mclaren=false}={}) {
  if((button==='B'||button==='X')&&!items)return 'ITEMS DISABLED IN THIS RACE';
  if(button==='RB'&&!(physical&&mclaren))return 'ACTIVE AERO NOT AVAILABLE';
  if((button==='UP'||button==='DOWN')&&!physical)return 'TELEMETRY REQUIRES SIMCADE';
  return null;
}
