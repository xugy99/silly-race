import * as T from 'three';
import {seeded} from '../../shared/art.js';
import {canvasTexture} from '../../shared/textures.js';

export function texture(path,x=1,y=1){
  const map=new T.TextureLoader().load('./assets/'+path);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(x,y);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

// Bake wind-stretched cloud banks once. The field wraps around the dome,
// keeping sunlit tops and darker bases continuous across the UV seam.
const width=4096,height=320;
let bank;
function cloudBank(){
  if(bank)return bank;
  const random=seeded(4731);
  const seed=Float32Array.from({length:1024*256},random);
  const ease=t=>t*t*(3-2*t);
  function noise(x,y,n){
    const i=Math.floor(x),j=Math.floor(y),f=ease(x-i),g=ease(y-j);
    const a=(j&255)*1024,b=((j+1)&255)*1024,l=i&(n-1),r=(i+1)&(n-1);
    return (seed[a+l]*(1-f)+seed[a+r]*f)*(1-g)+(seed[b+l]*(1-f)+seed[b+r]*f)*g;
  }
  bank=new Float32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let n=0;
    for(let j=0;j<7;j++){
      const freq=16<<j;
      n+=(noise(x*freq/width,y*freq/927+11*j,freq)-.5)*.695**j;
    }
    const u=y/height;
    bank[y*width+x]=T.MathUtils.smoothstep(n-2.1*Math.abs(u-.19),.046,.287)*
      T.MathUtils.smoothstep(u,.014,.13);
  }
  return bank;
}

export function sky({scene,key,blue,haze,urban}){
  const field=cloudBank(),data=new Uint8Array(width*height*4);
  const top=new T.Color(blue),base=new T.Color(haze),pixel=new T.Color(),tint=new T.Color();
  const shade=new T.Color(urban?0x5d6199:key==='mesa'?0xe6988d:0x7198de);
  const highlight=new T.Color(urban?0xfda7cc:key==='mesa'?0xffebcd:0xffffff);
  for(let y=0;y<height;y++){
    const clear=base.clone().lerp(top,T.MathUtils.smoothstep(y,0,urban?108:151));
    for(let x=0;x<width;x++){
      const i=y*width+x,density=field[i];
      const sun=T.MathUtils.clamp(.43+.78*(density-(field[i+width*3]??0))+
        .45*(density-(field[i+width*10]??0))+.009*(y-55),0,1);
      pixel.copy(clear).lerp(tint.copy(shade).lerp(highlight,sun),density*(urban?.54:1)).convertLinearToSRGB();
      data[4*i]=pixel.r*255;data[4*i+1]=pixel.g*255;data[4*i+2]=pixel.b*255;data[4*i+3]=255;
    }
  }
  const map=new T.DataTexture(data,width,height);
  map.colorSpace=T.SRGBColorSpace;map.magFilter=map.minFilter=T.LinearFilter;
  map.wrapS=T.RepeatWrapping;map.repeat.y=4;map.offset.y=-2;map.needsUpdate=true;
  const dome=new T.Mesh(new T.SphereGeometry(4600,64,40),
    new T.MeshBasicMaterial({map,side:T.BackSide,depthWrite:false,fog:false}));
  dome.name='sky';dome.renderOrder=-10;scene.add(dome);
  return dome;
}

