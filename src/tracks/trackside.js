import * as T from 'three';
import { paintTexture, scatter, seeded } from '../shared/art.js';

// One batch per material for all the buildings in the valley. Local +Z is
// the front porch, facing the road and slightly toward arriving drivers.
export function addLodges(scene,track,bank,width,clear){
  const timber=[],slates=[],plinths=[],windows=[],frames=[],left=[],right=[];
  const sites=[],random=seeded(561);
  for(const [i,side] of [[36,-1],[106,1],[197,-1],[283,1],[402,1],[521,-1],[617,1],[698,-1]]){
    const center=track.pos[i].clone().addScaledVector(track.right[i],side*15.5);
    if(!clear(center.x,center.z,13.8))continue;
    center.y+=bank(i,(15.5-width)/16,side)+.68;
    sites.push(center);
    const yaw=track.yaw[i]-side*1.14;
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    function add(set,x,y,z,w,h,d,color){
      set.push([center.x+x*cos+z*sin,center.y+y,center.z+z*cos-x*sin,w,h,d,yaw,color]);
    }
    const wood=[0x985d36,0x8c3c2a,0x744c37,0x9a6c3e][sites.length%4];
    const roof=sites.length%2?0x354558:0x79261c;
    add(plinths,0,-2.73,.34,8.35,5.46,7.35,0x716962);
    add(frames,0,.015,.53,8.74,.24,7.96,0x5e4133);
    for(let j=0;j<16;j++)add(timber,0,.175+j*.219,0,8,.22,6,j%3?wood:0x815336);
    // Narrower courses of timber close the gables beneath both roof slopes.
    for(let j=0;j<11;j++)add(timber,0,3.65+j*.215,0,8.1-j*.714,.219,6,wood);
    for(const sign of [-1,1]){
      add(sign===1?right:left,sign*2.27,4.765,0,5.31,.22,7.36,roof);
      add(frames,sign*4.46,3.42,0,.18,.25,7.38,0x392f29);
      for(const z of [3,-3])add(frames,sign*3.97,1.8,z,.16,3.68,.15,0x342e27);
    }
    add(frames,0,6.15,0,.26,.19,7.44,0x4c423a);
    add(plinths,2.31,5.37,-1.48,.83,3,.79,0x8e7964);
    add(frames,2.31,6.87,-1.48,.97,.19,.94,0x262931);
    add(frames,0,1.27,3.09,1.22,2.46,.2,0x39291e);
    add(windows,0,1.78,3.21,.69,.82,.05,0xd19e5c);
    for(const s of [-1,1]){
      for(let j=0;j<6;j++)add(frames,s*(.91+j*.59),.63,4.38,.095,1.14,.10,0x4f3424);
      add(frames,s*2.4,1.19,4.38,3.2,.11,.16,0x674634);
      for(let j=0;j<2;j++){
        const x=s*2.24;
        const light=random()>.5?0xffca7d:0xffe4b9;
        if(!j){
          add(frames,x,1.96,3,1.91,1.59,.18,0x291d17);
          add(windows,x,1.96,3.11,1.69,1.36,.04,light);
          add(frames,x,1.96,3.15,.063,1.46,.075,0x40291b);
          add(frames,x,2.11,3.15,1.83,.062,.065,0x40291b);
          add(frames,x,1.2,3.18,2.04,.09,.39,0xe3dbca);
        }else{
          add(frames,s*4.01,1.96,0,.2,1.59,2.8,0x291d17);
          add(windows,s*4.13,1.96,0,.045,1.36,2.57,light);
          for(const z of [-.48,.48])add(frames,s*4.18,1.96,z,.065,1.41,.087,0x40291b);
        }
      }
    }
    for(let j=0;j<7;j++)add(timber,0,-.06-j*.165,4.61+j*.255,1.83,.16,.32,wood);
    add(slates,0,2.99,3.76,8.74,.18,1.64,roof);
    for(const s of [-1,1])add(frames,s*3.91,1.46,4.24,.13,2.98,.13,0x39271b);
  }
  const cube=new T.BoxGeometry();
  const plank=paintTexture(256,(ctx,n)=>{
    ctx.fillStyle='#e2c193';ctx.fillRect(0,0,n,n);
    for(let j=0;j<420;j++){
      ctx.fillStyle=random()<.55?'#73432c2d':'#fff2e835';
      ctx.fillRect(random()*n,random()*n,6+random()*94,1+random()*2);
    }
    ctx.fillStyle='#23161277';ctx.fillRect(0,n-14,n,14);
  });
  const stone=new T.TextureLoader().load('./assets/concrete-diff.jpg');
  stone.colorSpace=T.SRGBColorSpace;
  scatter(scene,cube,new T.MeshStandardMaterial({map:plank,roughness:1}),timber);
  scatter(scene,cube,new T.MeshStandardMaterial({map:stone,roughness:1}),plinths);
  scatter(scene,cube,new T.MeshBasicMaterial(),windows,false);
  const paint=new T.MeshStandardMaterial({roughness:.62});
  scatter(scene,cube,paint,frames);
  scatter(scene,cube,paint,slates);
  // Rotate after scaling the unit box so the roof keeps its thickness.
  for(const [pieces,angle] of [[left,.526],[right,-.526]]){
    if(!pieces.length)continue;
    const [w,h,d]=pieces[0].slice(3,6);
    const geo=new T.BoxGeometry(w,h,d).rotateZ(angle);
    for(const item of pieces)item[3]=item[4]=item[5]=1;
    scatter(scene,geo,paint,pieces);
  }
  return (x,z)=>sites.some(p=>(x-p.x)**2+(z-p.z)**2<8.4**2);
}

