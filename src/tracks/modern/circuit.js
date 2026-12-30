import {groundDetail} from './ground.js';
import * as T from 'three';
import {canvasTexture} from '../../shared/textures.js';
import {texture} from './relief.js';
import {surfaceLight} from './surface-light.js';
import {seeded} from '../../shared/art.js';
import {buildRoadGeometry,ribbon} from '../road-geometry.js';
import {alpineRoadHeight,alpineShoulderProfile} from '../road-profile.mjs';

// Grain, swept rubber paths and paint share one depth-tested road surface.
function pavement({snow,gravel,key,urban,LOWFX}){
  const n=LOWFX?512:1024,r=seeded(812);
  return canvasTexture(n,n,(c,w,h)=>{
    const base=snow?'#bccfee':gravel?key==='mesa'?'#bc7656':key==='forest'?'#b39077':'#cca084':key==='neon'?'#36374f':urban?'#404760':'#394461';
    c.fillStyle=base;c.fillRect(0,0,w,h);
    for(let i=0;i<n*75;i++){
      c.fillStyle=gravel?(i%3?'#110f231e':'#fff8db30'):(i%3?'#0915322d':'#afc9ff24');
      c.fillRect(r()*n,r()*n,.7+r()*(gravel?2:1),1+r()*(snow?19:gravel?2:2.5));
    }
    const g=c.createLinearGradient(0,0,w,0);
    for(const [u,a] of [[0,45],[.045,4],[.17,6],[.20,28],[.24,12],[.31,32],[.40,2],[.51,5],[.66,25],[.71,8],[.8,29],[.88,4],[1,45]]){
      g.addColorStop(u,'rgba(13,18,54,'+a/(gravel?123:192)+')');
    }
    c.fillStyle=g;c.fillRect(0,0,w,h);
    if(gravel){
      // Loose aggregate collects between wheel paths. Snow carries longer
      // parallel streaks of compacted ice in the same grooves.
      for(let i=0;i<n*5;i++){
        const lane=[.2,.31,.66,.8][i%4],x=lane+(r()+r()-1)*.046;
        c.fillStyle=snow?(i%3?'#42598a21':'#fcffff63'):(i%3?'#41273919':'#fff0ba31');
        c.fillRect(x*w,r()*h,.8+r()*2,2+r()*(snow?54:17));
      }
      for(let i=0;i<n*2;i++){
        const x=r(),y=r(),size=.5+r()*(snow?1.4:3.4);
        c.fillStyle=snow?'#738ab455':'#492b2f6e';
        c.fillRect(x*w,y*h,size*1.7,size);
        c.fillStyle=snow?'#ffffffcc':'#f6c48d8a';
        c.fillRect(x*w,y*h-.5*size,size,size*.68);
      }
    }else{
      for(let i=0;i<1200;i++){
        c.fillStyle=i%3?'#09133020':'#c2d4ff16';
        c.fillRect(r()*w,r()*h,.6+r(),12+r()*65);
      }
      c.fillStyle='#f3f5ff';
      for(const x of [.008,.982])c.fillRect(w*x,0,w*.01,h);
      c.fillStyle='#edf4ffba';
      for(const y of [.09,.59])c.fillRect(w*.495,h*y,w*.01,h*.19);
    }
    // Stones gather at the shoulder. Long compressed tracks remain blue in snow.
    if(gravel)for(let j=0;j<2300;j++){
      const t=r()**2*.145,x=(j%2?t:1-t)*w;
      c.fillStyle=snow?'#edf8ff85':j%3?'#39243668':'#ffe1a7a8';
      c.fillRect(x,r()*h,1+r()*4,snow?3+r()*24:1+r()*4);
    }
    // Gravel piles up along both margins, especially outside the swept
    // wheel paths. A shallow shadow and a lit face read at racing speed.
    if(gravel&&!snow)for(let i=0;i<n*2;i++){
      const edge=r()**3*.23;
      const x=(i%2?edge:1-edge)*w,y=r()*h;
      const size=(.9+3.4*r()**3)*(n/1024);
      const a=3.14*r();
      c.fillStyle='#382630a1';
      c.beginPath();c.ellipse(x,y,size*1.3,size*.88,a,0,Math.PI*2);c.fill();
      c.fillStyle=i%4?'#ebc6a3b9':'#fff3cdca';
      c.beginPath();c.ellipse(x+size*.18,y-size*.61,size,size*.57,a,0,Math.PI*2);c.fill();
    }
    if(key==='blossom'){
      for(let i=0;i<370;i++){
        const u=r()**2*.18;
        c.fillStyle=i%4?'#fff0e1bd':'#bf456186';
        c.beginPath();c.ellipse(w*(i%2?u:1-u),r()*h,1.46,3.18,r()*Math.PI,0,Math.PI*2);c.fill();
      }
    }
  },1,1);
}

