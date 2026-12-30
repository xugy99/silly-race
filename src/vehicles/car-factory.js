import {cartoon} from '../edition.mjs';
import {vehicleAsset} from '../../assets/vehicles/catalog.mjs';
import { hexString } from '../shared/art.js';
import * as THREE from 'three';
import { WORLD_UP } from '../shared/math.js';
import { canvasTexture, makeSunTex } from '../shared/textures.js';
import { tireLabel, raceTrim } from './race-trim.js';
import { pigRacer } from './pig-racers.js';
import { loft, interpolateRows, coachwork, instrumentCluster, putBadge, aerodynamicWing } from './car-detail.js';

import {createRoadSteeringGrip,racingYokeAngle} from './steering-grip.mjs';
import {pelicanBike} from './pelican-bike.js';

export function makeCar(scene, VEHICLES, colorHex, kind, {player:isPlayer=false, preview=false, raceNumber=17}={}) {
  const imported=vehicleAsset(kind).source==='glb';
  const contactMap=canvasTexture(128,128,(c,w,h)=>{const grad=c.createRadialGradient(w/2,h/2,12,w/2,h/2,w/2);grad.addColorStop(0,'rgba(0,0,0,.82)');grad.addColorStop(.55,'rgba(0,0,0,.53)');grad.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=grad;c.fillRect(0,0,w,h);});
  if(kind==='pelican'){
    const bike=pelicanBike(VEHICLES[kind],colorHex,contactMap,preview);
    scene?.add(bike.group);return bike;
  }
  const g = new THREE.Group();
  g.userData.preview=preview;
  g.userData.player=isPlayer;
  const V = VEHICLES[kind];
  if(V.fixedPaint)colorHex=V.tint;
  const gloss = kind === 'f1' || kind === 'ferrari' || kind === 'golf';
  const bodyMat = gloss
    ? new THREE.MeshPhysicalMaterial({
        color: colorHex, metalness: 0.38, roughness: 0.245,
        clearcoat: 1, clearcoatRoughness: 0.09, envMapIntensity: .69,
      })
    : new THREE.MeshStandardMaterial({
        color: colorHex, metalness: 0.15, roughness: 0.38, envMapIntensity: 0.48,
      });
  bodyMat.userData.paint=true;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x161c24, metalness: 0.2, roughness: 0.17, envMapIntensity: .55,
    transparent: true, opacity: 0.42,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1.6 });
  // Keep the red LEDs saturated even against a bright sunset.
  const tailMat=new THREE.MeshBasicMaterial({color:0xcd1019,toneMapped:false});
  function paintContainer(c,w,h,color){
      c.fillStyle=hexString(color); c.fillRect(0,0,w,h);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      for (let x = 0; x < w; x += 42) c.fillRect(x, 0, 12, h);
      c.fillStyle=new THREE.Color(color).getHSL({}).l>.52?'#172235':'#fff';
      c.font='italic 900 98px sans-serif';c.fillText('OCTANE',83,198);
      c.font='600 27px sans-serif';c.fillText('R A C E   L O G I S T I C S',89,245);
      c.font='22px monospace';c.fillText('OGPU  270482  6',731,56);
  }
  const contMat=kind!=='truck'?null:new THREE.MeshStandardMaterial({
    map:canvasTexture(1024,384,(c,w,h)=>paintContainer(c,w,h,colorHex)),
    roughness:.6,metalness:.1
  });
  if(contMat){
    contMat.userData.paint=true;
    contMat.recoat=value=>{
      paintContainer(contMat.map.image.getContext('2d'),1024,384,value);
      contMat.map.needsUpdate=true;
    };
  }
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171b, metalness: .2, roughness: .49, envMapIntensity: 1.1 });
  const carbonMap=canvasTexture(128,128,(c,w,h)=>{c.fillStyle='#202327';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){c.fillStyle=((x+y)/8)%2?'#111316':'#383d42';c.fillRect(x,y,8,4);c.fillStyle='#24282d';c.fillRect(x+1,y+1,2,6);}},4,4);
  const carbon=new THREE.MeshPhysicalMaterial({map:carbonMap,color:0x54565b,roughness:.41,metalness:.12,clearcoat:.25,envMapIntensity:.35});
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a9aa2, metalness: 0.9, roughness: 0.22, envMapIntensity: 1.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.4, roughness: 0.35, envMapIntensity: 1.2 });

  function box(w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  }

  const driverParts=[];
  let pig;
  function buildRoadBody(k) {
    if(k==='comet'||k==='manta'){
      pig=pigRacer(g,k,bodyMat,carbon,rimMat,tailMat,loft,interpolateRows);
      driverParts.push(pig.pilot);
    }else if (k !== 'duck') {
      coachwork(g,k,{paint:bodyMat,black:darkMat,glass:glassMat,amber:accentMat,white:headMat,red:tailMat,metal:rimMat,container:contMat,vehicle:V,raceNumber},box);
    } else {
      box(.88, .17, 1.65, darkMat, 0, .23, 0);
      const duckMat = new THREE.MeshPhysicalMaterial({
        color: colorHex, roughness: 0.32, clearcoat: .8, clearcoatRoughness: 0.16, envMapIntensity: 0.42,
      });
      duckMat.userData.paint=true;
      const bodyD = new THREE.Mesh(new THREE.SphereGeometry(0.55, 48, 32), duckMat);
      bodyD.position.set(0, 0.8, 0.1); bodyD.scale.set(1, 0.9, 1.2); bodyD.castShadow = true; g.add(bodyD);
      const driverStart=g.children.length;
      const headD = new THREE.Mesh(new THREE.SphereGeometry(0.36, 48, 32), duckMat);
      headD.position.set(0, 1.35, -0.25); headD.castShadow = true; g.add(headD);
      const blue=new THREE.MeshPhysicalMaterial({color:0x154687,roughness:.26,clearcoat:1});
      const ivory=new THREE.MeshStandardMaterial({color:0xfff1ca,roughness:.32});
      const bill=new THREE.MeshStandardMaterial({color:0xf67b12,roughness:.4});
      const dome=new THREE.SphereGeometry(1,32,18);
      function oval(mat,x,y,z,w,h,d){
        const m=new THREE.Mesh(dome,mat);
        m.position.set(x,y,z);m.scale.set(w,h,d);g.add(m);return m;
      }
      oval(bill,0,1.268,-.624,.216,.047,.218);
      oval(darkMat,0,1.29,-.625,.222,.022,.225);
      oval(bill,0,1.312,-.625,.235,.055,.236);
      for(const side of [-1,1])oval(darkMat,.078*side,1.359,-.696,.015,.008,.021);
      const cap=new THREE.Mesh(new THREE.SphereGeometry(.378,64,32,0,2*Math.PI,0,1.025),blue);
      cap.position.copy(headD.position);g.add(cap);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(.323,.015,10,60),ivory);
      rim.rotation.x=Math.PI/2;rim.position.set(0,1.546,-.25);g.add(rim);
      for(const side of [-1,1]){
        const x=.05*side;
        const path=Array.from({length:41},(_,j)=>{
          const angle=(j/40-.5)*2.05;
          return new THREE.Vector3(x,1.35+.374*Math.cos(angle),-.25+.374*Math.sin(angle));
        });
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),40,.014,10),ivory));
      }
      for (const ex of [-0.267, 0.267]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.058,24,16),new THREE.MeshPhysicalMaterial({color:0x11141b,roughness:.12,clearcoat:1}));
        eye.position.set(ex, 1.49, -0.414); g.add(eye);
        const shine=new THREE.Mesh(new THREE.SphereGeometry(.018,12,8),new THREE.MeshBasicMaterial({color:0xffffff}));shine.position.set(ex*1.15,1.515,-.445);g.add(shine);
      }
      driverParts.push(...g.children.slice(driverStart));
      const base=new THREE.Mesh(new THREE.SphereGeometry(1,48,24),duckMat);base.scale.set(.57,.18,.97);base.position.set(0,.37,0);g.add(base);
      const nose=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),duckMat);nose.scale.set(.31,.46,.29);nose.position.set(0,.76,-.79);g.add(nose);
      const column=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.64,18),darkMat);column.position.set(0,.94,-.80);column.rotation.x=-.18;g.add(column);
      const cowl=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),duckMat);cowl.scale.set(.27,.14,.20);cowl.position.set(0,1.11,-.90);g.add(cowl);
      const tail=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),duckMat);tail.scale.set(.34,.22,.37);tail.position.set(0,.95,.63);tail.rotation.x=.42;g.add(tail);
      box(.68,.04,.10,darkMat,0,.24,-.91);
      oval(blue,0,.76,-1.04,.19,.19,.058);
      oval(ivory,0,.76,-1.055,.162,.162,.05);
      const number=canvasTexture(128,128,(c,w,h)=>{
        c.fillStyle='#112845';c.font='italic 900 119px sans-serif';c.textAlign='center';c.fillText('7',61,107);
      },1,1);
      const decal=new THREE.Mesh(new THREE.PlaneGeometry(.238,.238),new THREE.MeshBasicMaterial({map:number,transparent:true}));
      decal.rotation.y=Math.PI;decal.position.set(0,.76,-1.108);g.add(decal);
      putBadge(g,k,0,.62,.79,.16);
      for (const wx of [-0.5, 0.5]) {
        const wingD = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), duckMat);
        wingD.position.set(wx, 0.85, 0.15); wingD.scale.set(0.4, 0.7, 1); g.add(wingD);
      }
      for(const side of [-1,1]){
        oval(blue,side*.34,.41,-.749,.109,.106,.117);
        oval(headMat,side*.34,.41,-.806,.085,.082,.073);
        oval(tailMat,side*.314,.395,.753,.092,.05,.071);
        for(let i=0;i<3;i++)oval(duckMat,side*(.583-i*.012),.923-i*.074,.26,.047,.062,.205-i*.029).rotation.x=-.17;
      }
    }
  }

  if (kind === 'f1') {
  coachwork(g,kind,{paint:bodyMat,black:darkMat,glass:glassMat,amber:accentMat,white:headMat,red:tailMat,metal:rimMat},box);
  box(1.78, .046, 2.4, carbon, 0, .17, .26);
  box(1.134,.054,1.17,carbon,0,.179,1.658);

  // rear wing
  aerodynamicWing(g,0,1.54,2.35,1.25,.50,carbon);
  aerodynamicWing(g,0,1.45,2.42,1.02,.35,bodyMat);
  for(const side of [-1,1]){
    const upright=box(.046,.84,.15,carbon,side*.146,.805,2.236);
    upright.rotation.x=.268;
    box(.026,.14,.6,carbon,side*.55,.25,2.05);
    box(.37,.036,.62,carbon,side*.387,.206,2.014).rotation.x=-.148;
  }
  box(.52,.14,.47,carbon,0,.373,2.137);
  const exhaust=new THREE.Mesh(new THREE.TorusGeometry(.083,.014,12,36),rimMat);
  exhaust.position.set(0,.555,2.253);g.add(exhaust);
  const bore=new THREE.Mesh(new THREE.CircleGeometry(.083,32),darkMat);
  bore.position.set(0,.555,2.249);g.add(bore);
  box(0.05, 0.42, 0.55, darkMat, 0.78, 1.11, 2.35);
  box(0.05, 0.42, 0.55, darkMat, -0.78, 1.11, 2.35);

  const haloLine = new THREE.CatmullRomCurve3([
    [-.31,.759,.493],[-.403,1.171,.22],[-.397,1.239,-.37],[-.284,1.25,-.681],
    [0,1.25,-.81],[.284,1.25,-.681],[.397,1.239,-.37],[.403,1.171,.22],[.31,.759,.493],
  ].map(p=>new THREE.Vector3(...p)));
  const halo=new THREE.Mesh(new THREE.TubeGeometry(haloLine,54,.027,14,false),carbon);
  halo.castShadow=true;g.add(halo);
  const strut=new THREE.Mesh(new THREE.CylinderGeometry(.027,.038,.61,10),darkMat);
  strut.position.set(0,.956,-.81);
  g.add(strut);
  } else if(!imported) {
    buildRoadBody(kind);
  }

  if(!imported)raceTrim(g,kind,rimMat,bodyMat,carbon,darkMat,tailMat,headMat);

  // wheels: geometry pre-rotated so the axle lies on local X; spin = rotation.x
  const steerPivots = [], spinners = [], pads=[];
  const wx = V.wheelX;
  const zf = V.wheelFZ, zr = V.wheelRZ;
  function mount(tire,pivot,width,radius,front) {
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(width+.19,radius*1.75),new THREE.MeshBasicMaterial({color:0x030407,map:contactMap,transparent:true,depthWrite:false,opacity:.94}));
    pad.rotation.x=-Math.PI/2;pad.position.y=-radius+.013;pad.castShadow=false;
    pivot.add(pad);pads.push(pad);
    pivot.add(tire);
    g.add(pivot);tire.userData.radius=radius;tire.userData.front=front;spinners.push(tire);
    if(front)steerPivots.push(pivot);
    return pivot;
  }
  function wheel(x, z, front, wheelRadius) {
    const idx=front?0:1, radius=wheelRadius??V.tires[idx];
    const width=kind==='f1'?(front?.295:.375):kind==='truck'?.28:kind==='duck'?.13:kind==='ferrari'?(front?.24:.30):.205;
    const pivot = new THREE.Group();
    pivot.position.set(x, radius, z);
    if(imported)return mount(new THREE.Group(),pivot,kind==='polo2009'?.195:kind==='mazda6'?.205:kind==='puma'?.22:kind!=='mclaren'?.21:front?.295:.375,radius,front);
    const profile=[[radius*.58,-width*.44],[radius*.74,-width*.5],[radius*.91,-width*.5],[radius*.975,-width*.42],[radius,-width*.29],[radius,width*.29],[radius*.975,width*.42],[radius*.91,width*.5],[radius*.74,width*.5],[radius*.58,width*.44]].map(p=>new THREE.Vector2(...p));
    const tire = new THREE.Mesh(new THREE.LatheGeometry(profile,preview?32:64).rotateZ(Math.PI/2), tireMat);
    tire.castShadow = true;
    const sign=Math.sign(x),face=sign*(width*.5+.003),rimRadius=radius*(kind==='f1'?.66:.73);
    tireLabel(kind,tire,radius,face,sign);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rimRadius,radius*.032,preview?6:12,preview?32:64).rotateY(Math.PI/2),rimMat);
    ring.position.x=face;tire.add(ring);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimRadius,rimRadius,width*.63,48,1,true).rotateZ(Math.PI/2),darkMat);tire.add(barrel);
    const discMat=new THREE.MeshStandardMaterial({color:0x383b40,metalness:.82,roughness:.48});
    const disc=new THREE.Mesh(new THREE.CylinderGeometry(rimRadius*.82,rimRadius*.82,.022,48).rotateZ(Math.PI/2),discMat);
    disc.position.x=face*.55;tire.add(disc);
    const caliper=new THREE.Mesh(new THREE.BoxGeometry(.048,rimRadius*.40,rimRadius*.19),new THREE.MeshStandardMaterial({color:kind==='ferrari'||kind==='golf'?0xc31f26:0x45494e,roughness:.42,metalness:.28}));
    caliper.position.set(face*.73,rimRadius*.63,0);pivot.add(caliper);
    const count={ferrari:5,golf:5,van:6,truck:10,duck:5,f1:6,comet:7,manta:6}[kind];
    const fork=kind==='golf'||kind==='van';
    const blade=new THREE.Shape();
    const profile2D=kind==='golf'?[[.12,-.12],[.62,-.23],[1,-.09],[.99,.11],[.65,-.02],[.18,.12]]:
      [[.12,-.105],[.42,-.076],[.84,-.052],[.99,-.103],[1,.085],[.29,.115],[.12,.135]];
    for(const [i,[r,t]] of profile2D.entries()){
      const x=r*rimRadius,y=t*rimRadius*(fork?.68:1);
      if(i===0)blade.moveTo(x,y);else blade.lineTo(x,y);
    }
    const spokeGeo=new THREE.ExtrudeGeometry(blade,{depth:.016,bevelThickness:.003,bevelSize:.003,bevelSegments:preview?1:2});
    spokeGeo.translate(0,0,-.008).rotateY(Math.PI/2).rotateX(Math.PI/2);
    const spokes=new THREE.InstancedMesh(spokeGeo,rimMat,count*(fork?2:1));
    const transform=new THREE.Object3D();
    transform.position.x=face*.96;
    for(let i=0;i<spokes.count;i++){
      const a=2*Math.PI*(fork?Math.floor(i/2):i)/count;
      transform.rotation.x=a+(fork?(i%2?1:-1)*.127:0);
      transform.updateMatrix();
      spokes.setMatrixAt(i,transform.matrix);
    }
    tire.add(spokes);
    if(!preview && (kind==='ferrari'||kind==='golf')){
      const holes=new THREE.InstancedMesh(new THREE.CircleGeometry(.005,6).rotateY(sign*Math.PI/2),darkMat,48);
      for(let i=0;i<48;i++){
        const angle=i*Math.PI/12+(i%2)*.026,offset=rimRadius*(i%2?.727:.605);
        transform.position.set(face*.55+sign*.0115,Math.cos(angle)*offset,Math.sin(angle)*offset);
        transform.updateMatrix();holes.setMatrixAt(i,transform.matrix);
      }
      tire.add(holes);
    }
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(rimRadius*.25,rimRadius*.25,.038,24).rotateZ(Math.PI/2),rimMat);hub.position.x=face;tire.add(hub);
    const nutGeo=new THREE.CylinderGeometry(radius*.026,radius*.026,.026,6).rotateZ(Math.PI/2);
    const nuts=new THREE.InstancedMesh(nutGeo,darkMat,5);
    transform.rotation.set(0,0,0);
    for(let j=0;j<5;j++){
      const a=j/5*2*Math.PI;
      transform.position.set(face+sign*.006,Math.cos(a)*rimRadius*.17,Math.sin(a)*rimRadius*.17);
      transform.updateMatrix();nuts.setMatrixAt(j,transform.matrix);
    }
    tire.add(nuts);
    const emblem=new THREE.Mesh(new THREE.CircleGeometry(rimRadius*.133,24).rotateY(sign*Math.PI/2),kind==='ferrari'?accentMat:darkMat);
    emblem.position.x=face+sign*.022;tire.add(emblem);
    if(kind==='f1'){
      const cover=new THREE.Mesh(new THREE.CylinderGeometry(rimRadius*.95,rimRadius*.95,.015,56).rotateZ(Math.PI/2),carbon);
      cover.position.x=face+sign*.014;tire.add(cover);
      const print=canvasTexture(512,512,c=>{
        c.translate(256,256);c.font='900 32px sans-serif';c.textAlign='center';c.fillStyle='#ffc235';
        for(let j=0;j<2;j++){
          c.save();c.rotate(-.65);
          for(const ch of 'OCTANE  GP'){c.fillText(ch,0,-205);c.rotate(.139);}
          c.restore();c.rotate(Math.PI);
        }
      });
      const type=new THREE.Mesh(new THREE.PlaneGeometry(2*radius,2*radius).rotateY(sign*Math.PI/2),new THREE.MeshBasicMaterial({map:print,transparent:true,depthWrite:false}));
      type.position.x=face+sign*.004;tire.add(type);
      const sidewall=new THREE.Mesh(new THREE.TorusGeometry(radius*.78,.004,6,64).rotateY(Math.PI/2),accentMat);sidewall.position.x=face;tire.add(sidewall);
    } else if(!preview){
      for(const f of [-.22,0,.22]){const groove=new THREE.Mesh(new THREE.TorusGeometry(radius-.004,.004,5,48).rotateY(Math.PI/2),darkMat);groove.position.x=width*f;tire.add(groove);}
    }
    return mount(tire,pivot,width,radius,front);
  }
  for(const side of [-1,1]){
    wheel(side*wx,zf,true);
    if(Number.isFinite(V.wheelMidZ))wheel(side*wx,V.wheelMidZ,false,V.tires[0]);
    wheel(side*(V.wheelRearX??wx),zr,false);
    if(V.tagAxleZ)wheel(side*wx,V.tagAxleZ,false);
  }

  // driver helmet (hidden for the player: the camera lives there)
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.178, 32, 20),
    new THREE.MeshPhysicalMaterial({ color: isPlayer ? 0xffd166 : 0xdddddd, roughness: 0.15, metalness: 0.15, clearcoat: 1, envMapIntensity: 1.2 })
  );
  helmet.position.set(0,1.005,.17);
  const visorMaterial=new THREE.MeshPhysicalMaterial({color:0x071122,metalness:.53,roughness:.17,clearcoat:1});
  const visor=new THREE.Mesh(new THREE.SphereGeometry(.181,32,8,0,Math.PI,1.12,.53),visorMaterial);
  visor.rotation.y=Math.PI;helmet.add(visor);
  const band=new THREE.Mesh(new THREE.TorusGeometry(.174,.009,8,42),darkMat);
  band.rotation.x=Math.PI/2;band.position.y=.035;helmet.add(band);
  helmet.visible = kind === 'f1' || kind==='mclaren';
  helmet.castShadow = true;
  g.add(helmet);


  const contact=new THREE.Mesh(new THREE.PlaneGeometry(V.wheelX*3.0,(V.wheelRZ-V.wheelFZ)+2.15),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  contact.rotation.x=-Math.PI/2;contact.position.set(0,.024,(V.wheelRZ+V.wheelFZ)/2);g.add(contact);pads.push(contact);
  const brakeGlow=[];
  const lampPositions={comet:[.31,.546,1.477],manta:[.31,.546,1.643],ferrari:[.595,.681,2.285],
    golf:[.59,.825,2.146],van:[.645,.90,2.556],truck:[.94,.77,4.42]};
  if(!preview && lampPositions[kind]){
    const [x,y,z]=lampPositions[kind];
    const glowMat=new THREE.SpriteMaterial({map:makeSunTex(),color:0xff180a,opacity:.71,
      blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
    for(const side of [-1,1]){
      const glow=new THREE.Sprite(glowMat);
      glow.position.set(x*side,y,z);
      glow.scale.set(1.12,.46,1);
      glow.visible=false;
      g.add(glow);
      brakeGlow.push(glow);
    }
  }
  const painted=new Set();
  g.traverse(o=>{
    if(!o.material)return;
    for(const m of [o.material].flat())if(m.userData.paint)painted.add(m);
  });
  const car = {
    color:colorHex,
    repaint(value){
      if(V.fixedPaint)return;
      this.color=value;
      for(const m of painted){
        if(m.recoat)m.recoat(value);
        else m.color.setHex(value);
      }
    },
    group: g, pig, steerPivots, spinners, pads, helmet, driverParts, kind, v: V,
    exhaustV3: new THREE.Vector3(V.exhaust[0], V.exhaust[1], V.exhaust[2]),
    smokeAcc: 0,
    setBrakeLights(on) {
      tailMat.color.setHex(on?0xff3431:0xcd1019);
      for(const glow of brakeGlow)glow.visible=Boolean(on);
    },
  };

  /* ---- cockpit rig (player only) ---- */
  if (isPlayer && !imported) {
    const cockpitStart=g.children.length;
    const wheelGrp = new THREE.Group();
    wheelGrp.name=`${kind} steering wheel`;
    wheelGrp.position.set(V.seatX || 0, V.wheelC[0], V.wheelC[1]);
    wheelGrp.rotation.x = -0.42;
    if(kind==='f1'){
      // Leave an opening above the centre so the instrument readout stays visible.
      const path=[[-.118,.073],[-.154,.071],[-.158,-.07],[-.106,-.084],[.106,-.084],[.158,-.07],[.154,.071],[.118,.073]];
      const curve=new THREE.CatmullRomCurve3(path.map(([x,y])=>new THREE.Vector3(x,y,0)));
      wheelGrp.add(new THREE.Mesh(new THREE.TubeGeometry(curve,60,.024,12),carbon));
      const plate=new THREE.Mesh(new THREE.BoxGeometry(.26,.096,.027),carbon);
      plate.position.y=-.024;wheelGrp.add(plate);
    }else{
      const rim=new THREE.Mesh(new THREE.TorusGeometry(kind==='truck'?.215:.174,.022,16,72),darkMat);
      rim.scale.y=kind==='ferrari'?.84:1;wheelGrp.add(rim);
    }
    const gloveMat=new THREE.MeshStandardMaterial({color:0x2a2d32,roughness:.94});
    const gloveTrim=new THREE.MeshStandardMaterial({color:0x787c83,roughness:.82});
    const sleeveMat=new THREE.MeshStandardMaterial({color:0x171d29,roughness:.91});
    const teamTrim=new THREE.MeshStandardMaterial({color:V.tint,roughness:.6});
    const forearms=[];
    const gripRadius=kind==='truck'?.211:kind==='f1'?.157:.17;
    for (const gx of [-gripRadius, gripRadius]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.13, 10), darkMat);
      grip.position.set(gx, -0.02, 0.05);
      grip.rotation.x = 1.25;
      wheelGrp.add(grip);
      const glove=new THREE.Group();
      glove.name=`${kind} ${gx<0?'left':'right'} steering glove`;
      glove.position.set(gx,0,0);
      wheelGrp.add(glove);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.045,24,16),gloveMat);
      hand.position.set(0, -.025, .078);hand.scale.set(.85,1.17,.62);glove.add(hand);
      // The gloves follow the rim, but the elbows stay beside the seat.
      const sleeve=new THREE.Group();
      sleeve.name=`${kind} ${gx<0?'left':'right'} sleeve`;
      const band=(near,far,r0,r1,mat)=>{
        const piece=new THREE.Mesh(new THREE.CylinderGeometry(r1,r0,far-near,18),mat);
        piece.position.y=(near+far)/2;
        sleeve.add(piece);
      };
      band(0,.105,.031,.039,gloveMat);
      band(.105,.135,.04,.042,teamTrim);
      band(.135,.167,.042,.043,sleeveMat);
      band(.167,.185,.043,.044,gloveTrim);
      band(.185,1,.044,.061,sleeveMat);
      const elbow=wheelGrp.position.clone().add(new THREE.Vector3(Math.sign(gx)*.285,-.215,.425));
      forearms.push({sleeve,hand,elbow,glove,gx});
      g.add(sleeve);
      for(let j=0;j<4;j++){
        const finger=new THREE.Mesh(new THREE.CapsuleGeometry(.010,.026,3,8),gloveMat);finger.position.set(-Math.sign(gx)*.022,-.05+j*.023,.095);finger.rotation.z=-Math.sign(gx)*1.10;glove.add(finger);
      }
      const thumb=new THREE.Mesh(new THREE.CapsuleGeometry(.015,.035,4,10),gloveTrim);thumb.position.set(-Math.sign(gx)*.037,.018,.080);thumb.rotation.z=-Math.sign(gx)*.7;glove.add(thumb);
    }
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.03), darkMat);
    wheelGrp.add(spokeH);
    const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.03), darkMat);
    spokeL.position.y = -0.09;
    if(kind!=='f1')wheelGrp.add(spokeL);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(1,36,20),
      new THREE.MeshStandardMaterial({ color: 0x2c2c34 }));
    hub.scale.set(.076,.061,.025);wheelGrp.add(hub);
    putBadge(wheelGrp,kind,0,0,.026,.075);
    // Countersunk hub fixings and a stitched leather seam inside the rim.
    const boltGeo=new THREE.CylinderGeometry(.0042,.0042,.007,6).rotateX(Math.PI/2);
    const bolts=new THREE.InstancedMesh(boltGeo,rimMat,6);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      bolts.setMatrixAt(i,new THREE.Matrix4().makeTranslation(.052*Math.cos(a),.045*Math.sin(a),.02));
    }
    wheelGrp.add(bolts);
    if(kind!=='f1'){
      const stitching=new THREE.InstancedMesh(new THREE.BoxGeometry(.009,.0022,.002),
        new THREE.MeshStandardMaterial({color:kind==='golf'?0xff4d1a:0xaea28c}),76);
      const radius=kind==='truck'?.203:.162;
      for(let i=0;i<76;i++){
        const a=i*2*Math.PI/76,mat=new THREE.Matrix4().makeRotationZ(a+Math.PI/2+.23);
        mat.setPosition(radius*Math.cos(a),radius*Math.sin(a)*(kind==='ferrari'?.84:1),.019);
        stitching.setMatrixAt(i,mat);
      }
      wheelGrp.add(stitching);
    }
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.04), accentMat);
    marker.position.y = 0.19;
    if(kind==='f1'||kind==='ferrari'){
      if(kind!=='f1'){marker.position.y=.153;wheelGrp.add(marker);}
      for(let i=0;i<6;i++){
        const button=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.009,14).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:[0xe03638,0x4aabce,0xe9bb4b][i%3],roughness:.5}));button.position.set((i<3?-1:1)*(.08+(i%3)*.022),.023+(i%3)*.012,.023);wheelGrp.add(button);
      }
    }
    const hasPaddles=['f1','ferrari','golf','comet','manta','duck'].includes(kind);
    if(hasPaddles)for(const arm of forearms){
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.035),
        new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.6, roughness: 0.35 }));
      paddle.position.set(arm.gx*.9, 0.01, -0.07);
      wheelGrp.add(paddle);arm.paddle=paddle;
    }
    g.add(wheelGrp);
    const direction=new THREE.Vector3(),zAxis=new THREE.Vector3(0,0,1);
    const roadWheel=kind!=='f1'&&kind!=='ferrari',driverGrip=createRoadSteeringGrip();
    const stats={kind:roadWheel?'road':'yoke',wheelAngle:0,hands:[]};g.userData.steeringGrip=stats;
    car.turnWheel=(angle,shift=0,held=false,dt=0)=>{
      if(kind==='f1')angle=racingYokeAngle(angle);
      wheelGrp.rotation.z=angle;wheelGrp.updateMatrix();
      driverGrip.advance(angle,dt);stats.wheelAngle=angle;
      for(const {sleeve,hand,elbow,glove,gx,paddle} of forearms){
        const side=Math.sign(gx),pose=roadWheel?driverGrip.pose(angle,side):{angle,release:0};
        const correction=pose.angle-angle;
        // The visible wheel and its paddles retain their actual angular
        // travel. For a round rim the hand may regrip on its own half.
        const pull=hasPaddles&&Math.abs(correction)<.20&&!pose.release?Math.max(0,side*shift):0;
        if(paddle)paddle.position.z=-.07+.026*pull;
        glove.rotation.set(-.15*pull,0,correction);
        glove.position.set(gx,.004*pull,.012*pull+.045*pose.release).applyAxisAngle(zAxis,correction);
        glove.updateMatrix();
        sleeve.position.copy(hand.position).applyMatrix4(glove.matrix).applyMatrix4(wheelGrp.matrix);
        direction.subVectors(elbow,sleeve.position);
        sleeve.scale.y=direction.length();
        sleeve.quaternion.setFromUnitVectors(WORLD_UP,direction.normalize());
        stats.hands[side<0?0:1]={side,angle:pose.angle,release:pose.release,rimError:.045*pose.release};
      }
    };
    car.turnWheel(0);

    car.paintInstruments = instrumentCluster(g,kind,V,box);
    car.paintInstruments(0,0,0);
    car.interior=g.children.slice(cockpitStart);
    for(const piece of car.interior)piece.visible=false;

  }
  if(isPlayer || imported || V.shellScale.some(n=>n!==1)){
    // The suspended body moves independently of the tire contact patches.
    const axles=new Set(spinners.map(w=>w.parent));
    car.chassis=new THREE.Group();
    for(const part of [...g.children]){
      if(part!==contact && !axles.has(part))car.chassis.add(part);
    }
    car.chassis.scale.set(...V.shellScale);
    car.exhaustV3.multiply(car.chassis.scale);
    g.add(car.chassis);
  }

  scene?.add(g);
  return car;
}
