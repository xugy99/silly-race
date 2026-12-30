import {palms,forestTrees,undergrowth,saguaro} from './groves.js';
import {geology} from './geology.js';
import * as T from 'three';
import {canvasTexture} from '../../shared/textures.js';
import {seeded} from '../../shared/art.js';

import {sky,ridge,headlands,texture} from './relief.js';

const tau=2*Math.PI;
export function landscape(ctx){
  const {scene,key,urban,theme,mid,random}=ctx;
  const dome=sky(ctx);
  let cascades;
  if(!urban){
    const rock=geology(ctx,texture(ctx.snow?'alpine/slate.webp':key==='mesa'?'mesa/cliff.webp':'lakeside/granite.webp'));
    for(let i=0;i<2;i++)ridge(ctx,i,rock);
    if(key!=='orbit')cascades=headlands(ctx,rock,ctx.snow||key==='mesa'?null:ledgeLeaves());
  }
  let ripples;
  if(theme.water){
    ripples=canvasTexture(512,512,(c,w,h)=>{
      c.fillStyle=key==='lake'?'#176dad':'#1287b9';c.fillRect(0,0,w,h);
      for(let i=0;i<4300;i++){
        c.fillStyle=i%11?i%2?'#00558831':'#cffbff47':'#ffffffc4';
        c.fillRect(random()*w,random()*h,1+random()*12,.5+random()*1.4);
      }
    },43,95);
    const water=new T.Mesh(new T.PlaneGeometry(3800,3800),new T.MeshStandardMaterial({
      map:ripples,roughness:.29,metalness:.08,envMapIntensity:.43,emissive:0x03183c}));
    const coast=key==='cape';
    water.material.customProgramCacheKey=()=>coast?'coastal swell':'lake ripples';
    // Break the long sky reflection into wind streaks using world-space waves.
    ctx.field.attach(water.material,shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 q=vMapUv*vec2(51.,63.);
        float wave=sin(q.y+sin(q.x+q.y*.27))*sin(q.y*1.7+q.x*.32);
        wave+=.42*sin(q.x*3.5+q.y*3.7)*sin(q.y*4.6+sin(q.x));
        float shelf=texture2D(footprints,(groundXZ-groundPlacement.xy)*groundPlacement.z).g;
        float foam=smoothstep(.08,.45,shelf+.11*wave);
        float glint=.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 eye=normalize(vViewPosition);
          vec3 sun=directionalLights[0].direction;
          glint=pow(max(0.,dot(normal,normalize(sun+eye))),11.);
        #endif
        float distanceTint=smoothstep(26.,210.,length(vViewPosition));
        ${coast?`
        // Long patches of wind change the colour between the crest
        // and the sheltered side of the breakwater. Specular streaks
        // follow the reflected sun, foam stays anchored to the rocks.
        float gust=.5+.5*sin(q.y*.22+sin(q.x*.11)*2.+.67*wave);
        float comb=smoothstep(.17,.77,abs(wave))*gust;
        float shine=smoothstep(.39,.97,wave+.23*gust)*glint;
        outgoingLight*=vec3(.68,.59,.75)*(.91+.29*wave);
        outgoingLight+=vec3(.0,.123,.094)*gust*(1.-distanceTint);
        outgoingLight+=vec3(.027,.115,.16)*comb+vec3(.87,.92,1.)*(shine*2.9+foam*(.32+.47*comb));
        `:`
        float ripples=smoothstep(.42,.96,wave+.15*sin(q.y*.51+q.x*.06));
        outgoingLight*=vec3(.85,.59,.87)*(.8+.35*wave+.23*glint);
        outgoingLight+=vec3(.0,.093,.169)*(1.-distanceTint)+vec3(.29,.43,.51)*ripples*(.4+glint);
        outgoingLight+=vec3(.13,.26,.38)*distanceTint*glint;
        outgoingLight+=vec3(.68,.91,1.)*(smoothstep(.79,1.24,wave)*(.46+glint)+foam*(.6+wave*.5));
        `}
        #include <opaque_fragment>
      `);
    });
    water.rotation.x=-Math.PI/2;water.position.set(mid.x,coast?-.42:-.83,mid.y);water.name='bay';scene.add(water);
  }
  return (camera,time)=>{
    dome.position.copy(camera.position);
    if(ripples)ripples.offset.x=time*.022;
    if(cascades)cascades.offset.y=time*.71;
  };
}

// Rounded sprays are distributed across the forks, with darker leaf
// groups inside and tiny sun-facing leaves on the outer edges.
function ledgeLeaves(){
  const r=seeded(236);
  const tones=['#143423','#355925','#5e8b29','#99bf38','#d4e36b'];
  return canvasTexture(512,512,(c,w,h)=>{
    for(let j=0;j<47;j++){
      const a=j*2.4,t=.39*Math.sqrt(r()),x=w*(.5+Math.cos(a)*t),y=h*(.52+Math.sin(a)*t*.85);
      for(let k=0;k<154;k++){
        const dx=r()-.5,dy=r()-.5;
        if(dx*dx+dy*dy>.25)continue;
        c.fillStyle=tones[T.MathUtils.clamp(Math.floor(2.4-y/h*1.8-dy*3+r()*2),0,4)];
        c.beginPath();c.ellipse(x+dx*109,y+dy*124,2+r()*6,2+r()*5,r()*3,0,tau);c.fill();
      }
    }
  });
}

// Route sample to height in metres and lean relative to the road.
const capeShore={
  left:{73:[10.2,.81],81:[8.8,-.52],83:[5.8,1.83],318:[10.7,3.67],320:[6.4,2.03]},
  right:{75:[10.25,.48],77:[5.94,1.41],88:[7.3,2.46]}
};

export function trees(ctx){
  const {key,track,batch,hw,place,wet,random,urban,snow,LOWFX}=ctx;
  if(key==='neon')return;
  const palm=key==='cape',fir=snow||key==='forest',mesa=key==='mesa',orbit=key==='orbit';
  const grow=orbit?null:palm?palms(ctx):mesa?saguaro(ctx):forestTrees(ctx);
  function plant(p,h,yaw,i){
    // Trees follow the ground under the roots. Road elevation can be
    // several metres higher than the outer bank of a switchback.
    p.y=Math.min(p.y,ctx.floor(p.x,p.z)-.08);
    grow(p,h,yaw,i);
  }
  const hedge=mesa||snow||urban?null:undergrowth(ctx);
  const cover=seeded(71921);
  function groundCover(i,side,coast){
    if(!hedge||LOWFX&&i%2)return;
    const s=track.cum[i];
    const wave=Math.sin(.087*s+side*3.8)+.61*Math.cos(s*.22);
    if(wave<(orbit?.86:coast?.13:palm?(s<490?-.71:.04):-.35))return;
    for(let n=0;n<(LOWFX?1:palm&&!coast?4:2);n++){
      const h=(coast?1.73:orbit?1.09:palm?1.79:1.58)*(.69+cover()*.64);
      const spread=palm&&!coast?.57+.31*wave:1;
      const p=place(i,side*(hw+3.44+cover()*(coast?1.2:3.8)),coast?-.36:-.21);
      p.addScaledVector(track.tan[i],(.5-cover())*track.ds);
      if(!track.farFromTrack(p.x,p.z,hw+h*1.48+.3))continue;
      const hue=cover()*tau;
      const sunny=cover()<.31+.17*wave;
      hedge(p,h*1.06,h*spread,h,hue,key==='blossom'&&sunny?0xadc29a:sunny?0xc1ca94:0x709179);
    }
  }
  // A near crown frames the opening without hiding the signal. The
  // first grandstand starts farther down the straight.
  if(!ctx.livePreview&&(key==='lake'||key==='blossom'||key==='forest'||snow)){
    const i=track.sToIdx(fir?48:56);
    plant(place(i,-hw-(fir?9.75:key==='blossom'?12:8.7),-.41),fir?19:11.4,track.yaw[i]+1.95,1);
  }
  if(key==='blossom'||key==='lake'){
    const groups=key==='blossom'?
      [[67,-1],[302,-1],[333,-1],[349,1],[621,-1],[1013,1],[1541,1],[1578,1],[1648,-1],[2164,-1]]:
      [[64,-1],[402,-1],[433,-1],[506,-1],[1239,1],[1269,1],[1471,1]];
    for(const [s,side] of groups){
      if(ctx.livePreview&&s<180)continue;
      const i=track.sToIdx(s);
      if(wet(i,side))continue;
      const root=place(i,side*(hw+4.68));
      if(!track.farFromTrack(root.x,root.z,hw+3))continue;
      const y=ctx.floor(root.x,root.z);
      if(!Number.isFinite(y)||y<root.y-1.68)continue;
      root.y=y-.12;
      grow(root,(s===333?8.45:10.35)+Math.cos(s)*.89,track.yaw[i]+(side>0?Math.PI:0)+.31*Math.cos(i),i,true);
    }
  }
  const stones=batch('rock cut',new T.IcosahedronGeometry(1,1),{range:203,shadow:true,
    material:new T.MeshLambertMaterial({map:texture(snow?'alpine/slate.webp':mesa?'mesa/stone.webp':'lakeside/granite.webp')})});
  if(palm){
    // Low wave-cut rocks, partly submerged. Follow the edge of the
    // causeway so the exposed bank is broken at both water crossings.
    for(const [start,side] of [[76,1],[319,-1]]){
      for(let j=0;j<27;j++){
        const i=start+j,p=place(i,side*(hw+8.75+1.1*Math.sin(j*.86)));
        // Leave gaps in the breakwater so the sea runs up to the
        // shore below the barrier instead of forming a second wall.
        if(Math.cos(j*.76+start)<-.41)continue;
        p.y=-1.94+.28*Math.sin(j*1.22);
        const size=1+.29*Math.sin(j*5.74)+.17*Math.cos(j*4.31);
        stones(p,2.84*size,2.23*size,3.86,track.yaw[i]+Math.sin(i)*.48,0xd7cbbd);
      }
    }
  }
  for(const side of [-1,1])for(let i=0;i<track.N;i++){
    const s=track.cum[i];
    if(side<0&&s<178&&(!palm||ctx.livePreview||s>84)||ctx.livePreview&&side>0&&s>70&&s<157)continue;
    const coast=wet(i,side);
    groundCover(i,side,coast);
    if(orbit)continue;
    if(key==='city'&&side>0&&s>52&&s<179&&[13,15,22,29,31].includes(i)){
      const root=place(i,hw+9.8,-.43);
      if(track.farFromTrack(root.x,root.z,hw+8))plant(root,7.8+.88*Math.sin(i),i*2.4,i);
    }
    // Leave two clear sightlines, to the gallery above the first
    // turn and out to sea before the waterfall on the return leg.
    if(palm&&((i>=66&&i<=91)||(side<0&&i>=310&&i<=331))){
      const group=side<0?capeShore.left:capeShore.right;
      const tree=group[i];
      if(tree){
        const [height,lean]=tree;
        grow(place(i,side*(hw+4.8+.81*Math.cos(i*2)),-.5),height,track.yaw[i]+lean,i);
      }
      continue;
    }
    if(coast){
      // Palms on the narrow verge, with the bay still visible below.
      if(palm&&!(ctx.livePreview&&s<160)){
        const exposed=s<630;
        const group=exposed?[14,17,25,36,38,55,92,105].includes(i):Math.sin(i*.79+side*1.25)+Math.cos(i*.22)>1.48;
        if(group){
          const p=place(i,side*(hw+4.65),-.52);
          const h=exposed&&i===14?9.8:6.1+1.7*(1+Math.sin(i*28.13));
          if(track.farFromTrack(p.x,p.z,hw+3.6))grow(p,h,track.yaw[i]+(h<8?(side>0?1.06:2.2):(side>0?3.4:.28)+Math.sin(i)*.68),i);
        }
      }
      if(palm&&random()<.25){
        const p=place(i,side*(hw+19+random()*24),0);
        p.y=-1.3;
        if(track.farFromTrack(p.x,p.z,hw+9))stones(p,3+5*random(),1.8+2.7*random(),4,random()*tau,0xffead3);
      }
      continue;
    }
    // Break up the planting into copses, leaving the outer edge of
    // selected turns open for a long view across the valley.
    const grove=Math.sin(s*.039+side*2.6)+.65*Math.sin(s*.087);
    const density=urban?.13:mesa?.21:snow?.48:fir?.49:palm?.21:key==='blossom'?.37:key==='lake'?.33:.45;
    if(mesa&&ctx.boards.some(b=>b.side===side&&s>b.s-47&&s<b.s+9))continue;
    if(palm&&grove<-.08)continue;
    if(key==='lake'&&(grove<-.58||ctx.livePreview&&s>track.length-136))continue;
    if(random()>density*(grove<-.34?.23:1.24))continue;
    for(let row=0;row<(LOWFX||urban||mesa||palm?1:2);row++){
      const d=hw+(fir||mesa||palm?4:5)+row*(9+random()*8)+random()*8,p=place(i,side*d,-.9);
      p.addScaledVector(track.tan[i],(random()-.5)*track.ds*1.8);

      const yaw=random()*tau,h=(mesa?6:palm?12:snow?10:fir?16:10)*(.58+random()*.81+row*.21);
      // Include the horizontal reach of low limbs and the gap between
      // samples on the inside of the corner. Keep tall trees in the grove.
      const reach=(fir?.47:palm?.65:mesa?.21:key==='blossom'?1.12:.92)*h+.46;
      if(!fir&&!palm&&!mesa&&d<hw+reach)p.addScaledVector(track.right[i],side*(hw+reach-d+.15));
      if(!track.farFromTrack(p.x,p.z,hw+Math.max(3,reach)))continue;
      if(fir&&ctx.lodges.some(o=>(o.x-p.x)**2+(o.z-p.z)**2<(9.7+h*.19)**2))continue;
      // Leave long views across the orchard at the low points
      // between groups. Keep the bank clear below the high branches.
      if(key==='blossom'&&grove<-.39)continue;
      plant(p,palm?h*.78:key==='blossom'?h*(.84+.15*grove):h,yaw,i+row);
      if(!urban&&row===0&&random()<(palm?.25:.6)){
        const q=p.clone();q.y+=.55;
        stones(q,1+random()*2.1,.5+random()*2.5,1.7,yaw,
          snow?0xe5f3ff:mesa?0xf19268:0xffeede);
      }
    }
  }
}
