import * as T from 'three';
import {seeded} from '../../shared/art.js';
import {canvasTexture} from '../../shared/textures.js';

const V=T.Vector3,tau=Math.PI*2;
const radial=(a,r,h)=>new V(Math.cos(a)*r,h,Math.sin(a)*r);

// Join the branches of a tree into a single indexed shape before instancing.
// Trunk and leaf meshes use the same local origin, orientation and scale.
class Plant {
  positions=[];tints=[];uv=[];indices=[];normals=[];
  point(p,col,u,v){
    this.positions.push(p.x,p.y,p.z);
    this.tints.push(col.r,col.g,col.b);
    this.uv.push(u,v);
  }
  join(stride){
    const i=this.positions.length/3-1;
    this.indices.push(i-stride-1,i-stride,i,i-stride-1,i,i-1);
  }
  limb(points,radii,sides,base){
    let along=0;
    const tint=new T.Color(base);
    const axis=new V(1,0,0);
    for(const [j,p] of points.entries()){
      const dir=points[Math.min(points.length-1,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      if(Math.abs(dir.dot(axis))>.96)axis.set(0,0,1);
      const cross=new V().crossVectors(dir,axis).normalize();
      axis.crossVectors(cross,dir).normalize();
      if(j)along+=points[j-1].distanceTo(p);
      for(let i=0;i<=sides;i++){
        const a=tau*i/sides,r=radii[j]*(1+.046*Math.sin(a*3+along*4));
        const q=p.clone().addScaledVector(axis,r*Math.cos(a)).addScaledVector(cross,r*Math.sin(a));
        const shade=.74+.22*Math.cos(a*3+.2)+.18*Math.sin(along*115)+.24*p.y;
        this.point(q,tint.clone().multiplyScalar(shade),i/sides,along*4);
        if(i&&j)this.join(sides+1);
      }
    }
  }
  finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.tints,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geo.setIndex(this.indices);
    if(this.normals.length)geo.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    else geo.computeVertexNormals();
    return geo;
  }
}

function bark(palm){
  const r=seeded(721);
  const map=canvasTexture(128,256,(c,w,h)=>{
    c.fillStyle='#e7d8c7';c.fillRect(0,0,w,h);
    for(let j=0;j<250;j++){
      c.fillStyle=r()<.54?'#3c281c56':'#fff1cd88';
      c.fillRect(r()*w,r()*h,1+r()*6,3+r()*(palm?14:80));
    }
    if(palm)for(let j=0;j<h;j+=8+r()*11){
      c.fillStyle='#3b282293';c.fillRect(0,j,w,2+r()*4);
      c.fillStyle='#fff9eb';c.fillRect(0,j-1.7,w,1.7);
    }
  },1,1);
  return new T.MeshLambertMaterial({map,side:T.DoubleSide});
}

// Leave sky between groups of leaflets. Individual blades curve away
// from a continuous rib, with longer tips on the hanging side.
function feather(){
  const r=seeded(117);
  return canvasTexture(256,512,(c,w,h)=>{
    c.fillStyle='#edd383';c.fillRect(125,0,6,h);
    for(const side of [-1,1])for(let y=-34;y<h;y+=7+r()*6){
      const length=side*(94+30*r()),tip=y+19+r()*28,width=6+4*r();
      c.fillStyle=r()<.55?'#ecf8bd':'#acbd72';
      c.beginPath();c.moveTo(128,y);
      c.quadraticCurveTo(128+length*.68,y+9,128+length,tip);
      c.quadraticCurveTo(128+length*.47,y+width+13,128,y+width);
      c.fill();
      c.fillStyle='#fff9c8aa';c.beginPath();c.moveTo(128,y);
      c.quadraticCurveTo(128+length*.6,y+6,128+length*.91,tip-8);
      c.quadraticCurveTo(128+length*.5,y+8,128,y+3);c.fill();
    }
  });
}

function foliage(map,palm=false,cluster=false){
  const m=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:palm?.38:.41});
  m.customProgramCacheKey=()=>palm?'palm leaf':cluster?'flower cluster':'leaf spray';
  // Only a thin leaf transmits the key light. Keep the centre of the
  // crown in shade. This is a diffuse response with no specular lobe.
  m.onBeforeCompile=shader=>{
    // A spray represents leaves facing many directions. Use the bent
    // cluster normal from either side, keeping the actual fronds two-sided.
    // A near edge-on flower spray can look like a solid spike. Fade
    // only its coverage as it turns away. The other branches stay lit.
    if(cluster)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      vec3 geometric=cross(dFdx(vViewPosition),dFdy(vViewPosition));
      float facing=abs(dot(normalize(geometric),normalize(vViewPosition)));
      diffuseColor.a*=smoothstep(.06,.39,facing);
      #include <alphatest_fragment>
    `);
    if(!palm)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 sun=directionalLights[0].direction;
        float back=max(0.,-dot(normal,sun));
        float rim=max(0.,dot(sun,-normalize(vViewPosition)));
        outgoingLight+=diffuseColor.rgb*vec3(1.14,1.,.62)*back*(.16+.55*rim*rim);
      #endif
      #include <opaque_fragment>
    `);
  };
  return m;
}