// Each train passes between the two station buildings. Clip the carriages
// inside the portals so they cannot appear on a nearby section of the course.
export function addMetro(scene,track){
  const map=paintTexture(512,(c,n)=>{
    const metal=c.createLinearGradient(0,0,0,n);
    metal.addColorStop(0,'#47546d');metal.addColorStop(.18,'#deeaff');
    metal.addColorStop(.74,'#8995af');metal.addColorStop(1,'#22324a');
    c.fillStyle=metal;c.fillRect(0,0,n,n);
    c.fillStyle='#122141';c.fillRect(0,91,n,244);
    c.fillStyle='#21cdef';c.fillRect(0,346,n,22);
    c.fillStyle='#f75144';c.fillRect(0,372,n,10);
    for(let j=0;j<10;j++){
      const x=11+j*50;
      if(j===1||j===2||j===7||j===8){
        c.fillStyle='#4b5f79';c.fillRect(x-2,74,48,395);
        c.fillStyle='#99afc5';c.fillRect(x,78,44,383);
      }
      c.fillStyle=j%3?'#ffdcab':'#c6e9ff';c.fillRect(x+4,120,35,163);
      c.fillStyle='#ffffff';c.fillRect(x+4,120,35,18);
      if(j%4!==0){
        c.fillStyle='#384365';c.beginPath();c.ellipse(x+21,221,6,25,0,0,Math.PI*2);c.fill();
        c.fillRect(x+10,240,22,43);
      }
    }
    c.fillStyle='#11213b';c.fillRect(217,35,78,46);
    c.fillStyle='#ffb351';c.font='bold 39px monospace';c.fillText('M4',229,71);
  });
  map.anisotropy=4;
  const material=new T.MeshBasicMaterial({map,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float railX;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      railX=(instanceMatrix*vec4(transformed,1.)).x;`);
    shader.fragmentShader='varying float railX;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(abs(railX)>17.)discard;`);
  };
  const body=new T.BoxGeometry(12.2,3.33,2.82);
  // Only the car sides have doors and windows.
  const uv=body.attributes.uv;
  for(let j=0;j<16;j++)uv.setXY(j,.04,.065);
  const lines=[];
  for(const [line,index] of [59,148,299,459,606].entries()){
    const bridge=new T.Group();
    bridge.position.copy(track.pos[index]);
    bridge.rotation.y=track.yaw[index];
    scene.add(bridge);
    const girders=[],trim=[];
    const box=(items,x,y,z,w,h,d,color)=>items.push([x,y,z,w,h,d,0,color]);
    box(girders,0,7.31,0,35,.89,4.07,0x465065);
    for(const side of [-1,1]){
      box(girders,side*10.26,3.4,0,1.21,7.6,2.66,0x4e5764);
      box(girders,side*10.26,6.42,0,3.97,1.17,3.04,0x383e50);
      for(const z of [-2,2]){
        box(girders,0,7.68,z,34,.47,.12,0x0b1729);
        box(trim,0,7.59,z*1.05,34,.094,.098,0x61ebfa);
        box(girders,side*18.1,10,z*1.37,11.4,5.54,.66,0x202c45);
        for(let k=0;k<7;k++)box(trim,side*(13.2+1.52*k),10.05,z*1.56,1.26,1.93,.08,k%3?0x89b0d2:0x304464);
      }
      box(girders,side*18,12.89,0,12.2,.53,6.7,0x404b61);
      box(trim,side*18,12.76,0,12.27,.116,6.79,0xff934d);
      box(trim,side*4.1,6.84,0,2.61,.14,1.24,0xffeed7);
    }
    for(let x=-12;x<=12;x+=1.5)box(girders,x,7.16,0,.12,.68,4.2,0x252c39);
    scatter(bridge,new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.63}),girders);
    scatter(bridge,new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),trim,false);
    const train=new T.InstancedMesh(body,material,4);
    train.instanceMatrix.setUsage(T.DynamicDrawUsage);
    train.boundingSphere=new T.Sphere(new T.Vector3(0,9.51,0),19);
    bridge.add(train);
    lines.push({train,line});
  }
  const matrix=new T.Matrix4();
  return time=>{
    for(const {train,line} of lines){
      const x=((time*11.6+line*39+22)%158)-46;
      train.visible=x<63;
      if(!train.visible)continue;
      for(let j=0;j<4;j++)train.setMatrixAt(j,matrix.makeTranslation((line%2?-1:1)*(x-j*12.5),9.71,0));
      train.instanceMatrix.needsUpdate=true;
    }
  };
}