export function circuit(ctx){
  const {track,scene,hw,theme,snow,gravel,urban,key,batch,place,wet,gridSlot,GRID_SIZE}=ctx;
  const roadMat=new T.MeshStandardMaterial({map:pavement(ctx),roughness:key==='neon'?.64:gravel?.95:.84,envMapIntensity:urban?.29:.2});
  if(!ctx.LOWFX){
    const normal=texture(gravel?'gravel-normal.jpg':'asphalt-nor_gl.jpg',gravel?3:2,snow?1:gravel?3:2);
    normal.colorSpace=T.NoColorSpace;
    roadMat.normalMap=normal;
    roadMat.normalScale.setScalar(snow?.14:gravel?.52:urban?.27:.23);
  }
  const road=snow?ribbon(scene,track,8,(_,u)=>{
    const x=(2*u-1)*hw;
    return [x,alpineRoadHeight(x,hw),u];
  },roadMat):new T.Mesh(buildRoadGeometry(track,hw*2,0,14),roadMat);
  const groundLight=surfaceLight(roadMat,ctx);
  road.name='racing-surface';road.receiveShadow=true;scene.add(road);
  const curb=canvasTexture(128,256,(c,w,h)=>{
    c.fillStyle='#e5e6e9';c.fillRect(0,0,w,h);
    c.fillStyle='#ed1e39';c.fillRect(0,0,w,h/4);
    c.fillStyle=gravel&&!snow||key==='cape'?'#d43342':'#2954bf';c.fillRect(0,h/2,w,h/4);
    const rng=seeded(239);
    for(let k=0;k<3200;k++){
      const x=rng()**2*w*.52;
      c.fillStyle=k%4?'#141d3652':'#ffedce67';
      c.fillRect(k%2?x:w-x,rng()*h,.8+rng()*2,1+rng()*6);
    }
    for(let y=0;y<h;y+=8){c.fillStyle='#14163124';c.fillRect(0,y,w,1);}
  },1,1);
  const wire=canvasTexture(256,128,(c,w,h)=>{
    c.strokeStyle='#394452';c.lineWidth=1.8;c.beginPath();
    for(let i=-h;i<w+h;i+=12){c.moveTo(i,0);c.lineTo(i+h,h);c.moveTo(i,0);c.lineTo(i-h,h);}
    c.stroke();
    c.fillStyle='#233245';c.fillRect(0,0,w,3);c.fillRect(0,h-3,w,3);c.fillRect(0,h*.67,w,1.7);
  },1,1);
  const metal=new T.MeshStandardMaterial({color:0x818da6,metalness:.63,roughness:.32,side:T.DoubleSide,vertexColors:true});
  const net=new T.MeshBasicMaterial({map:wire,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide});
  net.forceSinglePass=true;
  metal.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Folded sheet catches narrow highlights at the shoulders of each
      // flute. The laps on adjacent four metre panels break up long rails.
      float ridge=fract((vRail.x*9.-1.)/3.);
      float lip=smoothstep(.08,.3,ridge)*(1.-smoothstep(.4,.92,ridge));
      float seam=fract(vRail.y*1.25);
      float lap=smoothstep(.0,.021+fwidth(vRail.y),seam);
      float joint=mix(.58+.42*lap,1.,smoothstep(.012,.09,fwidth(vRail.y)));
      diffuseColor.rgb*=mix(vec3(.48,.5,.56),vec3(1.52,1.47,1.39),lip)*joint;
      roughnessFactor+=.14*(1.-lip)+.035*sin(vRail.y*59.);
    `);
    shader.vertexShader='varying vec2 vRail;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvRail=uv;');
    shader.fragmentShader='varying vec2 vRail;\n'+shader.fragmentShader;
  };
  const stripes=new T.MeshLambertMaterial({map:curb,side:T.DoubleSide});
  const edge=new T.MeshLambertMaterial({color:theme.ground,vertexColors:true,side:T.DoubleSide});
  const ground=ctx.LOWFX?null:texture(snow?'alpine/powder.webp':key==='mesa'?'mesa/loose.webp':
    urban||key==='orbit'?'concrete-diff.jpg':'grass-diff.jpg');
  if(ground)groundDetail(scene.getObjectByName('circuit terrain'),ground,ctx);
  const strut=batch('steel uprights',new T.BoxGeometry(),{range:180,shadow:true});
  const paint=batch('starting boxes',new T.BoxGeometry());
  const led=batch('edge lights',new T.BoxGeometry(),{range:210,material:new T.MeshBasicMaterial()});
  const returnPost=batch('angled fence returns',new T.BoxGeometry(.14,1,1).rotateZ(.56),{range:145});
  const rail=[[0,.1,.08],[0,.22,.23],[-.1,.27,2.54],[-.1,.41,.55],[0,.48,.11],[-.1,.53,2.41],[-.1,.67,.65],[0,.75,.09],[-.1,.82,2.16],[.09,.82,.83]];
  const short=key==='blossom'||key==='alpine'||key==='orbit';
  const netHeight=(i,side)=>short&&(side>0||track.cum[i]>185)||key==='cape'&&!wet(i,side)?.18:2.23;
  for(const side of [-1,1]){
    // Keep the ploughed edge samples. Long flat verges need fewer rows.
    const runoff=ribbon(scene,track,snow?12:theme.water?6:4,(i,u)=>{
      if(snow){
        const a=alpineShoulderProfile(i,u,side,hw);
        // Leave a ploughed strip between the painted edge and snowbank.
        const rise=a.height-.045;
        return [a.lateral,.027+Math.min(0,rise)+Math.max(0,rise)*T.MathUtils.smoothstep(a.distance,.87,2.7),u];
      }
      const d=theme.water?18*u:u<=.25?6*u:1.5+(u-.25)*22;
      return [side*(hw+d),wet(i,side)?-.03-T.MathUtils.smoothstep(d,3,16)*(track.pos[i].y+3):-.04-u*u,u,
        .88-.29*Math.exp(-((d-1.55)**2))+.084*Math.cos(i*4+u*8)];
    },edge);
    if(key==='cape'){
      // The grass stops behind the rail. The exposed bank below the
      // palm roots is broken stone with a darker, salt-wet base.
      const {position,color}=runoff.geometry.attributes;
      for(let k=0;k<position.count;k++){
        const row=Math.floor(k/7)%track.N,step=k%7;
        if(step<2||!wet(row,side))continue;
        const shade=.69+.19*Math.sin(row*1.31)+.08*Math.sin(row*7.17);
        const wetStone=step>2;
        position.setY(k,wetStone?-1.18-.54*(step-3):track.pos[row].y-.35);
        color.setXYZ(k,shade*(wetStone?.47:1.62),shade*(wetStone?.63:1.03),shade*(wetStone?4.43:5.62));
      }
      runoff.geometry.computeVertexNormals();
    }
    if(ground)groundDetail(runoff,ground,ctx,!snow);
    if(key!=='forest')ribbon(scene,track,2,(i,u)=>[side*(hw+u*(gravel&&!snow?.48:.76)),
      (snow?.056:.016)+.024*Math.sin(Math.PI*u),u],stripes);
    // Leave the pit apron open in the live setup world.
    const setback=i=>ctx.livePreview&&side>0&&track.cum[i]>77&&track.cum[i]<151?16:0;
    const wall=ribbon(scene,track,rail.length-1,(i,u)=>{
      const [x,y,l]=rail[Math.round(u*(rail.length-1))];
      return [side*(hw+1.62+x+setback(i)),y,u,l];
    },metal);
    wall.name='corrugated steel';
    const mesh=ribbon(scene,track,2,(i,t)=>{
      const u=t===.5?.75:t;
      return [side*(hw+1.7+setback(i)-Math.max(0,u-.75)*netHeight(i,side)*.56),.8+u*netHeight(i,side),u];
    },net);
    mesh.name='catch fence';
    for(let i=0;i<track.N;i++){
      const yaw=track.yaw[i],at=(d,y)=>place(i,(hw+d)*side,y);
      if(setback(i))continue;
      if(netHeight(i,side)<1){
        strut(at(1.71,.4),.16,1.21,.17,yaw,0x414f6a);
        if(key==='blossom'&&i%2===0)led(at(1.6,1.06),.13,.37,.12,yaw,0xffacc5);
      }else{
        strut(at(1.71,1.21),.097,2.59,.12,yaw,0x343f54);
        returnPost(at(1.54,2.75),.69,.69,.11,yaw+(side<0?Math.PI:0),0x343f54);
      }
      if(i%2===0)led(at(1.49,.54),.058,.11,urban?1.66:.58,yaw,key==='neon'?i%6?0x41f7ff:0xff5ea9:key==='city'||key==='orbit'?0xffe0a2:gravel?0xffb63a:0x58e7ff);
      if(key==='mesa'&&i%3===1){
        strut(at(.92,.29),.17,.77,.17,yaw,0xfff0d3);
        strut(at(.92,.69),.18,.18,.18,yaw,0xe33b18);
      }
    }
  }
  // The timing line stays at station zero, independent of grid size.
  if(!gravel){
    const tile=2*hw/36;
    for(let i=0;i<36;i++)for(let row=0;row<2;row++){
      const p=new T.Vector3();
      const {yaw}=track.trackPose((row-.5)*tile,(i-17.5)*tile,p);
      p.y+=.019;
      paint(p,tile,.013,tile,yaw,(i+row)%2?0xf6f7ff:0x181b26);
    }
  }
  if(!gravel)for(let slot=0;slot<GRID_SIZE;slot++){
    const {s,lat}=gridSlot(slot),p=new T.Vector3();
    const {yaw}=track.trackPose(s+2.4,lat,p);
    p.y+=.028;paint(p,2.94,.014,.13,yaw,0xffffff);
    for(const side of [-1,1]){
      track.trackPose(s+1.92,lat+side*1.41,p);p.y+=.028;paint(p,.12,.014,1,yaw,0xffffff);
    }
  }
  // The outside of a left bend is on the driver's right.
  const arrows=[-1,1].map(direction=>{
    const map=canvasTexture(256,112,(c,w,h)=>{
      c.fillStyle=gravel?'#142e4b':urban?'#142044':'#163d80';c.fillRect(0,0,w,h);
      c.fillStyle=urban?'#dff9ff':gravel?'#ffbd36':'#ffce33';c.translate(128,56);c.scale(direction,1);
      for(const x of [-68,17]){
        c.beginPath();c.moveTo(x,-42);c.lineTo(x+39,-42);c.lineTo(x+75,0);
        c.lineTo(x+39,42);c.lineTo(x,42);c.lineTo(x+36,0);c.fill();
      }
    });
    return batch('turn markers',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map}),range:240});
  });
  for(let i=0;i<track.N;i+=gravel?6:4){
    const bend=track.kSmooth[i],side=Math.sign(bend);
    if(Math.abs(bend)<.005)continue;
    arrows[side>0?0:1](place(i,side*(hw+1.43),1.41),gravel?1.84:2.12,gravel?.81:.93,1,track.yaw[i]-side*.29);
  }
  return groundLight;
}