function palmTree(seed){
  const r=seeded(seed),wood=new Plant(),leaves=new Plant();
  const lean=.12+r()*.24;
  const spread=.97+.17*Math.cos(seed);
  const lift=.065*Math.sin(seed*.7);
  const stem=[],radii=[];
  for(let j=0;j<=10;j++){
    const t=j/10;
    stem.push(new V(lean*t*(1.45-.45*t),t,.048*t*t));
    radii.push((1-t)**6*.019+.017+.011*(1-t)+.01*t**14);
  }
  wood.limb(stem,radii,9,0x966945);
  const top=stem.at(-1);
  for(let j=0;j<19;j++){
    // New, upright spear leaves emerge above progressively older,
    // lower and more drooping fronds. Each half curls about the rib.
    const age=j/18,a=j*2.4+r()*.49;
    const reach=(.19+.39*Math.sin(.14+age*2.49))*spread*(.76+r()*.32);
    const tip=.31+lift-.63*age+.19*(r()-.5),arch=.47+.34*r();
    const tint=new T.Color().lerpColors(new T.Color(0x9dab5c),new T.Color(0x314934),age);
    const twist=r()-.5;
    for(let i=0;i<=9;i++){
      const t=i/9,angle=a+twist*t*.54;
      const base=top.clone().add(radial(angle,reach*t,t*(tip+arch*(1-t))));
      const span=.003+(.056+age*.024)*Math.sin(t*Math.PI)**.66;
      for(let side=-1;side<=1;side++){
        const p=base.clone().add(radial(angle+Math.PI/2,side*span,
          (twist*t*side-.63*Math.abs(side))*span));
        p.x+=.064*t*t;
        const c=tint.clone().multiplyScalar((side?.78:1.2)*(.37+1.06*Math.sqrt(t))*(.82+r()*.36));
        leaves.point(p,c,.5+.5*side,t);
        if(i&&side>-1)leaves.join(3);
      }
    }
  }
  return [wood.finish(),leaves.finish()];
}

export function palms({batch,LOWFX}){
  const stem=bark(true),fronds=foliage(feather(),true);
  const shapes=Array.from({length:LOWFX?1:3},(_,j)=>{
    const [wood,crown]=palmTree(515+j*91);
    return [
      batch('trunks',wood,{range:275,shadow:true,material:stem}),
      batch('palm fronds',crown,{range:275,shadow:true,material:fronds})
    ];
  });
  return (p,h,yaw,index)=>{
    const [trunk,crown]=shapes[index%shapes.length];
    const width=h*(.88+.22*Math.sin(index*71));
    trunk(p,width,h,width,yaw);
    crown(p,width,h,width,yaw,new T.Color(0xffffff).multiplyScalar(.9+.16*Math.cos(index*34)));
  };
}

