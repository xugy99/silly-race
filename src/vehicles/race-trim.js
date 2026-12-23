import * as T from 'three';
import { paintTexture } from '../shared/art.js';

const markings={
  truck:['HAUL  •  HD','315 / 80   R22.5'],van:['TOURING','LX   •   235 / 55'],
  golf:['SPORT  GT','225 / 40   R18'],mazda6:['ROAD SPORT','225 / 45   R19'],
  ferrari:['CORSA','GT   •   ZR20'],
  bugatti:['BUGATTI','TOURBILLON   •   ZR21'],
  duck:['QUACK','07   •   KART'],comet:['COMET','36   •   SPRINT'],manta:['MANTA','82   •   JET']
};
const labels=new Map();
export function tireLabel(kind,wheel,radius,face,sign){
  if(!markings[kind])return;
  if(!labels.has(kind)){
    const ink=paintTexture(512,c=>{
      c.translate(256,256);c.textAlign='center';c.font='italic 900 22px Arial';
      const color={comet:'#ffc545',duck:'#ffc545',manta:'#69faff',ferrari:'#ffdb80',bugatti:'#8fb8ff'}[kind];
      for(let i=0;i<2;i++){
        c.save();const word=markings[kind][i];
        c.rotate(i*Math.PI-(word.length-1)*.043);
        c.fillStyle=color||'#969697';
        for(const letter of word){c.fillText(letter,0,-204);c.rotate(.086);}
        c.restore();
        c.strokeStyle=color||'#626367';c.lineWidth=3;
        c.beginPath();c.arc(0,0,213,i*Math.PI-.52,i*Math.PI+.52);c.stroke();
        for(let j=0;j<5;j++){
          c.save();c.rotate(i*Math.PI+.57+j*.047);c.fillRect(204,0,17,5);c.restore();
        }
      }
    });
    ink.anisotropy=8;
    labels.set(kind,new T.MeshStandardMaterial({map:ink,alphaTest:.43,roughness:.77}));
  }
  const plane=new T.PlaneGeometry(radius*2,radius*2).rotateY(sign*Math.PI/2);
  const label=new T.Mesh(plane,labels.get(kind));label.position.x=face;wheel.add(label);
}

export function raceTrim(group,kind,metal,paint,carbon,dark,red,white){
  const box=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,16,10);
  const gold=new T.MeshStandardMaterial({color:0xffae32,metalness:.32,roughness:.32});
  function detail(mat,x,y,z,w,h,d,shape=box){
    const obj=new T.Mesh(shape,mat);obj.position.set(x,y,z);obj.scale.set(w,h,d);group.add(obj);return obj;
  }
  if(kind==='f1'){
    // DRS actuator, blade supports, rear safety light and helmet camera.
    detail(carbon,0,1.391,2.258,.093,.096,.431);
    detail(metal,0,1.388,2.489,.039,.041,.138);
    detail(dark,0,.391,2.382,.131,.19,.037);
    for(let i=0;i<5;i++)detail(red,0,.317+i*.037,2.406,.108,.02,.009);
    detail(dark,0,1.367,.539,.07,.126,.106);
    detail(gold,0,1.428,.539,.294,.052,.089);
    for(const s of [-1,1]){
      for(const dz of [-.165,0,.165])detail(metal,s*.81,1.201,2.35+dz,.007,.012,.012,sphere);
      detail(paint,s*.809,1.005,2.354,.009,.028,.465).rotation.x=.12;
      for(let j=0;j<3;j++)detail(carbon,s*(.195+.126*j),.202,2.255,.017,.174,.443).rotation.x=-.09;
    }
  }
  if(kind==='comet'||kind==='manta'){
    const jet=kind==='manta',accent=jet?white:gold;
    for(const s of [-1,1]){
      detail(carbon,s*.496,.696,-.297,.029,.212,.039).rotation.z=-s*.81;
      detail(paint,s*.605,.785,-.289,.129,.066,.075,sphere);
      detail(metal,s*.605,.785,-.228,.102,.049,.017,sphere);
      detail(accent,s*.604,.772,-.357,.071,.012,.013,sphere);
      const z=jet?1.645:1.488;
      const bezel=new T.Mesh(new T.TorusGeometry(.111,.011,8,32),metal);
      bezel.position.set(s*.349,.35,z);group.add(bezel);
      for(let i=0;i<3;i++)detail(red,s*(.227+.065*i),.544,z-.01,.035,.024,.014,sphere);
    }
  }
  if(kind==='bugatti'){
    // Low-profile active rear wing on swan-neck stays, kept under the roofline.
    detail(carbon,0,1.00,2.16,1.46,.042,.26).rotation.x=-.10;
    detail(paint,0,1.035,2.10,1.42,.020,.10).rotation.x=-.10;
    for(const s of [-1,1]){
      detail(carbon,s*.74,1.00,2.16,.022,.11,.28);
      detail(carbon,s*.45,.90,2.22,.032,.18,.05);
      detail(metal,s*.60,.94,2.24,.05,.05,.10);
    }
  }
  if(kind==='duck'){
    // A mini double wing, brass stays and small rear brake lamps.
    detail(carbon,0,.73,.971,1.155,.052,.209).rotation.x=-.13;
    detail(paint,0,.808,1.049,1.08,.038,.102).rotation.x=-.24;
    for(const s of [-1,1]){
      detail(gold,s*.309,.593,.877,.036,.357,.05).rotation.x=.52;
      detail(dark,s*.563,.759,.984,.038,.19,.26);
      detail(gold,s*.584,.755,.986,.014,.046,.105,sphere);
      detail(red,s*.453,.748,1.091,.08,.017,.009);
    }
  }
  if(kind==='truck'){
    for(const s of [-1,1]){
      // Knurled door locks, reflective tape, grille steps and roof lamps.
      for(const side of [.18,.98]){
        for(const y of [1.06,1.43,2.37,2.79])detail(metal,s*side,y,4.405,.124,.066,.053);
        detail(dark,s*(side+.092),1.35,4.424,.236,.046,.064).rotation.z=.14*s;
      }
      for(let j=0;j<5;j++)detail(j%2?red:white,s*(.14+j*.229),.893,4.409,.216,.048,.019);
      for(let j=0;j<3;j++)detail(gold,s*(.16+j*.274),2.724,-3.54,.075,.04,.066,sphere);
      detail(carbon,s*1.079,.287,3.83,.337,.436,.042);
      detail(white,s*1.079,.142,3.86,.271,.027,.016);
      detail(metal,s*1.499,2.066,-3.432,.136,.227,.021).name='Side mirror';
    }
  }
}
