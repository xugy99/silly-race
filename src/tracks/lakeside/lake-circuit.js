import { structures, timberCabins } from '../structures.js';
import * as T from 'three';
import { seeded, paintTexture, scatter } from '../../shared/art.js';
import { LAKESIDE_ROAD_HALF_WIDTH } from '../road-profile.mjs';

const white=0xe7e3d9,orange=0xff5b12,coal=0x19202a,steel=0x727b83;
const point=(track,i,x=0,y=0)=>{
  const j=(i+track.N)%track.N;
  const p=track.pos[j].clone().addScaledVector(track.right[j],x);
  p.y+=y;return p;
};

function ribbon(scene,track,material,left,right,start=0,end=track.N,period=1){
  const positions=[],uv=[],indices=[];
  for(let i=start;i<=end;i++){
    const j=i%track.N;
    for(const [u,edge] of [left,right].entries()){
      positions.push(...point(track,j,...edge).toArray());
      uv.push(u,i*track.ds/period);
    }
    if(i===end)break;
    const a=(i-start)*2;
    indices.push(a,a+1,a+3,a,a+3,a+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;scene.add(mesh);
  return mesh;
}

function wearMap(){
  const rand=seeded(707);
  const map=paintTexture(1024,(ctx,n)=>{
    ctx.fillStyle='#ededed';ctx.fillRect(0,0,n,n);
    for(let j=0;j<4100;j++){
      const x=rand()*n,y=rand()*n;
      ctx.fillStyle='rgba(28,27,27,'+(rand()*.11)+')';
      ctx.fillRect(x,y,.5+rand()*2,2+rand()*44);
    }
    for(let i=0;i<32;i++){
      let x=rand()*n,y=rand()*n;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=0;j<23;j++){
        x+=rand()*9-4.4;y+=rand()*4;
        ctx.lineTo(x,y);
      }
      ctx.strokeStyle='rgba(22,21,20,.42)';ctx.lineWidth=rand()*1.6;ctx.stroke();
    }
    for(let i=0;i<28;i++){
      const x=rand()*n,y=rand()*n,r=30+rand()*90;
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(26,24,23,.19)');g.addColorStop(1,'rgba(25,23,23,0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;
  map.colorSpace=T.NoColorSpace;
  return map;
}

function tarmac(scene,track,texture){
  const wear=wearMap();
  const road=new T.MeshStandardMaterial({
    map:texture('lakeside/tarmac.webp'),normalMap:texture('asphalt-nor_gl.jpg'),roughnessMap:texture('asphalt-rough.jpg'),
    roughness:.88,normalScale:new T.Vector2(1.22,1.22),envMapIntensity:.61
  });
  road.onBeforeCompile=shader=>{
    shader.uniforms.wear={value:wear};
    shader.vertexShader='attribute float bend; varying float corner;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ncorner=bend;');
    shader.fragmentShader='varying float corner; uniform sampler2D wear;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      float lane=sin(p.y*.015)*1.64+sin(p.y*.034)*.68;
      float gritMask=texture2D(wear,vec2(p.x*.077,p.y*.035)).r;
      float edge=abs(p.x);
      float rut=abs(abs(p.x-lane)-.82);
      float shoulder=smoothstep(4.78,6.25,edge);
      float streak=texture2D(wear,vec2(p.x*.22,p.y*.013)).r;
      float rubber=exp(-rut*rut*2.)*(1.5-streak)*.64+.26*exp(-.17*pow(abs(p.x-lane),2.));
      float patches=texture2D(wear,p/vec2(12.5,21.)).r;
      patches=clamp(1.+(patches-1.)*1.58,.26,1.);
      vec3 grit=texture2D(map,p*.27).rgb;
      vec3 stone=texture2D(map,p*.114+vec2(.41,.17)).rgb;
      diffuseColor.rgb*=mix(grit,stone,.19)*vec3(1.09,1.09,1.07)*patches*(.79+.26*streak);
      diffuseColor.rgb*=1.-rubber*.87;
      float racingLine=exp(-.19*pow(abs(p.x-lane),2.));
      float scuffs=texture2D(wear,vec2((p.x-lane)*.43,p.y*.023)).r;
      diffuseColor.rgb*=1.+racingLine*(scuffs-.91)*1.8;
      float cracks=texture2D(wear,vec2(p.y,p.x)*.091).r;
      diffuseColor.rgb*=.61+.46*cracks;
      // Loose rubber collects near the outside of bends. Filter the
      // small specks with distance to keep the surface steady at speed.
      vec2 cell=p*17.;
      vec2 id=floor(cell);
      float scatter=fract(52.982*fract(dot(id,vec2(.06711,.005837))));
      float debris=length(fract(cell)-.5);
      float speck=1.-smoothstep(.09,.21,debris);
      float marbles=step(.84,scatter)*speck*shoulder*smoothstep(.002,.009,corner);
      diffuseColor.rgb*=1.-.8*marbles*(1.-smoothstep(.24,.9,fwidth(cell.x)));
      diffuseColor.rgb*=1.+.13*shoulder*(.74+streak);
      float seam=abs(fract((p.x+.37+.012*gritMask)/3.55)-.5);
      diffuseColor.rgb*=.7+.3*smoothstep(.001,.008,seam);
      float line=1.-smoothstep(.054,.082,abs(edge-6.26));
      float curb=smoothstep(6.43,6.46,edge)*step(.0032,corner);
      float gutter=smoothstep(6.47,6.52,edge)*(1.-curb);
      float joint=smoothstep(.965,.99,fract(p.y*.37));
      diffuseColor.rgb+=vec3(.143,.123,.095)*gutter*gritMask*(.51+5.*stone)*(1.-joint);
      vec3 enamel=mix(vec3(.74,.74,.68),vec3(.64,.038,.013),step(.5,fract(p.y*.244))*curb);
      diffuseColor.rgb=mix(diffuseColor.rgb,enamel*patches*(.29+grit*3.8),max(line,curb)*(.68+.32*patches));
      diffuseColor.rgb*=1.-.45*smoothstep(6.63,7.45,edge);
      float ridge=fract(p.y*1.952);
      diffuseColor.rgb*=1.-curb*(.43*step(.92,ridge)+.3*(1.-smoothstep(.5,.97,gritMask)));
      diffuseColor.rgb*=1.-.51*smoothstep(7.1,7.51,edge);
      float grate=step(7.08,edge)*step(edge,7.34)*gutter*step(.83,fract(p.y/5.6));
      diffuseColor.rgb*=1.-grate*(.45+.47*step(.4,fract(p.y*15.)));
      // Pools of warm light spill from the open pit awnings.
      float pits=1.-smoothstep(212.,235.,p.y);
      diffuseColor.rgb+=pits*vec3(.034,.019,.007)*pow(edge/7.52,4.)*(.58+.42*cos(p.y*.786));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-.175*rubber+.4*(patches-.82),.44,.89);
    `);
  };
  road.normalMap.repeat.set(.32,.32);
  road.roughnessMap.repeat.set(.32,.32);
  const deck=ribbon(scene,track,road,[-LAKESIDE_ROAD_HALF_WIDTH,0],[LAKESIDE_ROAD_HALF_WIDTH,0]);
  deck.name='racing-surface';
  const uv=deck.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*15.04-7.52);
  const bends=Float32Array.from({length:uv.count},(_,i)=>track.kAbs[Math.floor(i/2)%track.N]);
  deck.geometry.setAttribute('bend',new T.BufferAttribute(bends,1));
  // A second set of curved, narrow lock-up marks leads into the turns.
  const rand=seeded(765);
  const rubber=new T.MeshBasicMaterial({color:0x120f0d,transparent:true,opacity:.19,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const verts=[],faces=[];
  for(const corner of [126,236,291,376,451,497,640,662]){
    for(let j=0;j<9;j++){
      const start=corner-5-Math.floor(rand()*24),len=3+Math.floor(rand()*11);
      const x0=rand()*6-3,bend=rand()*2.6-1.3;
      for(const side of [-1,1]){
        for(let k=0;k<=len;k++){
          const i=start+k,x=x0+side*.8+bend*(k/len)**2;
          const a=verts.length/3,w=.105*Math.sin(k/len*Math.PI)**.35;
          verts.push(...point(track,i,x-w,.006).toArray(),...point(track,i,x+w,.006).toArray());
          if(k<len)faces.push(a,a+1,a+3,a,a+3,a+2);
        }
      }
    }
  }
  const marks=new T.BufferGeometry();
  marks.setAttribute('position',new T.Float32BufferAttribute(verts,3));marks.setIndex(faces);
  scene.add(new T.Mesh(marks,rubber));
}

function sign(scene,p,yaw,w,h,text,bg,ink,accent=false){
  const canvas=document.createElement('canvas');
  canvas.width=w>4?1536:256;canvas.height=Math.round(canvas.width*h/w);
  const g=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  g.fillStyle=bg;g.fillRect(0,0,W,H);
  if(accent){
    g.fillStyle='#ff6b15';g.fillRect(0,.92*H,W,H*.08);
    for(const x of [.045,.075,.88,.91]){
      g.beginPath();g.moveTo(x*W,H*.74);g.lineTo((x+.034)*W,H*.21);
      g.lineTo((x+.056)*W,H*.21);g.lineTo((x+.022)*W,H*.74);g.fill();
    }
  }
  g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
  g.font='italic 900 '+Math.floor(.76*H)+'px Arial, sans-serif';
  g.fillText(text,W*.5,H*.51,W*(accent?.68:.9));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.58}));
  face.position.copy(p);face.rotation.y=yaw;face.receiveShadow=true;scene.add(face);
}

// Roll the steel strip around the bends. Its two curved ribs catch the
// sky at different angles. A single mesh covers an entire run of rail.
function guardrail(scene,track,side,from,to,material){
  const section=[[7.76,.34],[7.67,.35],[7.52,.44],[7.51,.48],[7.59,.55],[7.61,.59],
    [7.52,.66],[7.51,.70],[7.6,.78],[7.69,.8],[7.74,.77]];
  const positions=[],uv=[],colors=[],indices=[];
  for(let i=from;i<=to;i++){
    for(const [j,[x,h]] of section.entries()){
      positions.push(...point(track,i,side*x,h).toArray());
      uv.push(track.ds*i*.31,j*.031);
      const shade=[.32,.41,.67,.85,.52,.41,.81,.97,.89,.85,.62][j];
      colors.push(shade,shade,shade);
      if(i===from||!j)continue;
      const a=positions.length/3-1,b=a-section.length;
      indices.push(b-1,b,a,a,a-1,b-1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const rail=new T.Mesh(geometry,material);
  rail.receiveShadow=rail.castShadow=true;
  scene.add(rail);
}

function safety(scene,track,{block,beam,lamp},texture,low){
  const concrete=new T.MeshStandardMaterial({map:texture('concrete-diff.jpg'),color:0x8b9298,side:T.DoubleSide,roughness:.87});
  const pitWall=new T.MeshStandardMaterial({map:texture('concrete-diff.jpg'),side:T.DoubleSide,roughness:.85});
  pitWall.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      vec3 stain=texture2D(map,vec2(p.y,p.x*.37)).rgb;
      float foot=smoothstep(.04,.63,p.x);
      float joint=1.-smoothstep(.002,.006,abs(fract(p.y)-.5));
      float trim=step(.72,p.x)*step(p.x,.83);
      diffuseColor.rgb=mix(vec3(.65,.63,.58),vec3(.95,.11,.009),trim);
      diffuseColor.rgb*=(.44+.56*stain)*(.51+.49*foot)*(1.-.6*joint);
    `);
  };
  const wire=paintTexture(256,g=>{
    g.lineWidth=3;g.strokeStyle='#363943';
    for(let i=-256;i<=512;i+=32){
      g.beginPath();g.moveTo(i,0);g.lineTo(i+256,256);g.moveTo(i,0);g.lineTo(i-256,256);g.stroke();
    }
  });
  wire.wrapS=wire.wrapT=T.RepeatWrapping;
  const fencing=new T.MeshBasicMaterial({map:wire,transparent:true,opacity:.58,side:T.DoubleSide,depthWrite:false});
  fencing.forceSinglePass=true;
  const galvanized=new T.MeshStandardMaterial({map:texture('concrete-diff.jpg'),color:0xd1d3d6,
    vertexColors:true,roughness:.46,metalness:.52,envMapIntensity:.86,side:T.DoubleSide});
  galvanized.color.multiplyScalar(1.49);
  for(const side of [-1,1]){
    const edge=(x,y)=>[side*x,y];
    guardrail(scene,track,side,62,170,galvanized);
    guardrail(scene,track,side,390,704,galvanized);
    ribbon(scene,track,concrete,edge(7.48,-.8),edge(7.48,.18),0,track.N,3.5);
    ribbon(scene,track,concrete,edge(7.48,.18),edge(7.96,.18),0,track.N,2);
    for(const [a,b] of [[0,62],[704,track.N]]){
      ribbon(scene,track,pitWall,edge(7.46,.04),edge(7.46,1.09),a,b,track.ds);
    }
    for(const [a,b] of [[0,62],[118,163],[418,486],[583,track.N]]){
      ribbon(scene,track,fencing,edge(7.93,.8),edge(7.93,3.3),a,b,2.5);
    }
    for(let i=0;i<track.N;i++){
      const at=(x,h,j=i)=>point(track,j,side*x,h);
      const fence=i<62||i>=118&&i<163||i>=418&&i<486||i>=583;
      const pit=i<62||i>703,bridge=i>=170&&i<390;
      const height=fence?3.35:.98;
      block(at(7.89,height*.5),.105,height,.135,0x575f66,track.yaw[i]);
      if(fence){
        beam(at(7.9,3.32),at(7.9,3.32,i+1),.058,.055,steel);
        beam(at(7.9,3.32),at(7.52,3.91),.078,.086,steel);
        beam(at(7.52,3.91),at(7.52,3.91,i+1),.038,.038,steel);
      }
      if(pit){
        beam(at(7.65,.52),at(7.65,.52,i+1),.33,1.13,0xc3bfad);
        beam(at(7.65,1.12),at(7.65,1.12,i+1),.41,.062,steel);
        block(at(7.45,.92),.038,.082,.22,coal,track.yaw[i]);
        block(at(7.42,.92),.035,.038,.15,white,track.yaw[i]);
      }else if(bridge){
        for(const h of [.39,.94])beam(at(7.61,h),at(7.61,h,i+1),.16,.105,0x586370);
      }else{
        block(at(7.735,.58),.24,.4,.17,0x474c4b,track.yaw[i]);
        if(!low)for(const h of [.456,.685])block(at(7.496,h),.042,.044,.048,0xa3a292,track.yaw[i]);
      }
      if(i%4===0){
        const yaw=track.yaw[i];
        block(at(7.58,1.02),.17,.135,.28,coal,yaw);
        lamp(at(7.58,1.02).addScaledVector(track.tan[i],-.149),.144,.08,.026,yaw,
          bridge?.95:.43,side<0?0xff7829:0xffdb92);
      }
    }
  }
  for(const turn of [132,249,304,400,469,651]){
    const side=Math.sign(track.kSmooth[turn])||1;
    for(const [gap,label] of [[39,'150'],[26,'100'],[13,'50']]){
      const i=turn-gap;
      if(i>202&&i<335&&label!=='50')continue;
      block(point(track,i,side*8.25,1.16),.12,2.4,.14,steel,track.yaw[i]);
      sign(scene,point(track,i,side*8.25,2.14),track.yaw[i],2,1.15,label,'#f7f3df','#11161a');
    }
    for(let k=-4;k<=8;k+=4){
      const i=turn+k;
      block(point(track,i,side*8.3,1.13),.09,2.25,.09,steel,track.yaw[i]);
      sign(scene,point(track,i,side*8.3,1.91),track.yaw[i]-side*.48,1.45,1.5,side>0?'❮':'❯','#202027','#ffd32b');
    }
  }
}

// The deck follows the original curve. Each stay starts at a fixed point
// on a raked pylon and lands on the outside of its own curved edge beam.
function viaduct(track,{block,beam,lamp}){
  for(let i=167;i<392;i++){
    for(const side of [-1,1]){
      const p=(j,x,h)=>point(track,j,side*x,h);
      beam(p(i,7.35,-.66),p(i+1,7.35,-.66),1.15,1.22,0x8b4229);
      if(i%10===0){
        block(p(i,6,-track.pos[i].y*.5-2),2.45,track.pos[i].y+3,2.6,0x8e8880,track.yaw[i]);
        if(side===1)beam(p(i,6,-2),p(i,-6,-2),2,1.6,steel);
      }
    }
  }
  for(const i of [208,248,288,328,368]){
    const at=(x,y)=>point(track,i,x,y);
    for(const s of [-1,1]){
      const foot=at(s*9.18,-2.6),peak=at(s*5.78,32);
      beam(foot,peak,1.5,1.85,0xbb421e);
      beam(at(s*10,-2.6),at(s*6.6,32),.19,2.02,0xf68c45);
      block(at(s*9,-1),2.55,5,3.8,0x83817b,track.yaw[i]);
      for(const dir of [-1,1])for(let j=1;j<=9;j++){
        const base=point(track,i+dir*j*2,s*8.28,.14);
        const anchor=foot.clone().lerp(peak,.51+.05*j);
        beam(anchor,base,.091,.091,0xe9e1d0);
        beam(base,base.clone().lerp(anchor,.062),.177,.177,0x393939);
        block(anchor,1.84,.28,2.17,0x96391d,track.yaw[i]);
        block(base,.4,.82,.58,0x873218,track.yaw[i]);
      }
    }
    // Expansion joints and edge beacons emphasize the spacing of the spans.
    for(const d of [-.19,0,.19])block(at(0,.004).addScaledVector(track.tan[i],d),14.95,.007,.085,0x2d2927,track.yaw[i]);
    for(const s of [-1,1]){
      block(at(s*5.78,32.08),1.65,.27,2.1,coal,track.yaw[i]);
      lamp(at(s*5.78,32.42),.24,.52,.24,track.yaw[i],2.6,0xff2306);
      for(const k of [3.5,7.5,11.5]){
        const x=s*(8.91-k*.098);
        lamp(at(x,k),.23,.12,2.03,track.yaw[i],1.5);
      }
    }
    beam(at(-6.46,25),at(6.46,25),1.4,1.09,0xb24422);
    beam(at(-5.99,31),at(5.99,31),1.3,1.1,0xce5123);
    for(let n=-2;n<2;n++){
      beam(at(n*3,25.5),at((n+1)*3,30.5),.32,.33,0x772c1f);
    }
  }
}

function pitLane(scene,track,{block,beam,lamp},lights,texture){
  const at=(x,y,z)=>new T.Vector3(-125.5+x,.5+y,-445.5+z);
  const glass=new T.MeshPhysicalMaterial({color:0x244359,metalness:.58,roughness:.22,clearcoat:1});
  const pavement=new T.MeshStandardMaterial({map:texture('concrete-diff.jpg'),color:0x787d81});
  pavement.map.repeat.set(3,39);
  const lane=new T.Mesh(new T.PlaneGeometry(15,244).rotateX(-Math.PI/2),pavement);
  lane.position.copy(at(14,-.055,99));lane.receiveShadow=true;scene.add(lane);
  block(at(26,2.1,96),12,4.6,224,0x3a4146);
  block(at(25,4.68,96),15,.65,226,white);
  block(at(25,8.8,96),17,.36,228,coal);
  block(at(16.5,8.72,96),.15,.25,228,orange);
  const windows=new T.Mesh(new T.BoxGeometry(12.9,3.7,223.9),glass);
  windows.position.copy(at(25,6.82,96));windows.receiveShadow=true;scene.add(windows);
  for(let j=0;j<28;j++){
    const z=-12+8*j;
    block(at(19.92,2.22,z),.22,4.48,7.44,0x59626d);
    for(let k=0;k<18;k++)block(at(19.78,.22+k*.207,z),.068,.043,7.42,steel);
    block(at(19.3,2.3,z+3.91),1.54,4.6,.47,white);
    block(at(18.32,4.19,z),2.7,.17,7.84,coal);
    lamp(at(17.05,4.04,z),.097,.084,6.8,0,1.52,0xffe0b6);
    if(j%5!==3)lamp(at(18.48,7.99,z),.11,.1,7.68,0,.81,0xffcd99);
    for(const h of [5.1,5.43,8.31]){
      block(at(18.4,h,z),.19,.071,8,steel);
    }
    block(at(17.45,4.63,z),.17,.25,7.87,j%4===0?orange:coal);
    for(const dz of [-4,-2,0,2])block(at(18.49,6.86,z+dz),.18,3.72,.099,coal);
    beam(at(17,8.66,z),at(18.48,7.41,z),.107,.16,steel);
    sign(scene,at(19.62,3.19,z-2.46),-Math.PI/2,1.48,.96,String(j+1).padStart(2,'0'),'#17191d','#eef1ef');
    block(at(12,.001,z),.095,.012,6.8,white);
    block(at(15.62,.001,z),2.95,.012,.089,orange);
  }
  // Cantilevered timing suite above the garages.
  for(let j=0;j<4;j++){
    const y=10.55+3.5*j;
    block(at(25,y+1.58,52),18,.38,28,j===3?orange:white);
    const pane=new T.Mesh(new T.BoxGeometry(16,3.24,25.8),glass);
    pane.position.copy(at(25,y,52));scene.add(pane);
    for(let k=-6;k<=6;k++){
      block(at(16.92,y,52+k*2),.19,3.3,.12,steel);
      if((j+k)%4!==0)lamp(at(16.953,y+1.19,52+k*2+.92),.05,.084,1.73,0,.85,0xffdfac);
    }
    lamp(at(25,y+1.26,39.02),15.85,.08,.082,0,1.08,0xffe0bf);
  }
  sign(scene,at(25,14,38.95),Math.PI,14,2.4,'LAKESIDE  /  GP','#161921','#faf8ed',true);
  // Stepped seating, aisle breaks, roof trusses and trackside fascia.
  for(let bay=0;bay<21;bay++){
    const z=-8+bay*10;
    for(let j=0;j<15;j++){
      const x=-13-j*.83,y=1.38+j*.48;
      block(at(x,y*.5,z),.87,y,10,0x75757a);
      for(let seat=-8;seat<=8;seat++){
        const color=(bay+j)%6===0?0xe6d9bd:bay%5<2?0xb43b17:0x28303a;
        block(at(x,y+.28,z+seat*.535),.16,.52,.46,color);
      }
      block(at(x+.24,y+.15,z),.35,.13,9.15,coal);
    }
    for(let x=-24;x< -9;x+=1.6){
      block(at(x,11.51+(x+25)*.119,z),.084,.18,10,steel);
    }
    block(at(-25,6,z),.41,12,.47,steel);
    beam(at(-25,11.52,z),at(-9,13.42,z),.42,.22,white);
    beam(at(-25,9,z),at(-12,13,z),.24,.24,steel);
    beam(at(-25,11.82,z),at(-9,13.72,z),10.03,.19,0xd7d7cf);
    block(at(-9,13.61,z),.17,.51,10,coal);
    for(const u of [-1.56,1.56]){
      block(at(-10.25,12.87,z+u),.49,.31,2.83,coal);
      lamp(at(-10,12.72,z+u),.14,.17,2.44,0,1.96,0xffdfad);
    }
    block(at(-12.1,1.15,z),.55,2.95,10,coal);
    if(bay%2===0)sign(scene,at(-11.8,1.8,z),Math.PI/2,16,1.52,bay%4?'LAKESIDE':'OCTANE   GP','#1e262e','#fcf3d8',true);
  }
  for(const i of [0,14]){
    const p=(x,y)=>point(track,i,x,y);
    for(const s of [-1,1]){
      block(p(9*s,4.1),.57,8.2,1.27,steel,track.yaw[i]);
      beam(p(9*s,5.5),p(6*s,8.2),.25,.37,steel);
    }
    block(p(0,8.15),19.4,2.13,1.35,coal,track.yaw[i]);
    sign(scene,p(0,8.15).addScaledVector(track.tan[i],-.69),track.yaw[i],19.2,2.08,
      i?'LAKESIDE   /   GP':'OCTANE   GP','#151b22','#fff8eb',true);
    if(i){
      block(p(0,6.47),4.66,1.31,.6,coal,track.yaw[i]);
      const lens=new T.SphereGeometry(.19,16,10);
      for(let x=-2;x<=2;x++)for(let row=0;row<2;row++){
        const m=new T.MeshBasicMaterial({color:0x240f0c});
        lights.push(m);
        const bulb=new T.Mesh(lens,m);bulb.position.copy(p(x*.84,6.73-.52*row)).addScaledVector(track.tan[i],-.31);scene.add(bulb);
      }
    }
  }
  for(let col=0;col<32;col++)for(let row=0;row<2;row++){
    const p=point(track,0,(col-15.5)*.39,.004).addScaledVector(track.tan[0],row*.39);
    block(p,.39,.006,.39,(col+row)%2?white:coal,track.yaw[0]);
  }
  for(let i=2;i<=44;i+=2){
    const x=i%4? -2.4:2.4;
    const p=point(track,i,x,.006);
    block(p,2.71,.008,.11,white,track.yaw[i]);
    for(const s of [-1,1])block(point(track,i,x+s*1.3,.006).addScaledVector(track.tan[i],-.69),.1,.008,1.42,white,track.yaw[i]);
  }
}

// Cloth only moves away from its stitched edge. Phase follows world
// position so neighbouring flags see the same gust a moment apart.
function pitFlags(scene,track,{block}){
  const time={value:0};
  const cloth=new T.PlaneGeometry(1,1,12,6).translate(.5,0,0);
  const fabric=paintTexture(256,(g,n)=>{
    g.fillStyle='#ee5414';g.fillRect(0,0,n,n);
    g.fillStyle='#17191e';g.fillRect(0,0,36,n);
    g.fillStyle='#f5eddf';g.font='italic 900 85px Arial';
    g.translate(256,0);g.scale(-1,1);g.fillText('GP',40,159);
  });
  const mat=new T.MeshStandardMaterial({map:fabric,side:T.DoubleSide,roughness:.84});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=time;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wind=clock*4.1+instanceMatrix[3].z*.15-uv.x*6.4+uv.y;
      transformed.z=uv.x*(.23*sin(wind)+.085*sin(2.3*wind));
      transformed.y+=uv.x*(.052*cos(wind)-.094);`);
  };
  const flags=[];
  for(const side of [-1,1])for(let i=63;i<84;i+=3){
    const p=point(track,i,side*10.4);
    block(p.clone().add(new T.Vector3(0,3.92,0)),.083,8.5,.083,steel);
    flags.push([p.x,p.y+7.38,p.z,2.7,1.55,1,-.46,white]);
  }
  scatter(scene,cloth,mat,flags,false);
  return time;
}

export function buildCircuit(scene,track,lights,texture,low,cabins){
  const parts=structures(scene);
  tarmac(scene,track,texture);
  safety(scene,track,parts,texture,low);
  viaduct(track,parts);
  pitLane(scene,track,parts,lights,texture);
  timberCabins(cabins,parts);
  const clock=pitFlags(scene,track,parts);
  parts.flush();
  return clock;
}
