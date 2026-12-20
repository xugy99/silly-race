import { bridge, gallery, liftSites } from '../tracks/alpine/sites.js';
import { WIDTH, HEIGHT } from './garage.js';
import * as T from 'three';
import { scatter, seeded, paintTexture } from '../shared/art.js';

const TAU=Math.PI*2;
const {clamp,smoothstep}=T.MathUtils;
const palettes={
  cape:  [0x446f56,0x9aba56,0x787153,0x49e9ed],
  blossom:[0x466c4f,0xa8b55d,0x765866,0xff668b],
  orbit: [0x141939,0x342e50,0x28264a,0x73f7d9],
  lake:  [0x63854c,0xabbe71,0x334c43,0xff8053],
  forest:[0x35573b,0x8ba854,0x263933,0xffb64b],
  mesa:  [0xb76135,0xf1b566,0x884630,0xff7643],
  alpine:[0x8aafbe,0xf7ffff,0x5b7188,0x5ddafa],
  city:  [0x15233d,0x324261,0x1a2546,0x43e7ff],
  neon:  [0x261e46,0x503468,0x241537,0xff4788]
};

// All distances use race metres. Widen the road and exaggerate the relief
// so the ribbon and grades remain legible on a small screen.
function model(key,track,course){
  const animated=[];
  const root=new T.Group(),random=seeded(371+key.charCodeAt(0));
  const {night,gravel}=course,alpine=key==='alpine',desert=key==='mesa';
  const [low,high,rock,accent]=palettes[key];
  const box=new T.Box3().setFromPoints(track.pos);
  const center=box.getCenter(new T.Vector3());
  const pos=track.pos.map(p=>new T.Vector3(p.x-center.x,p.y*(alpine?1.13:3.3),p.z-center.z));
  const n=pos.length,width=course.width*(alpine?3.12:1.8);
  const lake=key==='lake'?new T.Vector3():null;
  if(lake){
    const plateau=pos.filter(p=>p.y>19.8);
    for(const p of plateau)lake.add(p);
    lake.divideScalar(plateau.length);
  }
  function roadPoint(i,x=0,y=0){
    i=(i+n)%n;
    const p=pos[i].clone().addScaledVector(track.right[i],x);
    p.y+=y;
    return p;
  }
  // Build a rounded footprint around the actual course rather than a
  // rectangular block. The same boundary is used for camera framing.
  const planes=Array.from({length:56},(_,i)=>{
    const x=Math.cos(i*TAU/56),z=Math.sin(i*TAU/56);
    const d=Math.max(...pos.map(p=>p.x*x+p.z*z))+78;
    return {x,z,d:lake?Math.max(d,lake.x*x+lake.z*z+181):d};
  });
  function radius(x,z){
    let r=Infinity;
    for(const plane of planes){
      const dot=plane.x*x+plane.z*z;
      if(dot>0)r=Math.min(r,plane.d/dot);
    }
    return r;
  }
  function ground(x,z){
    let best=Infinity,y=0;
    for(let i=0;i<n;i+=3){
      const p=pos[i],d=(x-p.x)**2+(z-p.z)**2;
      if(d<best){best=d;y=p.y;}
    }
    const distance=Math.sqrt(best);
    const hills=smoothstep(distance,22,117);
    const wave=Math.sin(.027*x+.019*z)+Math.cos(.033*z-.008*x)+.37*Math.sin(x*.09+z*.05);
    // Blend the two hillsides into one plateau between distant corners.
    const plateau=night?1:alpine?9+155*smoothstep(-z-center.z,85,1270):11;
    let h=T.MathUtils.lerp(y,plateau,smoothstep(distance,25,77))-3.8+
      hills*(night?-1:((alpine?14:7)*(1.36+wave)));
    if(alpine){
      h=T.MathUtils.lerp(y-10,h-8,smoothstep(distance,26,75));
      const reservoir=Math.hypot((x+center.x-557)/246,(z+center.z+93)/174);
      h=T.MathUtils.lerp(-1,h,smoothstep(reservoir,.84,1.04));
    }
    if(lake)h=T.MathUtils.lerp(-4,h,smoothstep(Math.hypot(x-lake.x,z-lake.z),142,179));
    return {h,distance,wave};
  }
  const vertices=[],indices=[],colors=[],rim=[];
  const segments=alpine?262:144,rings=alpine?94:53;
  const color=new T.Color(),light=new T.Color(high);
  const layers=[[-7,1,rock],[-32,.989,rock],[-34,.986,0x18232f],[-39,.983,0x293540],
    [-41,.98,accent],[-48,.974,0x101723]];
  for(let j=0;j<=rings+layers.length;j++){
    for(let i=0;i<segments;i++){
      const a=TAU*i/segments,dx=Math.cos(a),dz=Math.sin(a);
      let r=radius(dx,dz),y;
      if(j<=rings){
        r*=j/rings;
        const {h,distance,wave}=ground(dx*r,dz*r);
        y=h+(random()-.5)*smoothstep(distance,20,62)*6;
        const tint=clamp(.57+.13*wave+random()*.12,0,1);
        color.setHex(low).lerp(light,tint).multiplyScalar(.68+.32*smoothstep(distance,11,38));
        if(alpine && y<0)color.setHex(0x78b6ce);
        if(key==='cape' && dx*r+center.x<-17){y=-1;color.setHex(0x3aadc8);}
        if(j===rings)rim.push(new T.Vector3(dx*r,y,dz*r));
      }else{
        const [depth,scale,tone]=layers[j-rings-1];
        r*=scale;y=depth+(j===rings+1?rim[i].y:0);
        color.setHex(tone).multiplyScalar(j===rings+2?.48:1);
      }
      vertices.push(dx*r,y,dz*r);colors.push(...color);
      if(j){
        const k=j*segments+i,l=j*segments+(i+1)%segments;
        indices.push(k-segments,l-segments,k,l-segments,l,k);
      }
    }
  }
  function mesh(points,triangles,shades,material){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    geo.setIndex(triangles);geo.computeVertexNormals();
    const m=new T.Mesh(geo,material);m.receiveShadow=true;root.add(m);
    return m;
  }
  mesh(vertices,indices,colors,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}));
  const cubes=[],lit=[],trees=[],rocks=[],caps=[],towers=[];
  const cube=new T.BoxGeometry();
  const solid=new T.MeshStandardMaterial({flatShading:true});
  const bright=new T.MeshBasicMaterial({toneMapped:false});
  const block=(list,i,x,y,w,h,d,c)=>list.push([...roadPoint(i,x,y).toArray(),w,h,d,track.yaw[i],c]);
  if(lake){
    const water=new T.Mesh(new T.CircleGeometry(155,64),new T.MeshStandardMaterial({color:0x1d9db5,roughness:.28}));
    water.rotation.x=-Math.PI/2;water.position.set(lake.x,0,lake.z);root.add(water);
    for(let i=0;i<43;i++){
      const angle=random()*TAU,d=random()*141;
      lit.push([lake.x+Math.cos(angle)*d,.12,lake.z+Math.sin(angle)*d,4+random()*13,.15,1,0,0x78dfef]);
    }
    const wheel=new T.Group();
    wheel.position.copy(lake);wheel.position.y=43;
    const ring=new T.Mesh(new T.TorusGeometry(36,1.4,6,44),new T.MeshBasicMaterial({color:0xfdf2cd}));
    wheel.add(ring);
    const cabins=[];
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      const spoke=new T.Mesh(cube,ring.material);
      spoke.rotation.z=a;spoke.scale.set(1,72,1);wheel.add(spoke);
      cabins.push([36*Math.sin(a),36*Math.cos(a),0,8,7,8,0,i%2?0xff4037:0x269dee]);
    }
    scatter(wheel,cube,bright,cabins,false);
    root.add(wheel);
    cubes.push([lake.x,20,lake.z,5,47,6,0,0x37425a],[lake.x,-1,lake.z,47,6,23,0,0xcfd1b8]);
    animated.push(t=>{wheel.rotation.z=t*.29;});
    for(let i=210;i<=258;i+=2)for(const side of [-1,1]){
      const h=4+Math.sin((i-210)*Math.PI/24)**2*37;
      block(cubes,i,side*15,h/2,2,h,2,0xe3431d);
      block(cubes,i,side*15,h,3,4,10,0xff5725);
      if(i%8===2)block(cubes,i,side*10,-16,6,32,6,0x7a8a88);
    }
  }
  // Lay continuous edge, surface and kerb bands over the same
  // cross-sections that drive the race and minimap.
  const road=[],tri=[],paint=[];
  const cuts=[-1.3,-1.04,-.91,.91,1.04,1.3];
  const roadColor=alpine?0xf8fdff:desert?0x9f4823:gravel?0xac693e:night?0x090f21:0x303b4a;
  for(let i=0;i<n;i++){
    const border=alpine?0x4890d9:gravel?0xf6cb89:night?accent:0xf6f8ef;
    const kerb=alpine?0x314462:night?0x5067af:gravel?0x825139:track.kAbs[i]>.004&&i%6<3?0xf44328:0xece2c9;
    for(let b=0;b<5;b++){
      const k=road.length/3;
      const shade=new T.Color([kerb,border,roadColor,border,kerb][b]);
      for(const [sample,col] of [[i,b],[i,b+1],[i+1,b+1],[i+1,b]]){
        road.push(...roadPoint(sample,cuts[col]*width).toArray());paint.push(...shade);
      }
      tri.push(k,k+1,k+2,k,k+2,k+3);
    }
    if(!gravel && i%5===0)block(lit,i,0,.39,1.55,.3,track.ds*2.4,0xe9ecff);
    if(i%4===0 && !(alpine&&i>bridge[0]&&i<bridge[1])){
      const depth=Math.max(8,pos[i].y+4);
      block(cubes,i,0,-depth/2-1,width*2.4,depth,track.ds*4.6,night?0x10142d:0x5d5548);
    }
  }
  mesh(road,tri,paint,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  // Start gantry and checkered grid.
  for(const s of [-1,1])block(cubes,0,s*(width+4),10,3,25,4,0x18202e);
  block(lit,0,0,23,width*2+12,7,5,0xff4331);
  for(let i=0;i<8;i++)for(let row=0;row<2;row++){
    block(lit,row,((i+.5)/4-1)*width,.6,width/4,.35,track.ds,(i+row)%2?0x14191d:0xffffff);
  }
  for(let j=0;j<(night?340:desert?260:1230);j++){
    const a=random()*TAU,dx=Math.cos(a),dz=Math.sin(a);
    const r=(radius(dx,dz)-20)*Math.sqrt(random());
    const x=dx*r,z=dz*r;
    const {h:y,distance}=ground(x,z);
    if(alpine && y<0)continue;
    if(distance<width+18 || (lake && Math.hypot(x-lake.x,z-lake.z)<165))continue;
    if(key==='cape' && (x+center.x<-12 || j%6))continue;
    if(key==='blossom'){
      const size=8+random()*14;
      cubes.push([x,y+size*.42,z,3,size,3,0,0x633037]);
      rocks.push([x,y+size,z,size*.64,size*.88,size*.64,random()*6,j%2?0xff87aa:0xffc4d8]);
      continue;
    }
    if(key==='orbit' && j%4)continue;
    if(night){
      const w=13+random()*20,d=14+random()*18;
      const h=Math.min(22+random()**2*(key==='orbit'?21:117),(distance-13)*1.15);
      const yaw=Math.round(Math.atan2(x,z)*2)*Math.PI/8;
      towers.push([x,y+h*.5-3,z,w,h+5,d,yaw,random()<.5?0xb5ccff:0xfbd4ea]);
      const c=[accent,0xa2eaff,0xff8278,0x8e83ff][j%4];
      lit.push([x,y+h-.2,z,w+1,1.9,d+1,yaw,c]);
      cubes.push([x,y+h+2,z,w*.86,3,d*.86,yaw,0x333d57]);
    }else if(desert){
      if(j%4===0){
        const green=0x377047;
        cubes.push([x,y+8,z,5,26,5,0,green],[x,y+7,z,19,4,4,0,green],
          [x-8,y+12,z,4,11,4,0,green],[x+8,y+10,z,4,8,4,0,green]);
        continue;
      }
      const size=Math.min(distance*.34,random()*26+7);
      const h=8+random()*size*1.9;
      const yaw=random()*TAU;
      for(let b=0;b<3;b++){
        const w=size*(1-.16*b);
        rocks.push([x,y-6+h*(.19+b*.34),z,w,6+h*.37,w*.81,yaw,[0x99381f,0xc45c2b,0xee9344][b]]);
      }
    }else if(alpine && distance>76 && j%9===0){
      const w=Math.min(distance*.45,24+random()*50),h=w*(.94+random()*.67);
      const yaw=random()*TAU;
      caps.push([x,y+h*.5-9,z,w,h,w,yaw,0x597488],[x,y+h*.8-9,z,.406*w,.413*h,.406*w,yaw,0xffffff]);
    }else{
      const h=alpine?20+random()*44:13+random()*24;
      const yaw=random()*TAU;
      const c=(alpine?[0x244b51,0x42716a,0x39706c]:[0x1c5239,0x408343,0x326636,0x6a9c49])[j%(alpine?3:4)];
      trees.push([x,y+h*.35-3,z,h*.29,h*.88,h*.29,yaw,c],
        [x,y+h*.68-3,z,h*.215,h*.69,h*.215,yaw,alpine?0xe5f6fc:c]);
    }
  }
  if(key==='cape'){
    for(const i of [12,29,51,121,201,313,418,537,612,681]){
      block(cubes,i,-42,28,5,62,5,0xfff3dc);
      const hub=new T.Group();hub.position.copy(roadPoint(i,-42,57));
      const rotor=new T.Group();hub.add(rotor);hub.rotation.y=track.yaw[i]+.68;root.add(hub);
      for(let j=0;j<3;j++){
        const blade=new T.Mesh(new T.BoxGeometry(4,30,3).translate(0,15,0),new T.MeshStandardMaterial({color:0xffffff}));
        blade.rotation.z=j*TAU/3;rotor.add(blade);
      }
      animated.push(t=>rotor.rotation.z=t*1.86+i);
    }
  }
  if(key==='blossom'){
    for(const i of [24,107,175,303,432,534,666]){
      for(const sign of [-1,1])block(cubes,i,sign*23,16,4,34,4,0xde3023);
      block(cubes,i,0,32,59,6,7,0xdc3514);block(cubes,i,0,38,64,5,9,0x261d30);
    }
  }
  if(key==='orbit'){
    for(const i of [29,66,114,203,303,427,526,611]){
      const sign=i%2?-1:1;
      const ship=new T.Group();ship.position.copy(roadPoint(i,sign*42));root.add(ship);
      scatter(ship,new T.CylinderGeometry(1,1,1,12),solid,[[0,36,0,10,72,10,0,0xf8edfc]],false);
      scatter(ship,new T.ConeGeometry(1,1,12),solid,[[0,85,0,10,26,10,0,0xff512a]],false);
      block(lit,i,sign*42,1,34,4,34,accent);
      const y=ship.position.y;
      animated.push(t=>ship.position.y=y+Math.max(0,Math.sin(t*1.4+i))*26);
    }
  }
  if(key==='city'){
    for(const i of [20,177,314,518,652]){
      block(cubes,i,0,25,122,6,16,0x74829b);
      for(const s of [-1,1]){
        block(cubes,i,s*29,11,7,31,11,0x506686);
        block(lit,i,s*29,21,56,1.8,16,accent);
      }
      const train=new T.Group();
      const coaches=[],windows=[];
      for(let j=-1;j<=1;j++){
        coaches.push([j*21,0,0,20,11,11,0,0xf5f4ef]);
        windows.push([j*21,1,0,18,4,11.4,0,0x153966],[j*21,-2,0,20,1.7,11.4,0,0x23deff]);
      }
      scatter(train,cube,solid,coaches);
      scatter(train,cube,bright,windows,false);
      train.rotation.y=track.yaw[i];root.add(train);
      const origin=roadPoint(i,0,34);
      animated.push(t=>train.position.copy(origin).addScaledVector(track.right[i],Math.sin(t*.67+i)*30));
    }
  }
  if(key==='neon'){
    for(const [start,end,c] of [[57,94,0x37e8ff],[364,407,0xff409a],[530,561,0xff9a43]]){
      for(let i=start;i<=end;i+=4){
        for(const s of [-1,1])block(lit,i,17*s,11,2.6,22,3,c);
        block(lit,i,0,22,37,2.6,3,c);
      }
    }
  }
  if(alpine){
    for(let i=bridge[0];i<bridge[1];i+=4){
      for(const side of [-1,1]){
        block(lit,i,side*width,14,4,32,4,0xbc3019);
        block(lit,i,side*width,29,5,5,track.ds*4.4,0xe53d20);
      }
      if(i%8===0)block(lit,i,0,28,2*width,5,4,0xdf3c1e);
    }
    for(let i=gallery[0];i<gallery[1];i+=3){
      block(cubes,i,0,15,2.5*width,5,track.ds*3.25,0x8398ad);
    }
    for(const i of liftSites){
      for(const side of [-1,1])block(cubes,i,side*36,20,3,53,4,0x334053);
      block(cubes,i,0,46,118,1.9,2,0x19273d);
      const cabin=new T.Group();
      scatter(cabin,cube,bright,[[0,0,0,13,14,10,0,0xe12b23],[0,1,0,14,6,11,0,0x172b4b]],false);
      cabin.rotation.y=track.yaw[i];root.add(cabin);
      const origin=roadPoint(i,0,39);
      animated.push(t=>cabin.position.copy(origin).addScaledVector(track.right[i],Math.sin(t*.43+i)*39));
    }
  }
  if(key==='forest'||alpine){
    for(const i of (alpine?[7,17,35,710,724,1195,1722,1784,1886,1899,1911]:[36,106,197,283,402,521,617,698])){
      const x=i%2?36:-36;
      block(cubes,i,x,6,19,17,27,0xc06733);block(cubes,i,x,16,24,5,30,alpine?0xfffffd:0x722920);
      block(lit,i,x,9,20,5,21,0xffcf74);
    }
  }
  scatter(root,cube,solid,cubes);
  scatter(root,cube,bright,lit,false);
  if(trees.length)scatter(root,new T.ConeGeometry(1,1,7),solid,trees);
  if(rocks.length)scatter(root,new T.CylinderGeometry(.86,1,1,8),solid,rocks);
  if(caps.length)scatter(root,new T.ConeGeometry(1,1,6),solid,caps);
  if(towers.length){
    const map=paintTexture(128,(ctx)=>{
      ctx.fillStyle='#252e4d';ctx.fillRect(0,0,128,128);
      for(let y=5;y<123;y+=8)for(let x=5;x<124;x+=13){
        ctx.fillStyle=random()<.67?'#344566':random()<.42?'#ffd992':'#96deff';
        ctx.fillRect(x,y,9,3.8);
      }
    });
    scatter(root,cube,new T.MeshBasicMaterial({map,toneMapped:false}),towers);
  }
  const racers=[0xff3222,0xffd346,0x47ccff].map(c=>{
    const car=new T.Group();root.add(car);
    const wheels=[];
    for(const x of [-5.5,5.5])for(const z of [-6,6])wheels.push([x,2.5,z,2,5,5,0,0x101623]);
    wheels.push([0,4,10,10,2,1,0,0xff3921]);
    scatter(car,cube,bright,wheels,false);
    const shell=new T.Mesh(cube,new T.MeshBasicMaterial({color:c,toneMapped:false}));
    shell.scale.set(11,5,20);shell.position.y=3.2;car.add(shell);
    const glass=new T.Mesh(cube,new T.MeshBasicMaterial({color:0x122233}));
    glass.scale.set(9,3,10);glass.position.y=6.3;car.add(glass);
    const headlights=new T.Mesh(cube,new T.MeshBasicMaterial({color:0xffffff}));
    headlights.scale.set(10,2,2);headlights.position.set(0,4,-10);car.add(headlights);
    return car;
  });
  return {root,rim,accent,animate(time){
    for(const update of animated)update(time);
    racers.forEach((car,j)=>{
      const t=(time*(56-j*2)+n*(1-j*.067))%n;
      const i=Math.floor(t),next=(i+1)%n;
      car.position.lerpVectors(pos[i],pos[next],t-i);
      car.position.y+=1;
      car.rotation.y=track.yaw[i];
    });
  }};
}

