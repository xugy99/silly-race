import * as T from 'three';
import {canvasTexture} from '../shared/textures.js';
import {createRoadSteeringGrip} from './steering-grip.mjs';
import {rpmFor} from './instruments.js';

const sweep=1.5*Math.PI;
const angle=f=>Math.PI*.75+sweep*f;

// Fixed scales printed once. Needles rotate independently in front of the faces.
function dialFace(max,step,unit){
  return canvasTexture(512,512,c=>{
    c.translate(256,256);
    c.fillStyle='#100f12';c.fillRect(-256,-256,512,512);
    c.textAlign='center';c.textBaseline='middle';
    const ticks=max/step*5;
    for(let i=0;i<=ticks;i++){
      const a=angle(i/ticks),major=i%5===0;
      c.fillStyle=max===8&&i/ticks>=.8125?'#ff2516':'#ff8058';
      c.save();c.rotate(a);c.fillRect(major?203:218,-3,major?35:20,major?7:4);c.restore();
      if(major){
        c.font=max===240?'500 34px Arial':'bold 42px Arial';
        c.fillText(String(i/5*step),164*Math.cos(a),164*Math.sin(a));
      }
    }
    c.font='bold 26px Arial';c.fillStyle='#ff7451';c.fillText(unit,0,94);
  });
}

// Rounded edges catch the light on the dash, buttons and padded wheel centre.
function rounded(w,h,d,r){
  const geo=new T.BoxGeometry(w,h,d,8,8,8);
  const {position,normal}=geo.attributes;
  const p=new T.Vector3(),q=new T.Vector3(),limit=new T.Vector3(w/2-r,h/2-r,d/2-r);
  const low=limit.clone().negate();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    q.copy(p).clamp(low,limit);
    p.sub(q).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    q.addScaledVector(p,r);
    position.setXYZ(i,q.x,q.y,q.z);
  }
  return geo;
}

function trimTexture(){
  return canvasTexture(512,512,c=>{
    const data=c.createImageData(512,512);
    let seed=7;
    for(let i=0;i<data.data.length;i+=4){
      seed=Math.imul(1664525,seed)+1013904223|0;
      const grey=185+(seed>>>26);
      data.data.set([grey,grey,grey,255],i);
    }
    c.putImageData(data,0,0);
  },3,2);
}

