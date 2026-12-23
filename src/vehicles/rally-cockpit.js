import * as T from 'three';
import {part,canvas,tube} from './cockpit-parts.js';
import {cockpitMaterials} from './puma-materials.js';
import {steeringWheel,dashShell,instrumentPod,switchPanel,batchDetails,bolt,panel,rect} from './puma-trim.js';
import {rallyDriver} from './rally-driver.js';

function print(m,name,color){
  const {ctx,map}=canvas(512,200);
  ctx.font='italic 900 126px Arial';
  ctx.fillStyle=color;ctx.fillText(name,256,99,490);
  const mat=m.paint(0xffffff,.53,.1);mat.map=map;mat.alphaTest=.42;
  return mat;
}

function lever(root,m,name,x,z,height,finish){
  const pivot=new T.Group();
  pivot.name=name;pivot.userData.gripHeight=height;pivot.position.set(x,430,z);
  root.add(pivot);
  part(pivot,new T.CylinderGeometry(12,12,124,36),finish,0,height,0).name=name+' grip';
  for(const dy of [-63,63])part(pivot,new T.CylinderGeometry(13,13,4,36),m.alloy,0,height+dy,0);
  part(pivot,new T.CylinderGeometry(8,12,height-61,24),m.graphite,0,(height-61)/2,0);
  for(const y of [55,78,height-86])part(pivot,new T.CylinderGeometry(12,12,7,24),m.alloy,0,y,0);
  for(const s of [-1,1]){
    part(root,new T.BoxGeometry(5,103,83),m.carbon,x+s*16,412,z);
    bolt(root,m,x+s*16,440,z+43);
  }
  batchDetails(pivot);
  return pivot;
}

// The custom Polo is an exterior shell. Give it a floor, seats and cage
// that also remain visible through the windows from outside.
function cabin(root,m,preview){
  part(root,new T.BoxGeometry(1480,65,2770),m.trim,0,271,60);
  for(const s of [-1,1]){
    part(root,new T.BoxGeometry(70,602,1700),m.trim,s*735,600,5);
    const seat=new T.Group();root.add(seat);seat.position.set(s*319,490,362);seat.rotation.x=.15;
    panel(seat,m.trim,[[-220,0],[-195,384],[-224,513],[-126,590],[-115,696],[115,696],[126,590],[224,513],[195,384],[220,0]],0,0,72,98,13);
    for(const side of [-1,1]){
      panel(seat,m.black,rect(92,56,15),side*146,590,46,182,8);
      panel(seat,m.graphite,rect(50,27,15),side*92,481,-30,13);
      if(!preview)tube(seat,[[side*90,481,-39],[side*104,391,-69],[side*105,35,-85]],21,m.blue);
    }
    part(seat,new T.BoxGeometry(424,105,428),m.trim,0,0,-155);
    batchDetails(seat);
    tube(root,[[s*653,320,-680],[s*660,876,-718],[s*564,1225,-240],[s*535,1264,481],[s*652,300,805]],26,m.graphite);
    tube(root,[[s*618,351,675],[-s*541,1218,642]],21,m.alloy);
    if(!preview){
      tube(root,[[s*660,850,-718],[s*632,1037,-590],[s*561,1219,-241]],34,m.trim);
      part(root,new T.SphereGeometry(34,16,10),m.trim,s*561,1219,-241);
      tube(root,[[s*682,429,-422],[s*684,710,545]],22,m.alloy);
    }
  }
  part(root,new T.BoxGeometry(1110,32,1020),m.trim,0,1284,264);
  part(root,new T.BoxGeometry(1410,533,81),m.black,0,577,-859);
  // Cover the back of the painted fenders below the windscreen.
  if(!preview)panel(root,m.trim,rect(691,51,22),0,813,-820,194,12);
  part(root,new T.BoxGeometry(1380,613,58),m.black,0,599,1447);
  batchDetails(root);
}

export function rallyCockpit(car,cabinEnv,preview){
  const polo=car.kind==='polo',root=new T.Group();
  root.scale.setScalar(.001);car.chassis.add(root);
  if(preview){
    if(polo){
      const trim=new T.MeshStandardMaterial({color:0x22232a,roughness:.78});
      cabin(root,{black:trim,trim,graphite:trim,alloy:trim},true);
    }
    return;
  }
  const m=cockpitMaterials(car.chassis,cabinEnv);
  const brand=print(m,polo?'VW':'ŠKODA',polo?'#7dd7ff':'#a2ec5a');
  const model=print(m,polo?'POLO R':'FABIA R5','#fafafa');
  const badges={ford:brand,puma:model};
  if(polo)cabin(root,m,false);
  const dash=new T.Group();root.add(dash);
  dash.position.set(0,polo?6:38,polo?85:178);
  dashShell(dash,m,badges);
  switchPanel(dash,m);
  const wheel=new T.Group();wheel.name='Rally steering wheel';root.add(wheel);
  wheel.position.set(car.v.seatX*1000,...car.v.wheelC.map(v=>v*1000));wheel.rotation.x=-.34;
  steeringWheel(wheel,m,badges);
  part(wheel,new T.CylinderGeometry(38,46,295,36).rotateX(Math.PI/2),m.graphite,0,0,-155);
  const controls={brake:lever(root,m,'Rally handbrake',polo?-18:56,polo?-398:-401,polo?483:510,m.red)};
  if(polo){
    controls.paddles=[-1,1].map(s=>{
      const pivot=new T.Group();pivot.name=s<0?'Down paddle':'Up paddle';pivot.userData.side=s;
      pivot.position.set(s*53,0,-44);wheel.add(pivot);
      panel(pivot,m.alloy,rect(30,68,12),s*45,8,0,4);
      part(pivot,new T.BoxGeometry(46,19,8),m.graphite,s*13,0,-5);
      return pivot;
    });
  }else{
    controls.shifter=lever(root,m,'Rally sequential shifter',-68,-347,483,m.alloy);
  }
  part(root,new T.BoxGeometry(196,137,644),m.carbon,0,346,-206);
  const pod=new T.Group();root.add(pod);
  pod.position.set(0,polo?40:54,polo?59:118);
  car.paintInstruments=instrumentPod(pod,m,badges,car.kind);
  car.turnWheel=rallyDriver(root,wheel,controls,m,car);
  car.resetPose=()=>{car.turnWheel(0);car.paintInstruments(0,0,0);};
  car.resetPose();
}
