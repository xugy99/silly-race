import * as T from 'three';
import { paintTexture, scatter } from '../../shared/art.js';
import { at, bridge, gallery, liftSites } from './sites.js';
import { structures, timberCabins } from '../structures.js';

const red=0xde321d,ink=0x182638,metal=0x475866,white=0xe7f5ff;
const cube=new T.BoxGeometry();

export function chalets(scene,homes,texture,conditions){
  const wood=new T.MeshStandardMaterial({map:texture('alpine/timber.webp'),roughness:.87,envMapIntensity:.24});
  const powder=texture('alpine/powder.webp');
  wood.onBeforeCompile=shader=>{
    shader.uniforms.powder={value:powder};
    shader.vertexShader='varying vec3 cabin;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cabin=(instanceMatrix*vec4(position,1.)).xyz;
    `);
    shader.fragmentShader='uniform sampler2D powder; varying vec3 cabin;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec2 siding=vec2((cabin.x+cabin.z)*.147,cabin.y*.286);
      vec3 grain=texture2D(map,siding).rgb;
      vec3 snow=texture2D(powder,cabin.xz*.29).rgb;
      // The white roof and sill pieces carry snow. The darker beams and
      // shutters keep their paint, with the grain showing through.
      diffuseColor.rgb*=vColor.b>.55?snow*1.19:vec3(.21)+grain*vec3(2.7,3.6,4.6);
    `);
  };
  const parts=structures(scene,wood),panes=[];
  const glass=(p,w,h,l,yaw,strength)=>{
    const tint=new T.Color(0x3c5064).multiplyScalar(.58+.33*strength+.15*Math.cos(p.x));
    panes.push([p.x,p.y,p.z,w,h,l,yaw,tint]);
  };
  timberCabins(homes,{...parts,lamp:conditions.time==='day'?glass:parts.lamp},true);
  parts.flush();
  if(panes.length){
    const pane=new T.MeshStandardMaterial({map:texture('alpine/valley.webp'),roughness:.21,envMapIntensity:.26});
    pane.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 ray=reflect(-normalize(vViewPosition),normalize(vNormal));
        vec3 reflected=inverseTransformDirection(ray,viewMatrix);
        vec2 uv=vec2(.5+.45*reflected.x+.18*reflected.z,.3+reflected.y);
        vec2 border=min(vMapUv,1.-vMapUv);
        float frame=smoothstep(.018,.028,min(border.x,border.y));
        diffuseColor.rgb*=.21+frame*(.32+2.4*texture2D(map,uv).rgb);
      `);
    };
    scatter(scene,cube,pane,panes,false);
  }
}

function board(scene,track,i,x,y,w,h,map,angle=0){
  map.anisotropy=8;
  const panel=new T.Mesh(new T.PlaneGeometry(w,h),
    new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false}));
  panel.position.copy(at(track,i,x,y));
  panel.rotation.y=track.yaw[i]+angle;
  scene.add(panel);
}

function arch(scene,track,parts,lights,grid){
  const i=grid===1?13:31;
  const {block,beam,lamp}=parts;
  const loc=(x,y,z=0)=>at(track,i,x,y,z);
  const box=(x,y,w,h,d,c,z=0)=>block(loc(x,y,z),w,h,d,c,track.yaw[i]);
  const logo=paintTexture(1024,c=>{
    c.scale(1,6);c.fillStyle='#102138';c.fillRect(0,0,1024,180);
    for(const side of [-1,1]){
      c.save();c.translate(side===1?0:1024,0);c.scale(side,1);
      for(let x=0;x<235;x+=42){
        c.fillStyle=x<174?'#e03619':'#ff8e22';
        c.beginPath();c.moveTo(x-70,172);c.lineTo(x+5,0);
        c.lineTo(x+39,0);c.lineTo(x-36,172);c.fill();
      }
      c.restore();
    }
    c.textAlign='center';c.fillStyle='#fff';c.font='italic 1000 92px Arial';
    c.fillText('ALPINE PASS',512,103,600);
    c.font='bold 27px Arial';c.letterSpacing='6px';c.fillStyle='#ffab52';
    c.fillText('OCTANE   /   SNOW RALLY',512,146);
  });
  board(scene,track,i,0,6.57,14.4,2.36,logo);
  box(0,6.54,14.6,2.51,1.53,ink,.8);
  box(0,7.86,14.8,.17,1.67,white,.8);
  for(const side of [-1,1]){
    const x=side*6.84;
    box(x,2.8,1.07,6.7,1.6,red,.78);
    for(const d of [.02,1.5])box(x+.59*side,4.03,.17,8.3,.17,metal,d);
    for(const y of [.7,1.04,1.38,4.62,4.91])box(x,y,1.13,.15,1.67,white,.78);
    for(let j=0;j<6;j++){
      beam(loc(x+side*.68,1.29*j),loc(x+side*.68,1.29*(j+1),1.51),.12,.13,metal);
    }
    lamp(loc(x-side*.62,3.15),.065,4.2,.085,0,1.6,0xff7d35);
    lamp(loc(side*4.4,5.21),3.3,.082,.22,track.yaw[i],1.5,0xffe4c6);
  }
  box(0,4.91,4.16,1.13,1.01,ink,.54);
  const lens=new T.SphereGeometry(.198,12,8);
  for(let col=-2;col<=2;col++)for(const row of [-1,1]){
    const lamp=new T.Mesh(lens,new T.MeshBasicMaterial({color:0x301212,toneMapped:false}));
    lamp.position.copy(loc(col*.76,4.91+row*.232,-.07));scene.add(lamp);
    lights.push(lamp.material);
  }
  for(let col=-9;col<9;col++)for(let row=0;row<2;row++){
    block(at(track,0,(col+.5)*.64,.012,row*.64),.64,.024,.64,(col+row)%2?white:ink,track.yaw[0]);
  }
}

function markers(scene,track,parts){
  const jumpMap=paintTexture(256,c=>{
    c.fillStyle='#ffbd17';c.fillRect(0,0,256,256);
    c.strokeStyle='#111b24';c.lineWidth=9;c.strokeRect(6,6,244,244);
    c.fillStyle='#111b24';c.beginPath();c.moveTo(27,146);c.lineTo(145,80);c.lineTo(145,146);c.fill();
    c.setLineDash([11,9]);c.beginPath();c.moveTo(104,83);c.quadraticCurveTo(190,18,229,105);c.stroke();
    c.font='900 64px Arial';c.textAlign='center';c.fillText('JUMP',128,222);
  });
  function mount(i,x,w,h,map){
    for(const a of [-1,1])parts.block(at(track,i,x+a*w*.31,1.2,.13),.095,2.53,.1,metal,track.yaw[i]);
    board(scene,track,i,x,2.35,w,h,map);
  }
  for(const [j] of track.jumps)for(const side of [-1,1]){
    mount(j-Math.round(68/track.ds),side*7.31,1.67,1.67,jumpMap);
  }
  const sectors=['Fir valley','Switchbacks','High pass','North gallery','Ice falls','Viaduct','Village'];
  sectors.forEach((label,k)=>{
    const i=track.sToIdx((k+1)*1000);
    const map=paintTexture(256,c=>{
      c.fillStyle='#153762';c.fillRect(0,0,256,256);c.strokeStyle='#effbff';c.lineWidth=6;c.strokeRect(4,4,248,248);
      c.textAlign='center';c.fillStyle='#fff';c.font='italic 900 150px Arial';c.fillText(k+1,128,145);
      c.font='bold 28px Arial';c.fillText('KM',128,177);
      c.fillStyle='#ff731c';c.fillRect(6,192,244,58);c.fillStyle='#131927';
      c.font='900 26px Arial';c.fillText(label.toUpperCase(),128,230,219);
    });
    mount(i,7.44,1.77,1.77,map);
  });
  for(const [i,title] of [[812,'SUMMIT  155 m'],[gallery[0]-9,'AVALANCHE GALLERY'],[bridge[0]-12,'GLACIER VIADUCT']]){
    const map=paintTexture(512,c=>{
      c.scale(1,3);c.fillStyle='#182838';c.fillRect(0,0,512,171);
      c.fillStyle='#e24b1a';c.fillRect(0,0,20,171);c.fillRect(492,0,20,171);
      c.fillStyle='#fff';c.font='italic 900 60px Arial';c.textAlign='center';c.fillText(title,256,106,440);
    });
    mount(i,-8.73,4.38,1.46,map);
  }
}

// Timber bell tower above the chalets. Light shines through the louvers.
function tower(scene,track,parts,ground){
  const origin=at(track,24,20),yaw=track.yaw[24];
  origin.y=ground(origin.x,origin.z).y;
  const {block,lamp}=parts;
  const local=(x,y,z)=>new T.Vector3(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(origin);
  const box=(x,y,z,w,h,d,c)=>block(local(x,y,z),w,h,d,c,yaw);
  box(0,5.8,0,6.9,14,6.9,0xd6c2a3);
  box(0,15.16,0,6,4.9,6,0x774534);
  for(const y of [1.1,8.2,12.7,17.72]){
    box(0,y,0,7.62,.42,7.62,0x50352b);box(0,y+.27,0,7.76,.19,7.76,white);
  }
  for(const s of [-1,1])for(let k=-2;k<=2;k++){
    lamp(local(k,15.14,s*3.04),.62,2.6,.1,yaw,.76);
    lamp(local(s*3.04,15.14,k),.1,2.6,.62,yaw,.76);
  }
  const clock=paintTexture(256,c=>{
    c.translate(128,128);c.fillStyle='#ffdd9d';c.beginPath();c.arc(0,0,124,0,Math.PI*2);c.fill();
    c.strokeStyle='#241d24';c.lineWidth=12;c.stroke();c.fillStyle=c.strokeStyle;
    for(let j=0;j<12;j++){c.fillRect(-4,93,8,20);c.rotate(Math.PI/6);}
    c.beginPath();c.moveTo(-56,-34);c.lineTo(0,0);c.lineTo(68,-58);c.stroke();
  });
  const face=new T.Mesh(new T.CircleGeometry(1.7,32),new T.MeshBasicMaterial({map:clock}));
  face.position.copy(local(0,10.54,3.48));face.rotation.y=yaw;scene.add(face);
  const spire=new T.Mesh(new T.ConeGeometry(5.63,12,8),new T.MeshStandardMaterial({color:0x31505b}));
  spire.position.copy(local(0,23.84,0));spire.castShadow=true;scene.add(spire);
  box(0,30.26,0,.112,2.2,.112,metal);lamp(local(0,31.41,0),.25,.22,.25,0,2,red);
}

function villageLights(track,parts){
  // Short spans between chalet porches. The wire dips towards the centre.
  for(const i of [1893,1903,1913,6,21,34]){
    const point=x=>at(track,i,x,6.4+.014*x*x);
    for(const x of [-9,9]){
      parts.beam(at(track,i,x,-1),point(x),.12,.12,metal);
    }
    for(let k=-12;k<12;k++){
      const x=k*.75;
      parts.beam(point(x),point(x+.75),.035,.035,ink);
      const bulb=point(x);bulb.y-=.11;
      parts.lamp(bulb,.115,.19,.115,0,2.2,k%4?0xffc885:0xff5022);
    }
  }
}

function gondolas(scene,track,parts,sample,low){
  const lines=[];
  const enamel=new T.MeshStandardMaterial({roughness:.45});
  for(const i of liftSites){
    const p=(x,y,z)=>at(track,i,x,y,z);
    const a=track.yaw[i];
    // Stop short of any other bend and lift the cable over rising ground.
    let length=108;
    const ends=[-1,1];
    while(length>56 && ends.some(side=>{
      const end=p(side*length,0,0);
      return !track.farFromTrack(end.x,end.z,19);
    }))length-=6;
    const rise=ends.map(side=>{
      let lift=4+side*6;
      for(let d=24;d<=length;d+=6){
        const q=p(side*d,0,0);
        lift=Math.max(lift,(sample(q.x,q.z).y+7-q.y-16)*length/d);
      }
      return lift;
    });
    const cable=(x,z)=>p(x,16+rise[x>0?1:0]*Math.abs(x)/length,z);
    for(const side of [-1,1]){
      const z=2.6*side;
      for(let j=-12;j<12;j++){
        parts.beam(cable(length*j/12,z),cable(length*(j+1)/12,z),.083,.083,ink);
      }
      for(const distance of [27,length]){
        const x=side*distance,top=cable(x,0);
        const bottom=top.clone();bottom.y=Math.min(sample(top.x,top.z).y-2,top.y-5);
        parts.beam(bottom,top,.79,.86,metal);
        parts.block(top,.88,.65,7.6,metal,a);
        if(distance===length){
          const close=top.clone();
          close.y+=.75;
          parts.block(close,12.2,1.55,11.8,red,a);
          close.y+=.93;parts.block(close,12.5,.32,12,white,a);
          close.y-=6.54;parts.block(close,12,.53,11.4,metal,a);
          for(const z of [-5,5]){
            const glass=cable(x,z);glass.y-=2.3;
            parts.block(glass,11.5,4.92,.35,ink,a);
            glass.y+=1.1;parts.lamp(glass,11.6,.32,.39,a,.9);
          }
        }
        for(const dir of [-1,1]){
          parts.beam(top.clone().add(new T.Vector3(0,-3,0)),cable(x,dir*3.39),.32,.29,ink);
          parts.block(cable(x,dir*2.62),3.6,.46,.82,ink,a);
        }
      }
      // One moving batch per lift cabin, including windows and hanger.
      for(let j=0;j<(low?1:2);j++){
        const group=new T.Group();
        const panels=[[0,-.96,0,.14,2,.14,ink],[0,-1.92,0,3.53,.27,2.49,red],
          [0,-2.76,0,3.37,1.57,2.24,0x142c43],[0,-3.86,0,3.41,.78,2.27,red],
          [0,-3.49,0,3.45,.13,2.33,white],[0,-4.29,0,2.9,.18,2.02,ink]];
        for(const x of [-1.63,-.55,.55,1.63])panels.push([x,-2.76,0,.078,1.59,2.28,white]);
        scatter(group,cube,enamel,panels.map(([x,y,z,w,h,d,c])=>[x,y,z,w,h,d,0,c]),false);
        group.rotation.y=a;scene.add(group);
        lines.push(t=>{
          const span=2*length;
          const x=((t*5.7+i%31+j*length+side*16+3*length)%span-length)*side;
          group.position.copy(cable(x,z));
          group.rotation.z=.021*Math.sin(t*1.7+i);
        });
      }
    }
  }
  return t=>{for(const move of lines)move(t);};
}

export function resort(scene,track,lights,parts,sample,low,grid){
  arch(scene,track,parts,lights,grid);
  markers(scene,track,parts);
  tower(scene,track,parts,sample);
  villageLights(track,parts);
  return gondolas(scene,track,parts,sample,low);
}