// Paint one small branch, not a whole tree. The stem grows in the same
// direction as the UVs of every twig in the mesh, from bottom to top.
function twigMap({pink=false,needle=false,snow=false}={}){
  const r=seeded(8271);
  const palette=snow?['#1a3347','#465e74','#c7dcf6','#ffffff']:
    pink?['#bc547f','#f389af','#ffc2da','#fff8f8']:
    needle?['#0c332c','#1d4337','#435f3d','#809450']:
    ['#204027','#415c24','#819638','#bad15c'];
  return canvasTexture(384,384,(c,w,h)=>{
    const stem=(x,y,tx,ty,size)=>{
      c.lineWidth=size;c.strokeStyle=snow?'#8e9eb3':'#533428';
      c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty);c.stroke();
    };
    // A clear margin around the tips keeps the texture boundary out of
    // the outline, even in the small mip levels seen over the guardrail.
    if(!needle){
      // Three uneven forks. Leave holes at the joint and between the
      // outer groups so the crown reads as clusters against the sky.
      for(const [x,y] of [[77,167],[199,74],[303,209],[134,272]]){
        const bx=w*.5+(x-w*.5)*.32,by=h-(h-y)*.41;
        stem(w*.5,h,bx,by,5);
        stem(bx,by,x,y,3);
        for(let j=0;j<14;j++){
          const f=.15+r()*.85,px=x*f+bx*(1-f),py=y*f+by*(1-f);
          const side=j%2?1:-1,tx=px+side*(16+r()*27),ty=py-r()*35;
          stem(px,py,tx,ty,2);
          const shadow=r()*.85+f*.62;
          for(let k=0;k<35;k++){
            const a=r()*tau,d=Math.sqrt(r())*31;
            const dx=d*Math.sin(a),dy=d*Math.cos(a);
            const light=(.85-ty/h)*1.9+shadow-dy*.033+r()*1.25;
            c.fillStyle=palette[T.MathUtils.clamp(Math.floor(light),0,3)];
            c.beginPath();
            c.ellipse(tx+dx,ty+dy,pink?4+r()*4:3+r()*4,5+r()*5,a,0,tau);c.fill();
          }
        }
      }
      return;
    }
    stem(w*.5,h,w*.5,53,6);
    for(let i=0;i<24;i++){
      const t=i/23,side=i%2?-1:1,x=w*.5,y=h-31-t*250;
      const span=(1-t*.86)*(94+r()*40);
      const climb=32+r()*19-31*t*t;
      stem(x,y,x+side*span,y-climb,3.5*(1-t*.6));
      for(let j=0;j<6;j++){
        const d=(j+.5)/6,px=x+side*d*span,py=y-d*climb;
        const dx=side*(4+r()*17),dy=5+r()*15;
        stem(px,py,px+dx,py-dy,2);
        const shade=.29*t+.29*d+r()*.41;
        const count=19;
        for(let k=0;k<count;k++){
          const ox=(r()-.5)*38,oy=(r()-.5)*35;
          c.fillStyle=palette[T.MathUtils.clamp(Math.floor(shade*3.3-oy*.05+r()*.83),0,3)];
          c.beginPath();
          c.ellipse(px+dx+ox,py-dy+oy,snow?5+r()*6:2.8,7+r()*7,side*.8,0,tau);
          c.fill();
        }
      }
    }
  });
}

// A bowed spray has a lifted central vein and lower edges. Rotate sprays
// around each fork so the gaps and the shadow move with the viewpoint.
function spray(plant,origin,a,length,width,rise,bow,base,segments=2,spreading=false){
  for(let n=0;n<=segments;n++){
    const t=n/segments;
    const center=origin.clone().add(radial(a,t*length,t*(rise+bow*(1-t))));
    const tilt=Math.sin(a*4.81)*(spreading?.26:.58);
    for(let side=-1;side<=1;side++){
      const drop=spreading?.47:.25;
      const p=center.clone().add(radial(a+Math.PI/2,side*width*(.73+.27*t),width*(side*tilt-drop*Math.abs(side))));
      // On spreading trees the outside twig folds back towards the
      // limb. A high, straight corner used to cut a point into the sky.
      if(spreading&&side)p.add(radial(a,-t*t*width*.31,0));
      const normal=radial(a,t*.87-.31,.65+.47*t);
      normal.add(radial(a+Math.PI/2,side*.73,-side*tilt*.38)).normalize();
      plant.normals.push(normal.x,normal.y,normal.z);
      const light=(side?.91:1.09)*(.54+.88*t);
      plant.point(p,base.clone().multiplyScalar(light),.5+.5*side,t);
      if(n&&side>-1)plant.join(3);
    }
  }
}