// A continuous far skyline with independent erosion at four scales. The
// closer cliffs below break this horizon and give parallax through bends.
export function ridge({scene,key,snow,mid,span,LOWFX},layer,material){
  const cols=LOWFX?256:576,rows=15,mesa=key==='mesa';
  const radius=span.length()*.55+230+layer*250;
  const geo=new T.PlaneGeometry(1,1,cols,rows),pos=geo.attributes.position,colors=[];
  const random=seeded(728+layer);
  for(let j=0;j<=rows;j++){
    const t=j/rows;
    for(let i=0;i<=cols;i++){
      const a=2*Math.PI*i/cols,b=a+layer*.71;
      const folds=Math.sin(b*9)+.52*Math.sin(b*21)+.32*Math.cos(b*45)+.16*Math.cos(b*105);
      const crest=mesa?Math.tanh(folds*3)*.32:folds*.29;
      const height=radius*((snow?.188:key==='orbit'?.061:.103)+.045*layer)*(1+crest+.033*Math.sin(129*b)+.021*Math.cos(241*b))+12;
      const shelf=mesa?Math.floor(t*5)/5:t+.045*Math.sin(t*17);
      const r=radius*(.86+.24*shelf+.043*Math.sin(b*7)+.031*folds+.046*Math.sin(b*37+t*1.45)*(1.-t*.49))+random()*9;
      const y=-44+(height+44)*t+random()*(snow?14:6);
      pos.setXYZ(j*(cols+1)+i,mid.x+r*Math.cos(a),y,mid.y+r*Math.sin(a));
      geo.attributes.uv.setXY(j*(cols+1)+i,i/cols*54,2.4*t);
      const tint=new T.Color(layer?0x9ab9ea:0xb3d1ee).multiplyScalar(.55+.43*t+random()*.32);
      colors.push(tint.r,tint.g,tint.b);
    }
  }
  for(let j=0;j<=rows;j++){const k=j*(cols+1);pos.copyAt(k+cols,pos,k);}
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const rock=new T.Mesh(geo,material);
  rock.name='ridge '+layer;scene.add(rock);
}

// Each spur has a broken rim, a recessed toe, a cap and vertical ribs.
// Shared UVs follow the face rather than stretching over a vertical wall.
function crag(mesa,snow,coast){
  const n=84,rand=seeded(338);
  const profile=snow?[[1,0],[.82,.15],[.63,.32],[.51,.39],[.42,.5],[.33,.68],[.17,.75],[.083,.94],[0,1]]:
    mesa?[[1,0],[.88,.11],[.64,.29],[.59,.45],[.54,.48],[.53,.56],[.4,.62],[.38,.85],[.365,.87],[.35,.96],[.33,.985],[.28,1],[0,1]]:
    coast?[[1,0],[.91,.12],[.74,.19],[.68,.36],[.56,.39],[.5,.59],[.4,.63],[.33,.78],[.28,.81],[.2,.9],[.13,.94],[0,1]]:
    [[1,0],[.92,.1],[.71,.25],[.68,.41],[.57,.46],[.55,.76],[.48,.78],[.38,.81],[.36,.915],[.29,.937],[.24,.95],[0,1]];
  const geo=new T.PlaneGeometry(1,1,n,profile.length-1),v=geo.attributes.position,uv=geo.attributes.uv,colors=[];
  for(const [j,[radius,height]] of profile.entries()){
    for(let i=0;i<=n;i++){
      const a=i*2*Math.PI/n;
      const spine=.079*Math.sin(3*a)+.098*Math.cos(7*a)+.038*Math.cos(17*a)+.029*Math.sin(29*a);
      const shoulder=.32*Math.sin(a+.7)+.16*Math.sin(a*4+height*3)+.07*Math.cos(9*a+height);
      const cut=radius*(1+spine+.048*rand())*(1+shoulder*height*.51);
      const x=Math.sin(a)*cut,z=Math.cos(a)*cut;
      const shear=snow?.34:mesa?.06:coast?.235:.135;
      // Erosion follows the same drainage lines from summit to beach.
      // The shoulder drops away on one side, tilting the ledges into a fan.
      const scour=mesa?.062*shoulder:(snow?.45:.66)*shoulder;
      const y=height*(1+radius*(scour+spine*(mesa?.12:.84))+.033*rand());
      const k=j*(n+1)+i;
      v.setXYZ(k,x+height*shear,y,z*(mesa?.77:1));
      uv.setXY(k,i/n*5+.11*height,1.42*height-.57*radius);
      const shade=(.91+rand()*.26+spine*.6)*(.8+.27*height);
      colors.push(shade,shade,shade);
    }
    const k=j*(n+1);
    v.copyAt(k+n,v,k);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  return geo;
}

// Water follows the same vertices as the cliff. At each ledge the
// sheet travels out from the rock, drops and strikes the lower shelf.
// All streams share one small scrolling streak map and one draw.
function waterfalls(scene){
  const positions=[],indices=[],uv=[],colors=[];
  function drop(sample,col,heading,width){
    const across=new T.Vector3(Math.cos(heading),0,-Math.sin(heading));
    const outward=new T.Vector3(Math.sin(heading),0,Math.cos(heading));
    let last=null,distance=0;
    for(let row=10;row>0;row--){
      const a=sample(row,col),b=sample(row-1,col);
      const steps=Math.max(3,Math.ceil(a.distanceTo(b)/3));
      for(let step=0;step<=steps;step++){
        if(last&&step===0)continue;
        const t=step/steps,arc=4*t*(1-t);
        const p=a.clone().lerp(b,t);
        p.y=a.y+(b.y-a.y)*t*t+.32;
        p.addScaledVector(outward,.38+arc*Math.min(1.46,a.distanceTo(b)*.28));
        if(last)distance+=last.distanceTo(p);
        const light=1.-arc*.34+.12*Math.cos(distance*1.97);
        const span=width*(.92+.17*(1-arc)+.11*Math.cos(distance*.52));
        for(let j=-2;j<=2;j++){
          const q=p.clone().addScaledVector(across,j*.5*span);
          q.addScaledVector(outward,-Math.abs(j)*.19+.12*Math.sin(j*7+distance*.87));
          const i=positions.length/3;
          positions.push(q.x,q.y,q.z);
          uv.push(.5+j*.25,1-distance*.073);
          colors.push(light*.73,light*.93,light*1.23);
          if(last&&j>-2)indices.push(i-6,i-5,i,i-6,i,i-1);
        }
        last=p;
      }
    }
  }
  function build(){
    if(!positions.length)return;
    const geo=new T.BufferGeometry();
    for(const [name,data,n] of [['position',positions,3],['uv',uv,2],['color',colors,3]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,n));
    geo.setIndex(indices);
    const r=seeded(478);
    const map=canvasTexture(128,256,(c,w,h)=>{
      for(let x=0;x<w;x++){
        const coverage=Math.sin(Math.PI*x/w)**.74;
        c.fillStyle='rgba(225,247,255,'+coverage*(.39+r()*.45)+')';
        c.fillRect(x,0,1,h);
      }
      for(let j=0;j<420;j++){
        const x=r()*w,y=r()*h,len=9+r()*72;
        c.fillStyle='rgba(255,255,255,'+.42*Math.sin(Math.PI*x/w)+')';
        c.fillRect(x,y,2,len);c.fillRect(x,y-h,2,len);
      }
    },1,1);
    const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false,vertexColors:true});
    mat.forceSinglePass=true;
    const falls=new T.Mesh(geo,mat);
    falls.name='limestone falls';scene.add(falls);
    return map;
  }
  return {drop,build};
}

