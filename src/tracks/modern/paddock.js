import * as T from 'three';
import {canvasTexture} from '../../shared/textures.js';

const frame=0x344358,steel=0xb6c4d2,black=0x101729,red=0xe11234;

// Full-depth pit bays in the preview world, beside the same road and timing
// bridge used by the race. The paddock opens on the driver's right.
export function paddock({scene,batch,place,track,hw},banner){
  const box=batch('pit garage',new T.BoxGeometry(),{shadow:true});
  const lamp=batch('pit strip lights',new T.BoxGeometry(),{material:new T.MeshBasicMaterial()});
  const round=batch('pit crew',new T.SphereGeometry(1,10,7),{shadow:true});
  const sleeve=batch('pit crew limbs',new T.CylinderGeometry(.076,.103,1,8).rotateZ(-.64),{shadow:true});
  const tire=batch('pit slicks',new T.CylinderGeometry(1,1,1,24).rotateX(Math.PI/2),{shadow:true});
  const screen=canvasTexture(256,128,(c,w,h)=>{
    c.fillStyle='#0c2043';c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++){
      c.fillStyle=['#63ffde','#35a9ff','#f07537','#fcffff'][i];
      c.fillRect(12,13+i*29,45,15);
      for(let j=0;j<74;j++)c.fillRect(73+j*2.3,15+i*29+Math.sin(.2*j+i)*5,2,3);
    }
  });
  const monitor=batch('timing monitors',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map:screen})});
  const glazing=canvasTexture(512,256,(c,w,h)=>{
    const tint=c.createLinearGradient(0,0,0,h);
    tint.addColorStop(0,'#142334');tint.addColorStop(.38,'#709bc0');tint.addColorStop(1,'#152c45');
    c.fillStyle=tint;c.fillRect(0,0,w,h);
    for(let j=0;j<7;j++){
      c.fillStyle='#b8e3ff';c.fillRect(74*j,42,51,4);
      c.fillStyle='#101f33';c.fillRect(74*j,0,5,h);
    }
    c.fillRect(0,191,w,7);
  });
  const windowPane=batch('pit glazing',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map:glazing})});
  for(let bay=0;bay<5;bay++){
    const i=track.sToIdx(88+bay*7),a=track.yaw[i],face=a-Math.PI/2;
    const pos=(x,y,z=0)=>place(i,hw+x,y).addScaledVector(track.tan[i],z);
    const part=(x,y,z,w,h,d,c)=>box(pos(x,y,z),w,h,d,a,c);
    part(5,-.19,0,10,.36,7.4,0x808899);
    // A painted pit lane boundary, open bay and glazed timing room.
    part(-1.25,.023,0,.12,.026,7.23,0xffc33b);
    part(-.93,.023,0,.08,.026,7.23,0xf1f6fd);
    part(-.05,.025,-3.25,2.64,.02,.12,0xffffff);
    windowPane(pos(.38,6),6.99,2.17,1,face);
    for(let j=0;j<6;j++)part(8.79,.38+j*.55,0,.33,.42,7.1,j===3?red:steel);
    for(const z of [-2.95,2.95]){
      part(1.2,2,z,.15,4,.18,frame);
      lamp(pos(1.09,2,z),.055,2.91,.065,0,0xfff1d4);
    }
    part(9,2.1,0,.22,4.7,7.25,black);
    part(4.6,2.1,3.42,9,4.7,.21,frame);
    part(1.6,2,3.33,.36,4,.4,steel);
    part(4.4,4.4,0,9.8,.92,7.25,frame);
    part(4,6,0,7,2.4,7.15,0x2b4b67);
    part(3.6,7.34,0,10,.35,7.25,steel);
    for(let j=-3;j<=3;j++){
      part(.41,6,j,.17,2.36,.07,steel);
      part(3.5,7.09,j,9.4,.13,.1,frame);
    }
    lamp(pos(.23,4.99),.14,.05,7,a,0x94dfff);
    banner(pos(-.54,4.39),6.94,.87,1,face);
    for(const x of [1.2,3.4,6.2])lamp(pos(x,3.91),.17,.07,5.76,a,0xfff1d7);
    if(bay===3){
      const fill=new T.PointLight(0xe2f3ff,32,10,2);
      fill.name='pit work light';
      fill.position.copy(pos(-.45,3.54));
      scene.add(fill);
    }
    if(bay===4)continue;
    for(const z of [.1,1.5])part(-.24,.14,z,.19,.25,.16,steel);
    // Low tool chest, casters, drawer handles and a pair of lap screens.
    part(.4,.55,.8,1,.98,1.8,black);
    for(let j=0;j<5;j++){
      part(-.12,.26+j*.16,.8,.07,.14,1.74,j===4?red:frame);
      part(-.17,.31+j*.16,.8,.04,.026,1.58,steel);
    }
    for(const z of [.37,1.18]){
      part(.1,1.34,z,.1,.54,.78,black);
      monitor(pos(.038,1.34,z),.71,.45,1,face);
    }
    part(-.19,.13,-1.19,1.12,.11,2.1,steel);
    for(let j=0;j<5;j++){
      const z=-1.95+j*.38;
      tire(pos(-.19,.54,z),.37,.361,.37,a,0x10131d);
      tire(pos(-.19,.54,z+.12),.374,.021,.374,a,0xffbc1e);
      if(j===4)tire(pos(-.19,.54,z+.18),.21,.026,.21,a,steel);
    }
    if(bay%2===0)continue;
    for(const z of [-2.62,2.4]){
      // One mechanic leans over the tyre trolley. The other is
      // checking the timing screens. Keep feet on the apron and
      // helmets above the shoulder seams.
      const lean=z<0,x=lean?-.53:-.37,hip=lean?.76:.91;
      const chest=x+(lean?.15:.044),head=chest+(lean?.14:.052);
      const turn=lean?a-.61:a+.88;
      for(const side of [-1,1]){
        const leg=z+side*.132,knee=x+(lean?.084:.026);
        round(pos(x+.061,.074,leg),.185,.079,.096,a,black);
        round(pos(knee,.27,leg),.112,.23,.096,a,0x182237);
        round(pos(x+.024,(hip+.43)/2,leg),.124,(hip-.27)/2,.11,a,0x22314b);
        round(pos(chest+.034,hip+.26,z+side*.22),.108,.208,.092,a,frame);
        const reach=lean?.13:.21,hand=hip+(lean?.02:.18);
        sleeve(pos(chest+.11,hand+.08,z+side*.216),reach/.597,.24,.85,a+Math.PI,black);
        round(pos(chest+.11+reach*.5,hand,z+side*.216),.093,.074,.073,a,red);
      }
      round(pos(x,hip,z),.164,.155,.23,a,black);
      round(pos(chest,hip+.258,z),.181,.351,.254,turn,0x243045);
      round(pos(chest,hip+.365,z),.19,.072,.287,turn,red);
      round(pos(chest,hip+.523,z),.149,.105,.148,turn,black);
      round(pos(head,hip+.679,z),.184,.202,.176,turn,0xe6edf8);
      round(pos(head,hip+.76,z),.175,.052,.172,turn,red);
      round(pos(head+.077,hip+.678,z+(lean?.07:-.062)),.16,.094,.161,turn,black);
    }
  }
}