function spreadingTree(seed,pink,spreading){
  const r=seeded(seed),wood=new Plant(),leaves=new Plant();
  const trunk=[new V(0,-.09,0),new V(),new V(.038,.19,.017),new V(.013,.36,-.021),new V(.084,.61,.01)];
  wood.limb(trunk,[.072,.051,.032,.027,.014],8,pink?0x624242:0x785335);
  for(let i=0;i<8;i++){
    const a=i*2.4+r()*.54,top=i/7;
    const root=trunk[i<2?2:i<6?3:4];
    const reach=(.4-.28*top)*(.87+r()*.37)*(pink?1.14+.26*Math.cos(a):1);
    const y=.39+top*(pink?.29:.31)+r()*.112+(pink?.06*Math.sin(a):0);
    const elbow=radial(a-.25,reach*.54,root.y+(y-root.y)*.4);
    const fork=radial(a,reach,y);
    wood.limb([root,elbow,fork],[.024-top*.011,.014,.005],5,0x644333);
    for(const d of [-1,0,1]){
      const heading=a+d*(.78+r()*.43);
      const base=fork.clone().lerp(elbow,Math.abs(d)*.54);
      const light=.49+.59*top+r()*.36;
      const length=.22+r()*.163,width=.215+r()*.078;
      const rise=pink?.052+r()*.23-.138*Math.abs(d):.21+r()*.26-.067*Math.abs(d);
      const bow=.14+r()*.25;
      spray(leaves,base,heading,length,width,spreading?rise*.65:rise,
        spreading?bow+.19:bow,new T.Color().setScalar(light),2,spreading);
      if(!d)spray(leaves,fork,a+.51,.3,.21,.06,.19,new T.Color().setScalar(light*.83),2,spreading);
    }
  }
  return [wood.finish(),leaves.finish()];
}

// Old trees at the outside of a turn grow towards the open sky. Keep
// the first fork above the catch fence, with a bare trunk on the bank.
// Coordinates run from the root towards the road along local +X.
function openCrown(pink){
  const wood=new Plant(),leaves=new Plant(),r=seeded(981);
  const fork=new V(.14,.52,.04);
  wood.limb([new V(0,-.18,0),new V(-.03,.14,0),new V(.018,.38,.05),fork],
    [.072,.047,.038,.036],8,0x584033);
  for(const [x,y,z] of [[.91,.73,.14],[.52,.84,-.35],[.36,.95,.32],[-.34,.78,-.21]]){
    const end=new V(x,y,z),crook=end.clone().lerp(fork,.55);
    crook.y+=.058;
    wood.limb([fork,crook,end],[.031,.022,.009],6,0x5a413c);
    for(let i=0;i<6;i++){
      const base=crook.clone().lerp(end,i/5),a=i*2.4+r()*.31;
      const tip=base.clone().add(radial(a,.19+r()*.15,.05+r()*.15));
      const elbow=base.clone().lerp(tip,.61);
      elbow.y-=.033;
      wood.limb([base,elbow,tip],[.012,.007,.003],4,0x5c4542);
      for(const angle of [a-1,a+.57,a+2.3]){
        spray(leaves,tip,angle,.18+r()*.12,.14+r()*.064,.13-.17*r(),.31,
          new T.Color().setScalar((.51+r()*.59)*(pink?1:.9)),2,true);
      }
    }
  }
  return [wood.finish(),leaves.finish()];
}

function firTree(seed,snow){
  const wood=new Plant(),leaves=new Plant(),r=seeded(seed);
  wood.limb([new V(0,-.05,0),new V(.004,.15,0),new V(-.008,.57,0),new V(0,1,0)],
    [.026,.014,.009,.001],6,snow?0x596075:0x514333);
  // Stagger branch whorls up the trunk. Snow loads the tips, leaving
  // a cool open space under each layer and a short leader at the top.
  const tiers=snow?10:11+seed%2;
  for(let row=0;row<tiers;row++)for(let i=0;i<5;i++){
    const t=row/(tiers-1),a=i*tau/5+row*2.41+r()*.34;
    // Attach each whorl to the tapered stem. Jitter only within its
    // section so the last needles stay below the tip of the leader.
    const y=.21+t*.752+r()*(.094-.068*t);
    const x=y<.57?.004-.012*(y-.15)/.42:-.008*(1-y)/.43;
    const base=new V(x,y,0);
    const size=(.264-.235*t)*(.65+r()*.6)*(snow?1:.91+.12*Math.sin(row*2+seed));
    const tint=new T.Color().setScalar((.68+t*.64)*(.72+r()*.54)*(snow?1:1.4));
    const droop=-(.19+r()*(snow?.61:.49))*size+.064*t;
    // Small upturned leaders and uneven, pendulous limbs below.
    // Lower tips fold up again beyond the weight of the needles.
    spray(leaves,base,a,size,size*(.56+r()*.34),droop,-.15*(1-t),tint,t>.56?1:2);
  }
  return [wood.finish(),leaves.finish()];
}