export const templeSites=[[-140,-433],[700,-493],[93,-273]];
export function headlands({key,snow,track,batch,place,hw,LOWFX,scene},material,leaves){
  const mesa=key==='mesa',r=seeded(741);
  const rock=crag(mesa,snow,key==='cape');
  const streams=key==='cape'?waterfalls(scene):null;
  const cliff=batch('eroded shelves',rock,{material});
  const trees=seeded(3021);
  const line=mesa||snow?null:batch('wooded ledge',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({
    map:leaves,alphaTest:.38,side:T.DoubleSide
  })});
  function massif(p,w,h,heading,falls){
    if(!track.farFromTrack(p.x,p.z,w*1.32+hw))return;
    // A wide saddle between asymmetric outcrops leaves a view to the next ridge.
    const yaw=heading??r()*6,aspect=.57+r()*.43;
    if(snow)h*=.69;
    if(mesa)h*=.84+.18*Math.sin(p.x*.13+p.z*.09);
    cliff(p,w,h,w*aspect,yaw);
    if(!mesa&&w>98){
      const spur=p.clone().addScaledVector(new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),w*.41);
      cliff(spur,w*.59,h*(.51+r()*.33),w*.71*aspect,yaw-.56);
    }
    if(mesa){
      const shelf=p.clone();shelf.y+=h*.014;
      shelf.x+=w*.16;
      cliff(shelf,w*.82,h*.44,w*.83,yaw+.64,0xe5a996);
    }
    if(!line)return;
    // Use actual ledge vertices so the trees sit on the broken rock profile.
    const stride=rock.parameters.widthSegments+1,points=rock.attributes.position;
    const up=new T.Vector3(0,1,0);
    function sample(row,along){
      const index=row*stride+(Math.floor(along)%(stride-1));
      const u=new T.Vector3().fromBufferAttribute(points,index)
        .lerp(new T.Vector3().fromBufferAttribute(points,index+1),along%1);
      return u.set(u.x*w,u.y*h,u.z*w*aspect).applyAxisAngle(up,yaw).add(p);
    }
    if(falls)for(const [angle,width] of falls){
      const col=Math.round(T.MathUtils.euclideanModulo(angle-yaw,Math.PI*2)*(stride-1)/(Math.PI*2));
      streams.drop(sample,col,angle,width);
    }
    // Plant groups that bend along the actual rim. Root the lower
    // third in the rock. Keep the sky visible between large clusters.
    for(let j=0;j<(LOWFX?55:119);j++){
      const col=Math.floor(trees()*(stride-1)),row=[1,2,4,6,7,9,10,10][j%8];
      const size=(.032+trees()*.051)*Math.min(w,142)*(falls?1.52:1);
      // Fill out the ledge along its contour. Avoid isolated balls
      // halfway up a precipice and keep the foot of the bank in shade.
      const count=2+Math.floor(trees()*4);
      for(let n=0;n<count;n++){
        const k=size*(.52+trees()*.55),along=col+n*.59;
        const u=sample(row,along);
        u.y+=k*.09;
        const tint=new T.Color(0xd4eba9).multiplyScalar((.55+row*.053)*(.48+trees()*.86));
        const a=trees()*Math.PI;
        line(u,k*1.67,k,1,a,tint);
        if(!LOWFX&&n===0)line(u,k*1.41,k*.86,1,a+Math.PI/2,tint);
      }
    }
  }
  if(key==='blossom')for(const [x,z] of templeSites)massif(new T.Vector3(x,-5,z),47,27);
  if(key==='cape'){
    massif(new T.Vector3(-105,-8,-246),72,79,-.5,[[.91,2.2]]);
    massif(new T.Vector3(-89,-7,-412),65,91,-.75,[[.63,2.4],[.87,.94]]);
    massif(new T.Vector3(39,-9,-583),68,46,1.37);
    massif(new T.Vector3(-22,-8,-603),58,63,.1,[[.43,2.4]]);
    // A headland on the return side of the bay, seen through the
    // second series of bends. Keep the low seaward shoulder open.
    massif(new T.Vector3(534,-11,-106),76,67,.87,[[1.73,2.71],[1.98,1.12]]);
    massif(new T.Vector3(532,-14,-206),71,49,1.5);
    massif(new T.Vector3(544,-8,31),68,52,-.66);
  }
  // Anchor the first reveal to the actual exit of each start straight.
  const anchors={
    lake:[[-420,-223,147,99],[-260,470,180,101],[-12,603,260,117],[-538,243,197,108]],
    cape:[[-162,-344,100,102],[-52,-703,139,91],[-227,-515,137,129],[371,-886,215,74]],
    blossom:[[135,-365,78,55],[-376,-697,183,116]],
    forest:[[-58,-503,188,119],[353,-710,158,113]],
    mesa:[[522,-135,37,42],[516,-68,55,51],[254,-558,126,98],[55,-475,98,81],[90,-673,192,116],[-101,-453,121,69],[412,-742,219,164]],
    alpine:[[245,-723,247,284],[70,-1129,245,384],[-916,-498,265,355]]
  };
  for(const [x,z,w,h] of anchors[key])massif(new T.Vector3(x,-13,z),w,h);
  for(let i=0;i<track.N;i+=38){
    for(const side of [-1,1]){
      if(key==='cape'&&track.pos[i].x<20&&side<0)continue;
      const w=37+r()*104;
      const p=place(i,side*(1.73*w+88+r()*202),-21);
      if(key==='cape'&&(p.z< -394&&p.x<244||p.x>770||p.x>0&&p.x<260&&p.z<0))continue;
      // place() includes road altitude. On the high pass that can put
      // an entire outcrop above the valley floor. Root it below datum
      // and keep part of the former height in the peak.
      const rise=Math.min(w*1.19,Math.max(0,p.y+21));
      p.y=-21;
      massif(p,w,w*(snow?1.04:mesa?.71:.39)*(.74+r()*.57)+20+rise);
    }
  }
  return streams?.build();
}
