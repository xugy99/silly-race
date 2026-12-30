import * as T from 'three';
import {seeded} from '../../shared/art.js';
import {canvasTexture} from '../../shared/textures.js';
import {texture} from './relief.js';

// The distant belt uses eight triangles per tree. Fold two sets of
// branches around the same root so neither disappears at grazing angles.
// Bake a cool lower half and a brighter tip into the shared vertices.
function woodland(pine){
  const positions=[],uv=[],indices=[],colors=[];
  for(let k=0;k<2;k++){
    const angle=k*1.51,base=positions.length/3;
    for(let j=0;j<2;j++)for(let i=0;i<3;i++){
      const x=i*.5-.5,z=Math.abs(x)*.41;
      positions.push(x*Math.cos(angle)-z*Math.sin(angle),j*(1-k*.04)-.5,z*Math.cos(angle)+x*Math.sin(angle));
      uv.push(pine?(k+i*.5)*.5:i*.5,j);
      const tint=j?1.57-.14*k:.32;
      colors.push(tint,tint+.01,tint*.83+.23);
      if(j&&i){
        const a=base+i;
        indices.push(a-1,a,a+3,a-1,a+3,a+2);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  for(const [name,data,n] of [['position',positions,3],['uv',uv,2],['color',colors,3]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,n));
  return geometry;
}

// Keep the same taper and bare stems as the close firs. This mask
// is used on the two folded sides of a tree in the next valley.
function pineMask(){
  const r=seeded(3344);
  // Two different profiles on the folded sides. Leave daylight between
  // whorls, with a long bare leader and heavy lower boughs.
  return canvasTexture(512,512,(c,w,h)=>{
    for(let k=0;k<2;k++){
      const x=128+k*256;
      c.fillStyle='#4b4032';c.fillRect(x-2,6,5,h);
      for(let tier=0;tier<17;tier++){
        const t=tier/17,reach=9+105*(1-t)**.86;
        for(const side of [-1,1]){
          if(tier<12&&r()<.13)continue;
          const y=409-406*t+r()*14,span=reach*(.52+.5*r());
          const drop=span*(.17+.37*r())-17*t;
          const warm=r()>.43;
          c.strokeStyle='#27372b';c.lineWidth=3;
          c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+side*span*.6,y+drop+11,x+side*span,y+drop);c.stroke();
          for(let j=0;j<25;j++){
            const u=j/25,px=x+side*span*u,py=y+drop*u*(1.2-.2*u)+24*u*(1-u);
            const v=Math.floor(30+u*23+19*t+r()*20+(warm?21:0));
            const length=(4+r()*12)*(1-.54*t);
            c.fillStyle='rgb('+Math.floor(v*(warm?.79:.58))+','+v+','+Math.floor(v*(warm?.47:.77))+')';
            c.beginPath();c.ellipse(px,py+length*.27,3.7,length,-side*(.32+u*.74),0,2*Math.PI);c.fill();
          }
        }
      }
    }
  });
}

export function terrainHeight({positions,columns,spacing,minX,minZ}){
  return (x,z)=>{
    const u=(x-minX)/spacing,v=(z-minZ)/spacing;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const k=(j*columns+i)*3+1,m=k+3*columns;
    return a+b<=1?positions[k]*(1-a-b)+positions[k+3]*a+positions[m]*b:
      positions[m+3]*(a+b-1)+positions[k+3]*(1-b)+positions[m]*(1-a);
  };
}

// A planted belt beyond the close, shadow-casting trees. Sample the actual
// terrain grid so crowns follow gullies and shoulders even on high passes.
export function habitat({key,track,scene,hw,batch,wet,place,snow,LOWFX,livePreview,lodges,floor},grid){
  const desert=key==='mesa',pine=key==='forest',rose=key==='blossom',cape=key==='cape';
  const rng=seeded(9713);
  const {positions,columns}=grid;
  const stone=texture(desert?'mesa/stone.webp':snow?'alpine/slate.webp':'lakeside/granite.webp');
  const g=new T.IcosahedronGeometry(1,0),pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i);
    pos.setXYZ(i,pos.getX(i)+.26*y,Math.min(.63,y),pos.getZ(i)-.18*y);
  }
  g.computeVertexNormals();
  const rubble=batch('talus',g,{range:235,material:new T.MeshLambertMaterial({map:stone})});
  const fir=desert?null:pine?pineMask():texture(snow?'alpine/fir.webp':'lakeside/fir0.webp');
  if(snow){fir.repeat.x=.33;fir.offset.x=.33;}
  const woods=desert?null:batch('valley forest',woodland(pine),{
    material:new T.MeshBasicMaterial({map:fir,side:T.DoubleSide,alphaTest:.39}),range:505
  });
  // Dark interiors with sunlit tops. This band hides the roots of the
  // individual foreground trees. Vary its height in groups along the road.
  const verge=texture(desert?'mesa/brush.webp':'lakeside/verge.webp');
  if(desert){verge.repeat.set(.48,.48);verge.offset.set(.5,.51);}
  const fern=snow?null:batch('verge plants',new T.PlaneGeometry(),{range:116,
    material:new T.MeshLambertMaterial({side:T.DoubleSide,alphaTest:.38,map:verge})});
  for(const side of [-1,1])for(let i=0;i<track.N;i++){
    const s=track.cum[i],yaw=track.yaw[i];
    if(wet(i,side))continue;
    const deep=side<0&&s>24&&s<180||livePreview&&side>0&&s>60&&s<162;
    const wave=Math.sin(s*.033+side*3.8)+.73*Math.sin(s*.092)+.46*Math.sin(s*.27);
    const count=LOWFX?1:pine?4:snow||cape?2:3;
    if(woods&&wave> (pine?-.52:cape?.14:-.75))for(let j=0;j<count;j++){
      const d=hw+22+rng()*(cape?45:90),p=place(i,side*d);
      p.addScaledVector(track.tan[i],(rng()-.5)*track.ds*2);
      const h=(pine?16+3.8*Math.sin(s*.074+side*2.5):snow?12:cape?7:11)*(.47+rng()*.81+wave*.13);
      p.y=floor(p.x,p.z)+h*(pine?.46:.36);
      if(!Number.isFinite(p.y)||p.y-h*.36< -1.8||!track.farFromTrack(p.x,p.z,hw+13))continue;
      if(lodges.some(o=>(o.x-p.x)**2+(o.z-p.z)**2<13**2))continue;
      const tint=new T.Color(snow?0xd9e6ff:pine?0xd3edff:0xb8c2a2).multiplyScalar((snow?.85:1.13)*(1+rng()));
      const w=h*(pine?.36+.18*Math.cos(i*7.2+j*.8)**2:snow?.62:1.16);
      woods(p,w,h,w,yaw+side*(.44+rng()*1.34),tint);
    }
    if(deep)continue;
    if(desert&&wave>-.21){
      for(let k=0;k<(LOWFX?2:6);k++){
        const offset=hw+4.3+rng()**2*37;
        const root=place(i,side*offset);
        root.addScaledVector(track.tan[i],rng()*8);
        const y=floor(root.x,root.z),size=.78+rng()*1.84;
        if(!Number.isFinite(y)||!track.farFromTrack(root.x,root.z,hw+3.7))continue;
        root.y=(offset<hw+8?track.pos[i].y-.29:y)+size*.37;
        fern(root,size*1.7,size,1,yaw+rng()-.5,rng()<.5?0xf4bf5a:0xbda650);
      }
    }
    if(fern&&wave>-.94){
      const p=place(i,side*(hw+3.6+rng()*2.1),.52);
      fern(p,desert?2:4,desert?1.55:1.28,1,yaw+side*(.56+rng()),desert?0xffc45a:rose?0xffeadb:0xe2f990);
    }
    if(wave>.46||desert&&rng()<.44){
      const size=desert?1.3:pine?2.2:1.68;
      for(let k=0;k<(LOWFX?1:4);k++){
        const h=size*(.25+rng()),w=h*(1+rng()),d=hw+3.4+w+rng()*5;
        const p=place(i,side*d,h*.06);
        p.addScaledVector(track.tan[i],rng()*5);
        if(!track.farFromTrack(p.x,p.z,hw+w*1.43+1))continue;
        p.y=Math.min(p.y,floor(p.x,p.z)+h*.12);
        const tint=new T.Color(desert?0xffba86:snow?0xd1dfff:0xf5ebd7).multiplyScalar(.7+rng()*.74);
        rubble(p,w,h,w*.88,yaw+rng()*2,tint);
      }
    }
  }
  if(key==='lake'){
    // The opposite bank is beyond the road-based planting belt. Walk
    // the terrain once and leave breaks for water and the bridge piers.
    const rows=positions.length/(3*columns);
    const grove=seeded(539);
    for(let j=1;j<rows-1;j++)for(let i=1;i<columns-1;i++){
      const k=(j*columns+i)*3,x=positions[k],y=positions[k+1],z=positions[k+2];
      if(y<.25||x>60||z>397||Math.abs(x+215)<12&&Math.abs(z+75)<286)continue;
      const falloff=.6*Math.sin(.059*x+.04*z)+.52*Math.cos(.13*z-.07*x);
      if(falloff+grove()<.22||!track.farFromTrack(x,z,hw+49))continue;
      const h=(9.4+falloff*4.5)*(.68+grove()*.79);
      const p=new T.Vector3(x,y+h*.31,z);
      const tint=new T.Color(falloff>0?0xc6cbae:0x91b1b1).multiplyScalar(1.24+grove()*2.21);
      woods(p,h*1.54,h,h*1.24,grove()*1.2-.46,tint);
    }
  }
  if(!rose)return;
  // Thin elliptical petals on a wind field beside the rail. One draw.
  const coords=[],random=seeded(800);
  for(let j=0;j<(LOWFX?550:2400);j++){
    const i=Math.floor(random()*track.N);
    const p=place(i,(j%2?1:-1)*(hw-2.8+random()*6),random()*6);
    p.addScaledVector(track.tan[i],random()*track.ds);
    coords.push(p.x,p.y,p.z);
  }
  const points=new T.BufferGeometry();
  points.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const clock={value:0};
  const material=new T.ShaderMaterial({uniforms:{clock},vertexShader:`
    uniform float clock;
    void main(){
      float t=clock+position.z;
      vec3 p=position+vec3(1.28*sin(t),.54*sin(t*1.7),1.5*cos(t*.39));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(74./max(1.,-eye.z),1.,10.);
    }`,fragmentShader:`
    void main(){
      vec2 v=gl_PointCoord-.5;
      if(dot(v,v)+2.*(v.y+.41*v.x)*(v.y+.41*v.x)>.21)discard;
      gl_FragColor=vec4(1.,.5+v.y,.74,1.);
      #include <colorspace_fragment>
    }`});
  const petals=new T.Points(points,material);petals.name='orchard petals';scene.add(petals);
  return time=>{clock.value=time;};
}