export function forestTrees({batch,key,snow,LOWFX}){
  const needle=snow||key==='forest',pink=key==='blossom';
  const stem=bark(false),leaf=foliage(twigMap({needle,pink,snow}),false,pink||key==='lake');
  const overhang=pink||key==='lake';
  const count=LOWFX?1:2;
  const shapes=Array.from({length:count+Number(overhang)},(_,j)=>{
    const [wood,crown]=j===count?openCrown(pink):
      needle?firTree(28+j,snow):spreadingTree(37+j,pink,overhang);
    const range=needle?140:178;
    return [
      batch('trunks',wood,{range,shadow:true,material:stem}),
      batch('branches',crown,{range,shadow:true,material:leaf})
    ];
  });
  return (p,h,yaw,index,arching=false)=>{
    const [trunk,crown]=shapes[arching?count:index%count];
    const w=arching?h*(1.05+.14*Math.sin(index*2.8)):h*(.87+.14*Math.cos(index*32))*(pink?.83+.2*Math.cos(index*1.32):1);
    const shade=key==='lake'?(index%3===0?0x8aacaa:0xbad1bf):0xffffff;
    const tint=new T.Color(key==='city'?0x749791:pink?[0xffe6da,0xfffaf3,0xe3bbcf,0xfbd1d6][index%4]:shade);
    tint.multiplyScalar((pink?1.09:1.13)+.21*Math.sin(index*3.71));
    trunk(p,w,h,w,yaw);
    crown(p,w,h,w,yaw,tint);
  };
}

export function undergrowth({batch,key}){
  const leaves=new Plant(),r=seeded(192);
  for(let i=0;i<9;i++){
    const base=radial(i*2.4,r()*.37,.03);
    spray(leaves,base,i*2.4,.3+r()*.52,.36+r()*.24,.59+r()*.59,.49,new T.Color().setScalar(.62+r()*.86));
  }
  return batch('ground cover',leaves.finish(),{range:119,material:foliage(twigMap({needle:key==='forest'}))});
}

export function saguaro({batch}){
  const stem=new Plant(),tone=0xa4af4f;
  const ribs=canvasTexture(256,128,(c,w,h)=>{
    c.fillStyle='#8e9765';c.fillRect(0,0,w,h);
    for(let j=0;j<w;j+=16){
      c.fillStyle='#d8dcac';c.fillRect(j+3,0,10,h);
      c.fillStyle='#fff5c5';c.fillRect(j+8,0,4,h);
      c.fillStyle='#ffecb4';
      for(let i=0;i<h;i+=8)c.fillRect(j+7,i+j%32/4,6,3);
    }
  },1,1);
  stem.limb([-.14,.05,.88,.95,.983,1].map(y=>new V(.016*y,y,0)),[.032,.04,.041,.038,.029,.001],12,tone);
  for(const [a,y,l] of [[.26,.31,.51],[3.04,.48,.17],[4.7,.19,.35]]){
    const p=(d,dy)=>radial(a,d,y+dy);
    stem.limb([p(0,0),p(.092,.012),p(.129,.052),p(.143,.113),p(.15,l),p(.15,l+.028)],
      [.029,.032,.031,.029,.026,.001],7,tone);
  }
  const skin=new T.MeshLambertMaterial({map:ribs});
  const trunks=batch('trunks',stem.finish(),{range:220,shadow:true,material:skin});
  return (p,h,yaw,i)=>trunks(p,h,h,h*(.82+.18*Math.sin(i)),yaw);
}