// This view uses the garage WebGL context. It never builds a race world,
// starts a second animation loop, or changes the driving camera.
export function makeTrackPreview(menu,low){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
  const light=new T.DirectionalLight(0xffebd3,2.35);
  light.position.set(-500,850,390);light.castShadow=!low;
  Object.assign(light.shadow.camera,{left:-690,right:690,bottom:-690,top:690,near:1,far:2000});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias=1.4;light.shadow.bias=-.00035;
  light.shadow.mapSize.set(1536,1536);
  scene.add(light,new T.HemisphereLight(0xe4f1ff,0xaca0a3,1.85));
  const bg=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{focus:{value:new T.Vector2()},resolution:{value:new T.Vector2()},accent:{value:new T.Color()}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 v;
      uniform vec2 focus,resolution;
      uniform vec3 accent;
      void main(){
        vec2 xy=(v-focus)*resolution;
        float d=length(xy)/min(resolution.x,resolution.y);
        vec2 cell=abs(fract(xy/38.+.5)-.5)*38.;
        float line=1.-smoothstep(0.,.95,min(cell.x,cell.y));
        vec3 glow=vec3(.027,.045,.075)+accent*.041;
        vec3 color=vec3(.003,.005,.012)+glow*(1.-smoothstep(.06,.68,d))*(.93+line*.24);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  bg.frustumCulled=false;bg.renderOrder=-1000;scene.add(bg);
  const uniforms=bg.material.uniforms;
  const models=new Map();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const trackButton=menu.querySelector('#viewTrack'),carButton=menu.querySelector('#viewCar');
  const hint=menu.querySelector('.note span');
  const stage=menu.querySelector('#trackStage');
  const carStage=menu.querySelector('#carStage');
  let active=null,drag=null,angle=0,elevation=.87,time=0,intro=0,direction=1,delay=0;
  let layout=null;
  function bounds(){
    // Both stages are positioned within the unscaled game screen.
    const x=stage.offsetLeft+stage.offsetWidth/2,y=stage.offsetTop+stage.offsetHeight/2;
    uniforms.resolution.value.set(WIDTH,HEIGHT);
    uniforms.focus.value.set(x/WIDTH,1-y/HEIGHT);
    const carRect={left:carStage.offsetLeft,width:carStage.offsetWidth,height:carStage.offsetHeight,
      bottom:carStage.offsetTop+carStage.offsetHeight};
    return {x,y,width:stage.offsetWidth,height:stage.offsetHeight,carRect};
  }
  function toggle(on){
    menu.classList.toggle('trackView',on);
    trackButton.setAttribute('aria-pressed',String(on));
    carButton.setAttribute('aria-pressed',String(!on));
    hint.textContent=on?'Drag either model to rotate':'Drag to rotate';
    drag=null;layout=null;
  }
  function car(){
    if(active)scene.remove(active.root);
    active=null;toggle(false);
  }
  function show(key,track,course,step=1){
    if(!models.has(key))models.set(key,model(key,track,course));
    const next=models.get(key);
    if(active===next)return;
    if(active)scene.remove(active.root);
    active=next;scene.add(active.root);
    uniforms.accent.value.setHex(active.accent);
    time=0;intro=motion.matches?1:0;direction=step;
    angle=key==='lake'?-.62:key==='alpine'?-.18:.46;elevation=key==='alpine'?1.03:.88;delay=0;
    toggle(true);
  }
  const events=new AbortController();
  const {signal}=events;
  menu.addEventListener('pointerdown',e=>{
    if(!active || e.target!==stage || !e.isPrimary)return;
    drag={x:e.clientX,y:e.clientY,angle,elevation};
    menu.setPointerCapture(e.pointerId);
  },{signal});
  menu.addEventListener('pointermove',e=>{
    if(!drag)return;
    angle=drag.angle-(e.clientX-drag.x)*.009;
    elevation=clamp(drag.elevation+(e.clientY-drag.y)*.006,.55,1.48);
    delay=2.5;
  },{signal});
  menu.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  return {show,car,get active(){return !!active;},
    render(renderer,dt,showroom){
      if(!active)return;
      const frame=layout??=bounds();
      if(!motion.matches){
        time+=dt;
        intro=Math.min(1,intro+dt/.78);
        delay-=dt;
        if(!drag && delay<=0)angle+=dt*.103;
      }else intro=1;
      const ease=(1-intro)**3;
      const yaw=angle-direction*.49*ease,pitch=elevation-.22*ease;
      const cx=Math.cos(yaw),sx=Math.sin(yaw),cy=Math.cos(pitch),sy=Math.sin(pitch);
      camera.position.set(sx*cy,sy,cx*cy).multiplyScalar(2050);
      camera.lookAt(0,0,0);
      // Fit the projected perimeter, including the plinth, during rotation.
      let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
      for(const p of active.rim){
        const x=p.x*cx-p.z*sx,y=-(p.x*sx+p.z*cx)*sy;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);
        minY=Math.min(minY,y-49*cy);maxY=Math.max(maxY,y+(p.y+54)*cy);
      }
      const scale=Math.max((maxX-minX)/frame.width,(maxY-minY)/frame.height)*(1.16+ease*.36);
      camera.left=(minX+maxX)/2-frame.x*scale;
      camera.right=camera.left+WIDTH*scale;
      camera.top=(minY+maxY)/2+frame.y*scale;
      camera.bottom=camera.top-HEIGHT*scale;
      camera.updateProjectionMatrix();
      active.animate(time);
      renderer.render(scene,camera);
      showroom.renderVehicle(frame.carRect);
    },
    dispose(){
      events.abort();
      for(const item of models.values())scene.add(item.root);
      const resources=new Set();
      scene.traverse(o=>{
        if(o.isInstancedMesh)resources.add(o);
        if(o.geometry)resources.add(o.geometry);
        if(o.material){
          resources.add(o.material);
          if(o.material.map)resources.add(o.material.map);
        }
      });
      for(const r of resources)r.dispose();
      light.shadow.dispose();
      scene.clear();models.clear();active=null;
    }
  };
}