export function mazdaCockpit(car,pbr){
  const vehicle=car.v,x=vehicle.seatX,dash=new T.Group();
  dash.name='Mazda6 GG dashboard';
  car.chassis.add(dash);
  car.interior=[dash];
  // Share the flipped rear camera. Each side uses its own crop.
  const mirrors=car.chassis.children.filter(part=>part.userData.mirrorSide);
  const glass=mirrors[0]?.material;
  const reflection=new T.MeshBasicMaterial({color:0xd2dce0});
  car.sideMirrors=texture=>{
    if(reflection.map===texture)return;
    reflection.map=texture;
    reflection.needsUpdate=true;
    for(const part of mirrors)part.material=texture?reflection:glass;
  };
  dash.visible=false;
  const grain=trimTexture();
  const plastic=(color,roughness=.74)=>new T.MeshStandardMaterial({color,roughness,
    emissive:color,emissiveIntensity:.43,emissiveMap:grain,map:grain,bumpMap:grain,bumpScale:.00035,envMapIntensity:.42});
  const anthracite=plastic(0x393532),black=plastic(0x151414),rubber=plastic(0x242120);
  const leather=new T.MeshStandardMaterial({color:0xd2c7bc,map:pbr.color,normalMap:pbr.normal,
    normalScale:new T.Vector2(.45,.45),roughness:.81,envMapIntensity:.33,emissive:0x2e2924,emissiveIntensity:.18});
  const gloveCover=new T.MeshStandardMaterial({color:0xd2d0cd,map:pbr['driver-fabric'],bumpMap:pbr['driver-fabric'],bumpScale:.00065,
    roughness:.97,envMapIntensity:.12,emissive:0x31302d,emissiveIntensity:.10});
  const fabric=new T.MeshStandardMaterial({color:0xb9b6b2,map:pbr['driver-fabric'],bumpMap:pbr['driver-fabric'],
    bumpScale:.0007,roughness:1,envMapIntensity:.11,emissive:0x292624,emissiveIntensity:.1});
  const satin=new T.MeshStandardMaterial({color:0xb7b4ae,metalness:.53,roughness:.39});
  const cabin=car.chassis.getObjectByName('Cabin').material;
  cabin.map=pbr['dash-grain'];cabin.bumpMap=null;
  cabin.normalMap=null;
  const speakers=car.chassis.getObjectByName('Speakers');
  if(speakers){
    const holes=canvasTexture(256,256,(c,w,h)=>{
      c.fillStyle='#b9b2a6';c.fillRect(0,0,w,h);
      for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
        c.fillStyle='#5f5b54';c.beginPath();c.arc(x+(y/8%2)*4,y,2.6,0,Math.PI*2);c.fill();
      }
    },2,2);
    speakers.material=new T.MeshStandardMaterial({color:0xdfd9cf,map:holes,bumpMap:holes,bumpScale:.00035,
      roughness:.83,vertexColors:speakers.geometry.hasAttribute('color'),envMapIntensity:.20});
    const geo=speakers.geometry=speakers.geometry.clone(),pos=geo.attributes.position;
    const uv=new Float32Array(pos.count*2);
    for(let i=0;i<pos.count;i++){uv[i*2]=pos.getZ(i)*10;uv[i*2+1]=pos.getY(i)*10;}
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  }
  cabin.color.setHex(0x3b3733);cabin.emissive.setHex(0x4c4740);cabin.emissiveIntensity=.20;cabin.envMapIntensity=.34;
  const red=new T.MeshBasicMaterial({color:0xff4326,toneMapped:false});
  function add(parent,part,x,y,z){
    part.position.set(x,y,z);parent.add(part);return part;
  }
  const group=(p,x,y,z)=>add(p,new T.Group(),x,y,z);
  const mesh=(p,geo,m,x,y,z)=>add(p,new T.Mesh(geo,m),x,y,z);
  const box=(p,m,x,y,z,w,h,d,r=0)=>mesh(p,r?rounded(w,h,d,r):new T.BoxGeometry(w,h,d),m,x,y,z);
  function pad(p,m,x,y,z,w,h,d){
    const part=mesh(p,new T.SphereGeometry(1,32,18),m,x,y,z);
    part.scale.set(w,h,d);return part;
  }
  function disc(p,m,x,y,z,r,depth){
    return mesh(p,new T.CylinderGeometry(r,r,depth,48).rotateX(Math.PI/2),m,x,y,z);
  }
  const ring=(p,m,x,y,z,r,t)=>mesh(p,new T.TorusGeometry(r,t,10,64),m,x,y,z);
  function print(p,x,y,z,w,h,draw,circle=false){
    const map=canvasTexture(512,Math.round(512*h/w),draw);
    const geo=circle?new T.CircleGeometry(w/2,48):new T.PlaneGeometry(w,h);
    return mesh(p,geo,new T.MeshBasicMaterial({map,toneMapped:false,transparent:true}),x,y,z);
  }
  function label(p,x,y,z,w,h,text,color='#d5d4d0'){
    return print(p,x,y,z,w,h,(c,W,H)=>{
      c.fillStyle=color;c.font='bold '+Math.floor(H*.84)+'px Arial';
      c.textAlign='center';c.textBaseline='middle';c.fillText(text,W/2,H/2,W);
    });
  }

  const cluster=group(dash,x-.021,.913,-.66);
  cluster.scale.setScalar(.94);
  cluster.rotation.x=-.19;
  pad(cluster,black,0,0,-.022,.212,.086,.037);
  function gauge(offset,r,max,step,unit){
    disc(cluster,black,offset,0,0,r+.004,.044);
    ring(cluster,satin,offset,0,.025,r,.0024);
    const mat=new T.MeshBasicMaterial({map:dialFace(max,step,unit),toneMapped:false});
    mesh(cluster,new T.CircleGeometry(r-.002,64),mat,offset,0,.023);
    const needle=group(cluster,offset,0,.027);
    needle.name=max===8?'Mazda6 tachometer needle':'Mazda6 speedometer needle';
    box(needle,red,r*.38,0,0,r*.94,.0030,.0014);
    disc(cluster,rubber,offset,0,.027,.007,.004);
    return value=>{needle.rotation.z=-angle(T.MathUtils.clamp(value/max,0,1));};
  }
  const lensMap=canvasTexture(256,256,(c,w,h)=>{
    const shine=c.createLinearGradient(20,0,160,230);
    shine.addColorStop(0,'rgba(200,215,229,.14)');shine.addColorStop(.27,'rgba(220,230,239,.045)');
    shine.addColorStop(.57,'rgba(255,255,255,0)');shine.addColorStop(1,'rgba(190,206,223,.035)');
    c.fillStyle=shine;c.fillRect(0,0,w,h);
  });
  const lensMat=new T.MeshBasicMaterial({map:lensMap,transparent:true,depthWrite:false,toneMapped:false});
  for(const [x,r] of [[-.115,.051],[0,.060],[.115,.051]]){
    const lens=mesh(cluster,new T.CircleGeometry(r-.002,64),lensMat,x,0,.033);
    lens.renderOrder=3;
  }
  const tach=gauge(-.115,.051,8,1,'x1000 r/min');
  const speedometer=gauge(0,.06,240,20,'km/h');
  const gearCanvas=canvasTexture(128,64,c=>{});
  const gearLabel=mesh(cluster,new T.PlaneGeometry(.031,.0155),new T.MeshBasicMaterial({map:gearCanvas,toneMapped:false}),0,-.043,.025);
  gearLabel.name='Mazda6 AT range display';
  let lastRange='';
  function showRange(range){
    if(range===lastRange)return;lastRange=range;
    const c=gearCanvas.image.getContext('2d');
    c.fillStyle='#100f12';c.fillRect(0,0,128,64);c.fillStyle='#ff754b';c.font='bold 48px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(range,64,32);gearCanvas.needsUpdate=true;
  }
  disc(cluster,black,.115,0,0,.052,.044);
  ring(cluster,satin,.115,0,.025,.051,.0024);
  // The simulation has no fuel or coolant model. Only print the scale.
  print(cluster,.115,0,.023,.097,.097,c=>{
    c.translate(-29,44);
    c.strokeStyle=c.fillStyle='#ff754b';c.lineWidth=5;c.font='bold 42px Arial';
    for(const [cx,left,right] of [[153,'E','F'],[359,'C','H']]){
      c.fillText(left,cx-83,187);c.fillText(right,cx+49,187);
      for(let j=-3;j<=3;j++){
        c.save();c.translate(cx,310);c.rotate(j*.25);c.fillRect(-3,-102,6,17);c.restore();
      }
      c.beginPath();c.arc(cx,310,9,0,Math.PI*2);c.stroke();
    }
  },true);

  function vent(parent,cx,cy,cz,r){
    disc(parent,black,cx,cy,cz,r,.022);
    ring(parent,rubber,cx,cy,cz+.011,r,.005);
    ring(parent,satin,cx,cy,cz+.016,r,.002);
    for(let j=-1;j<=1;j++){
      const vane=pad(parent,anthracite,cx,cy+j*r*.43,cz+.013,r-.003-.005*Math.abs(j),.004,.012);
      vane.rotation.x=.24;
    }
    box(parent,rubber,cx,cy,cz+.023,.016,.007,.005);
  }

  const slimMetal=new T.MeshStandardMaterial({color:0xa6a19b,metalness:.62,roughness:.38,envMapIntensity:.35});
  for(const side of [-1,1]){
    const edge=new T.CatmullRomCurve3([[side*.112,.895,-.647],[side*.123,.847,-.619],
      [side*.124,.773,-.578],[side*.113,.669,-.543],[side*.107,.603,-.494]].map(p=>new T.Vector3(...p)));
    mesh(dash,new T.TubeGeometry(edge,24,.0017,8,false),slimMetal,0,0,0);
  }
  // Sit the louvers and display in the original console openings.
  for(const i of [-1,0,1])vent(dash,i*.072,.831,-.609,.029);
  for(const side of [-1,1]){
    const end=group(dash,side*.646,.883,-.665);
    end.rotation.set(-.18,-side*.31,0);
    vent(end,0,0,0,.031);
  }
  const display=group(dash,0,.882,-.654);
  display.rotation.x=-.22;
  box(display,black,0,0,0,.154,.026,.004);
  label(display,0,0,.003,.141,.014,'FM 1    107.9     ST','#ff663f');

  // China-market piano-black fascia, recessed CD slot and sculpted tactile keys.
  const hazard=group(dash,0,.792,-.588);
  hazard.rotation.x=-.22;
  box(hazard,black,0,0,0,.065,.012,.007,.003);
  print(hazard,0,0,.004,.017,.009,(c,w,h)=>{
    c.strokeStyle='#d34336';c.lineWidth=8;
    c.beginPath();c.moveTo(w/2,h*.13);c.lineTo(w*.24,h*.84);c.lineTo(w*.76,h*.84);c.closePath();c.stroke();
  });
  const radio=group(dash,0,.747,-.552);
  radio.rotation.x=-.22;
  const radioBlack=new T.MeshStandardMaterial({color:0x161618,roughness:.59,metalness:.05,envMapIntensity:.18});
  const keyMat=new T.MeshStandardMaterial({color:0x292a2b,roughness:.52,metalness:.04});
  box(radio,radioBlack,0,0,0,.196,.095,.009,.004);
  box(radio,black,0,.032,.006,.122,.009,.004,.003);
  box(radio,slimMetal,0,.027,.006,.119,.0013,.004);
  for(const y of [.017,-.005]){
    const labels=y>0?['FM1','FM2','AM','CD','MEDIA']:['1','2','3','4','5','6'];
    const gap=.022;
    labels.forEach((text,i)=>{
      const x=(i-(labels.length-1)/2)*gap;
      box(radio,keyMat,x,y,.007,.020,.017,.007,.0027);
      label(radio,x,y,.011,.017,.008,text,'#bbbfc0');
    });
  }
  box(radio,black,0,-.021,.007,.127,.003,.004,.001);
  box(radio,keyMat,0,-.033,.008,.124,.012,.005,.002);
  for(const side of [-1,1]){
    for(const y of [.024,-.025]){
      disc(radio,black,side*.080,y,.006,.015,.009);
      ring(radio,slimMetal,side*.080,y,.012,.014,.0007);
      const knob=disc(radio,keyMat,side*.080,y,.012,.0115,.010);
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12;
        const rib=box(radio,rubber,side*.080+.0117*Math.cos(a),y+.0117*Math.sin(a),.012,.001,.004,.005);
        rib.rotation.z=a;
      }
    }
  }
  label(radio,-.080,.024,.018,.019,.006,'VOL','#d0d2d2');
  label(radio,.080,.024,.018,.020,.006,'SEEK','#d0d2d2');
  label(radio,-.080,-.025,.018,.019,.006,'POWER','#d0d2d2');
  label(radio,.080,-.025,.018,.020,.006,'TUNE','#d0d2d2');

  // The factory climate console has three raised, satin-ringed rotary controls.
  for(const side of [-1,0,1]){
    const dial=group(dash,side*.069,.647,-.541);
    dial.rotation.x=-.18;
    disc(dial,black,0,0,.002,.0305,.007);
    ring(dial,slimMetal,0,0,.007,.0275,.0018);
    disc(dial,keyMat,0,0,.011,.024,.013);
    ring(dial,rubber,0,0,.015,.022,.0011);
    print(dial,0,0,.018,.046,.046,c=>{
      c.fillStyle='#272829';c.fillRect(0,0,512,512);
      c.translate(256,256);
      c.strokeStyle='#c3c5c3';c.lineWidth=5;
      c.beginPath();c.arc(0,0,188,Math.PI*.8,Math.PI*2.2);c.stroke();
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#dadbd9';
      c.font='bold 51px Arial';
      c.fillText(side===-1?'FAN':side===0?'MODE':'TEMP',0,-74);
      c.font='bold 41px Arial';c.fillText(side===-1?'PUSH OFF':side===0?'PUSH':'PUSH AUTO',0,73);
      c.font='bold 58px Arial';c.fillText('−',-139,-80);c.fillText('+',139,-80);
      c.fillStyle='#e5e5e1';c.fillRect(-10,-201,20,31);
      if(side===1){
        for(const [a,col] of [[2.7,'#4f8dbb'],[.43,'#d65e43']]){
          c.strokeStyle=col;c.lineWidth=13;c.beginPath();c.arc(0,0,207,a-.16,a+.16);c.stroke();
        }
      }
    },true);
  }
  const climateKeys=group(dash,0,.691,-.557);
  climateKeys.rotation.x=-.18;
  for(const [i,name] of ['FRONT','REAR','RECIRC','A/C'].entries()){
    const x=(i-1.5)*.043;
    box(climateKeys,keyMat,x,0,0,.039,.015,.006,.003);
    label(climateKeys,x,0,.004,.034,.008,name,'#d5d5d3');
  }

  // Keep the steering assembly visible through the glass in chase view.
  const wheel=group(car.chassis,x,...vehicle.wheelC);
  wheel.name='Mazda6 steering wheel';
  wheel.rotation.x=-.42;
  ring(wheel,leather,0,0,0,.173,.019);
  ring(wheel,rubber,0,0,.013,.16,.001);
  const stitching=new T.InstancedMesh(new T.BoxGeometry(.001,.005,.001),anthracite,136);
  for(let i=0;i<stitching.count;i++){
    const a=i*Math.PI*2/stitching.count;
    stitching.setMatrixAt(i,new T.Matrix4().makeRotationZ(a+.2)
      .setPosition(.161*Math.cos(a),.161*Math.sin(a),.015));
  }
  wheel.add(stitching);
  // Put the supplied wheel, switches and emblem on the column axis.
  // The thin leather cover above gives both hands a uniform contact surface.
  const centre=group(wheel,0,0,0);
  centre.scale.set(.956,.956,.92);
  const column=group(centre,0,0,0);
  column.rotation.x=.45;
  let steeringPad;
  for(const name of ['SteeringBlack','SteeringChrome','SteeringIcons']){
    const part=car.chassis.getObjectByName(name);
    if(name==='SteeringBlack'){
      steeringPad=part.material=leather.clone();
      steeringPad.color.setHex(0x272626);steeringPad.map=pbr['dash-grain'];steeringPad.normalMap=null;
      steeringPad.roughness=.72;steeringPad.emissive.setHex(0x282726);steeringPad.emissiveIntensity=.12;
      steeringPad.vertexColors=part.geometry.hasAttribute('color');
    }
    if(name==='SteeringChrome')part.material=new T.MeshStandardMaterial({color:0xb7b8b6,metalness:.62,
      roughness:.29,envMapIntensity:.23,vertexColors:part.geometry.hasAttribute('color')});
    column.add(part);
    part.position.set(.3698,-.8715,.4515);
  }
  label(wheel,0,-.061,.024,.038,.009,'SRS AIRBAG','#797572');

  // Rubber road-car pedals, without the donor model's third clutch pedal.
  for(const [cx,width,height] of [[-.364,.099,.107],[-.258,.047,.142]]){
    const pedal=group(dash,cx,.403,-.914);pedal.rotation.x=-.29;
    box(pedal,satin,0,0,0,width,height,.009,.004);
    box(pedal,rubber,0,0,.009,width*.93,height*.93,.011,.004);
    for(let j=-3;j<=3;j++)box(pedal,black,0,j*height*.115,.016,width*.84,.004,.002);
  }
  // The Activematic selector has a fixed D range while the transmission shifts.
  const cover=plastic(0x252527,.43);
  box(dash,cover,.018,.536,-.354,.229,.04,.255,.018);
  box(dash,satin,.014,.559,-.381,.166,.012,.207,.009);
  box(dash,black,.017,.565,-.381,.101,.009,.184,.006);
  const selectorGrid=canvasTexture(512,640,(c,w,h)=>{
    c.fillStyle='#747675';c.fillRect(0,0,w,h);
    c.fillStyle='#19191b';c.fillRect(120,30,266,580);
    c.strokeStyle='#77787b';c.lineWidth=12;
    c.beginPath();c.moveTo(150,86);c.lineTo(150,524);c.lineTo(310,524);c.lineTo(310,315);c.stroke();
    c.fillStyle='#040405';c.lineWidth=30;c.strokeStyle='#040405';c.beginPath();c.moveTo(150,86);c.lineTo(150,524);c.lineTo(310,524);c.lineTo(310,315);c.stroke();
    c.fillStyle='#171719';c.font='bold 62px Arial';c.textAlign='center';
    ['P','R','N','D'].forEach((v,i)=>c.fillText(v,65,105+i*141));
    c.fillText('+',400,360);c.fillText('M',400,458);c.fillText('−',400,560);
  });
  const gate=mesh(dash,new T.PlaneGeometry(.154,.195),new T.MeshStandardMaterial({map:selectorGrid,color:0xa4a6a7,roughness:.51,metalness:.46,envMapIntensity:.25}),.014,.571,-.381);
  gate.rotation.x=-Math.PI/2;
  const stick=group(dash,-.018,.572,-.323);
  stick.name='Mazda6 5AT selector';
  mesh(stick,new T.CylinderGeometry(.006,.008,.079,28),satin,0,.039,0);
  mesh(stick,new T.CylinderGeometry(.014,.008,.022,28),satin,0,.072,0);
  const leverHead=new T.LatheGeometry([new T.Vector2(.012,.072),new T.Vector2(.019,.085),
    new T.Vector2(.027,.111),new T.Vector2(.03,.135),new T.Vector2(.021,.153),new T.Vector2(.004,.158),new T.Vector2(0,.158)],48);
  const leverTop=mesh(stick,leverHead,leather,0,0,0);leverTop.scale.z=.79;
  box(stick,black,.021,.118,0,.008,.026,.024,.004);
  const stitchPath=new T.CatmullRomCurve3([[-.014,.084,.013],[-.023,.110,.017],[-.017,.145,.017]].map(p=>new T.Vector3(...p)));
  mesh(stick,new T.TubeGeometry(stitchPath,16,.0007,6),satin,0,0,0);
  const rangePosition={P:-.454,R:-.412,N:-.369,D:-.328};
  box(dash,rubber,-.116,.513,-.153,.048,.09,.136,.017);
  const brake=group(dash,-.116,.556,-.137);
  brake.name='Mazda6 parking brake';
  box(brake,rubber,0,0,-.124,.029,.037,.248,.014);
  box(brake,leather,0,0,-.232,.039,.043,.159,.019);
  disc(brake,satin,0,0,-.316,.012,.019);
  for(const side of [-1,1]){
    const seam=new T.CatmullRomCurve3([[side*.013,.018,-.17],[side*.014,.02,-.225],[side*.013,.018,-.298]].map(p=>new T.Vector3(...p)));
    mesh(brake,new T.TubeGeometry(seam,16,.0007,6),anthracite,0,0,0);
  }
  const hands=driverHands({dash,vehicle,brake,group,pad,mesh,rubber,leather,anthracite,gloveCover,fabric});
  car.group.userData.steeringGrip=hands.stats;
  car.resetHands=hands.reset;
  car.turnWheel=(angle,shift,held,dt=0,drive={gear:0})=>{
    wheel.rotation.z=angle;
    const range=drive.gear<0?'R':drive.gear===0?'N':'D';
    stick.position.z=rangePosition[range];
    hands.update(angle,held,dt);
    showRange(range);
  };
  const skylight={value:.78};
  const cabinMaterials=new Set();
  function collect(part){
    part?.traverse(mesh=>{
      if(mesh.isMesh&&mesh.material?.isMeshStandardMaterial)cabinMaterials.add(mesh.material);
    });
  }
  collect(dash);collect(wheel);
  for(const name of ['Cabin','Console','Cloth','Speakers','Black','Mazda6 interior door handles'])collect(car.chassis.getObjectByName(name));
  for(const material of cabinMaterials){
    const base=material.onBeforeCompile;
    material.onBeforeCompile=(shader,renderer)=>{
      base.call(material,shader,renderer);
      shader.uniforms.mazdaSkylight=skylight;
      if(material===cabin||material===steeringPad){
        shader.vertexShader='varying vec3 cabinSurface; varying vec3 cabinGrainNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          cabinSurface=position;
          cabinGrainNormal=normal;
        `);
        shader.fragmentShader='varying vec3 cabinSurface; varying vec3 cabinGrainNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          vec3 grainAxis=abs(cabinGrainNormal);
          vec2 grainUv=grainAxis.y>max(grainAxis.x,grainAxis.z)?cabinSurface.xz:
                       grainAxis.x>grainAxis.z?cabinSurface.zy:cabinSurface.xy;
          vec3 grain=texture2D(map,grainUv*9.).rgb;
          diffuseColor.rgb*=mix(vec3(.84),grain,.55);
          ${material===cabin?`
          // Dark upper dash and armrest, sand-gray lower dash and door cards.
          float ax=abs(cabinSurface.x);
          float y=cabinSurface.y,z=cabinSurface.z;
          float aboveFloor=smoothstep(.325,.35,y);
          float lowerDash=(1.-smoothstep(.725,.738,y))*smoothstep(.135,.16,ax)*
                           (1.-smoothstep(-.41,-.36,z))*aboveFloor;
          float lowerDoor=smoothstep(.635,.67,ax)*(1.-smoothstep(.73,.77,y))*aboveFloor;
          float headliner=smoothstep(1.055,1.10,y)*smoothstep(.48,.56,ax);
          headliner=max(headliner,smoothstep(1.22,1.27,y));
          float seat=smoothstep(.10,.14,ax)*(1.-smoothstep(.64,.69,ax))*
                     smoothstep(.40,.45,y)*smoothstep(-.43,-.38,z);
          float lightTrim=max(seat,max(lowerDash,max(lowerDoor,headliner)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.231,.194)*mix(vec3(.89),grain,.45),lightTrim);
          `:''}

        `);
      }
      shader.fragmentShader='uniform float mazdaSkylight;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 cabinNormal=inverseTransformDirection(normal,viewMatrix);
        float openSky=.42+.58*max(0.,cabinNormal.y);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*mazdaSkylight*openSky*(1.-metalnessFactor)*vec3(.96,1.,1.03);
      `);
    };
    material.customProgramCacheKey=()=>material===cabin?'mazda-cabin-two-tone-v4':material===steeringPad?'mazda-steering-grain-v3':'mazda-cabin-skylight-v1';
  }
  car.setCabinLight=({time,weather})=>{
    skylight.value=time==='night'?.10:time==='dusk'?.48:weather==='snow'?.92:weather==='rain'?.71:1.05;
  };
  car.paintInstruments=(speed,rev,gear,points,index,note,rpm)=>{
    tach((rpm??rpmFor('mazda6',rev))/1000);
    speedometer(Math.abs(speed)*3.6);
    showRange(gear<0?'R':gear===0?'N':'D');
  };
}

// Bake three fits in hand coordinates once. The fingers curve around the
// steering rim and the straight parking brake handle.
function fitGrip(hand,side,fingers){
  const parts=[];
  const point=new T.Vector3();
  hand.updateMatrixWorld(true);
  hand.traverse(part=>{
    if(!part.isMesh)return;
    const geo=part.geometry;
    const local=hand.matrixWorld.clone().invert().multiply(part.matrixWorld);
    geo.applyMatrix4(local);
    part.position.setScalar(0);part.rotation.set(0,0,0);part.scale.setScalar(1);
    const rim=geo.attributes.position,handle=rim.clone();
    const loose=rim.clone(),open=rim.clone();
    for(let i=0;i<rim.count;i++){
      point.fromBufferAttribute(rim,i);
      const {x,y,z}=point;
      const radius=Math.hypot(x,z);
      const grip=Math.max(1,.0225/radius);
      handle.setXYZ(i,x*grip,y,z*grip);
      // Uncurl around the far side of the control before lifting the palm.
      // A direct blend to the next grip would cut through the rim.
      if(part.parent===fingers){
        let theta=Math.atan2(x*side,z);
        if(theta<0)theta+=Math.PI*2;
        const spread=radius+.026;
        const curl=.72*theta+.26;
        loose.setXYZ(i,side*spread*Math.sin(curl),y,spread*Math.cos(curl));
        open.setXYZ(i,side*(.025+radius),y,.032-.024*theta);
      }else{
        const lift=Math.max(0,.041-radius);
        loose.setXYZ(i,x*(1+lift/radius),y,z*(1+lift/radius));
        open.setXYZ(i,x,y,z+Math.max(0,.041-z)*.85);
      }
      const scale=Math.max(1,.0195/radius);
      const a=y/.173,r=.173+side*x*scale;
      rim.setXYZ(i,side*(r*Math.cos(a)-.173),r*Math.sin(a),z*scale);
    }
    geo.morphAttributes.position=[handle,loose,open];
    geo.computeVertexNormals();
    part.updateMorphTargets();
    parts.push(part);
  });
  return (reach,parking)=>{
    const release=Math.min(reach,1-reach);
    const loose=T.MathUtils.smoothstep(release,0,.09);
    const open=T.MathUtils.smoothstep(release,.09,.18);
    const grip=reach>.5?1-loose:0;
    for(const part of parts){
      const weights=part.morphTargetInfluences;
      weights[0]=parking?grip:0;
      weights[1]=loose-open;
      weights[2]=open;
    }
  };
}

function driverHands({dash,vehicle,brake,group,pad,mesh,rubber,leather,anthracite,gloveCover,fabric}){
  const up=new T.Vector3(0,1,0),normal=new T.Vector3(0,0,1),axis=new T.Vector3(1,0,0);
  const wheelCenter=new T.Vector3(vehicle.seatX,...vehicle.wheelC);
  const stats={kind:"road",wheelAngle:0,hands:[]};
  const steeringGrip=createRoadSteeringGrip();
  const arms=[-1,1].map(side=>{
    const hand=group(dash,0,0,0);
    hand.name=side<0?'Mazda6 left grip':'Mazda6 right grip';
    const rows=[[-.064,.013],[-.048,.025],[-.027,.033],[.001,.037],[.026,.034],[.044,.025],[.052,.006]];
    const palmShape=new T.LatheGeometry(rows.map(([y,r])=>new T.Vector2(r,y)),48);
    const palmVertices=palmShape.attributes.position;
    for(let i=0;i<palmVertices.count;i++){
      const y=palmVertices.getY(i),a=Math.atan2(palmVertices.getZ(i),palmVertices.getX(i));
      palmVertices.setXYZ(i,palmVertices.getX(i)+side*.012,y,palmVertices.getZ(i)*.57+.035+.002*Math.sin(a*4+y*66));
    }
    palmShape.computeVertexNormals();
    mesh(hand,palmShape,gloveCover,0,0,0);
    const fingers=group(hand,0,0,0);
    pad(hand,gloveCover,side*.004,.017,.033,.028,.025,.015);
    for(let j=-1;j<=1;j++){
      pad(hand,anthracite,side*.034,j*.016,.04,.014,.006,.006);
    }
    for(let i=0;i<4;i++){
      const y=.032-i*.021;
      const path=new T.CatmullRomCurve3([[.029,.022],[.031,-.002],[.021,-.022],[.002,-.029],[-.014,-.024]]
        .map(([x,z])=>new T.Vector3(x*side,y,z)));
      mesh(fingers,new T.TubeGeometry(path,12,i===3?.009:.0104,8),leather,0,0,0);
      pad(fingers,leather,-.014*side,y,-.024,.009,.009,.01);
    }
    const thumb=pad(hand,anthracite,-.016*side,.018,.025,.014,.036,.014);
    thumb.rotation.z=-side*.69;
    const fit=fitGrip(hand,side,fingers);
    const elbow=wheelCenter.clone().add(new T.Vector3(side*.13,-.35,.419));
    const sleeveShape=new T.CylinderGeometry(.065,.033,1,48,32);
    const vp=sleeveShape.attributes.position;
    for(let i=0;i<vp.count;i++){
      const y=vp.getY(i),x=vp.getX(i),z=vp.getZ(i),a=Math.atan2(z,x);
      const fold=1+.066*Math.sin(37*y+2*Math.sin(a*3))*Math.sin(a*2.1+1)+.025*Math.cos(80*y+7*a);
      vp.setX(i,x*fold);vp.setZ(i,z*fold);
    }
    sleeveShape.computeVertexNormals();
    const sleeve=mesh(dash,sleeveShape,fabric,0,0,0);
    const cuff=mesh(dash,new T.CylinderGeometry(.038,.034,.052,32),gloveCover,0,0,0);
    const wrist=new T.Vector3(),direction=new T.Vector3();
    const end=new T.Quaternion(),rotation=new T.Euler();
    const lift=new T.Vector3(),approach=new T.Vector3();
    function pose(angle,target,reach,parking,otherHandBusy=false){
      const steering=steeringGrip.pose(angle,side,otherHandBusy);
      const turn=steering.angle;
      hand.position.set(side*.173,0,0).applyAxisAngle(normal,turn)
        .applyAxisAngle(axis,-.42).add(wheelCenter);
      hand.rotation.set(-.42,0,turn);
      const rimTarget=hand.position.clone();
      if(reach===0)hand.position.add(new T.Vector3(0,0,.045*steering.release).applyQuaternion(hand.quaternion));
      if(reach>0){
        const across=T.MathUtils.smoothstep(reach,.36,.74);
        end.setFromEuler(rotation.set(parking?brake.rotation.x-Math.PI/2:-.98,0,parking?0:.4));
        lift.set(0,0,.185*T.MathUtils.smoothstep(reach,.16,.34)).applyQuaternion(hand.quaternion);
        approach.set(0,0,.155*T.MathUtils.smoothstep(1-reach,.14,.32)).applyQuaternion(end);
        hand.position.add(lift).lerp(approach.add(target),across);
        hand.quaternion.slerp(end,across);
      }
      fit(reach||steering.release*.18,parking&&reach>0);
      stats.hands[side<0?0:1]={side,angle:turn,release:reach||steering.release,rimError:hand.position.distanceTo(rimTarget),reach};
      wrist.set(side*.014,-.042,.048).applyQuaternion(hand.quaternion).add(hand.position);
      sleeve.position.lerpVectors(wrist,elbow,.5);
      sleeve.scale.y=direction.subVectors(elbow,wrist).length();
      sleeve.quaternion.setFromUnitVectors(up,direction.normalize());
      cuff.position.copy(wrist).addScaledVector(direction,.022);
      cuff.quaternion.copy(sleeve.quaternion);
    }
    return pose;
  });

  const smooth=T.MathUtils.smoothstep;
  const target=new T.Vector3();
  let hold,pull,reach,wasHeld;
  function reset(){hold=pull=reach=0;wasHeld=false;}
  reset();
  function update(angle,held,dt){
    hold=held&&!wasHeld?.24:Math.max(0,hold-dt);
    wasHeld=held;
    const pulling=held||hold>0;
    pull=T.MathUtils.clamp(pull+(pulling&&reach===1?1:-1)*dt*10,0,1);
    reach=T.MathUtils.clamp(reach+(pulling||pull>0?1:-1)*dt*8,0,1);
    brake.rotation.x=.21+.39*smooth(pull,0,1);
    target.set(0,0,-.24).applyQuaternion(brake.quaternion).add(brake.position);
    stats.wheelAngle=angle;steeringGrip.advance(angle,dt);
    arms[0](angle,null,0,false,reach>0);
    arms[1](angle,target,reach,true);
  }
  return {reset,update,stats};
}
