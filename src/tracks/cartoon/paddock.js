import * as T from 'three';
import { paintTexture } from '../../shared/art.js';
import { sculpt, shift, tau } from './shapes.js';

function paw(c,x,y,r){
  c.fillStyle='#fff7e2';
  for(const [a,b,s] of [[0,.2,.58],[-.76,-.17,.22],[-.32,-.68,.27],[.32,-.68,.27],[.76,-.17,.22]]){
    c.beginPath();c.ellipse(x+a*r,y+b*r,r*s,r*s*1.18,a*.76,0,tau);c.fill();
  }
}

function racePrint(kind){
  const map=paintTexture(256,(c,n)=>{
    const g=c.createLinearGradient(0,0,60,n);
    g.addColorStop(0,kind==='bend'?'#3386ff':'#ff5869');
    g.addColorStop(1,kind==='bend'?'#243caa':'#cf1240');
    c.fillStyle=g;c.fillRect(0,0,n,n);
    c.fillStyle='#ffd52c';
    if(kind==='bend'){
      for(const x of [32,131]){
        c.beginPath();
        for(const [dx,y] of [[0,38],[47,38],[96,128],[47,218],[0,218],[48,128]])c.lineTo(x+dx,y);
        c.closePath();c.fill();
      }
    }else if(kind==='flag'){
      c.beginPath();c.moveTo(0,n);c.lineTo(n,181);c.lineTo(n,n);c.fill();
      c.save();c.translate(128,104);c.scale(1,.57);paw(c,0,0,89);c.restore();
    }else{
      for(let i=0;i<12;i++)for(let j=0;j<3;j++){
        if(i>1&&i<10)continue;
        c.fillStyle=(i+j)%2?'#ffffff':'#29478b';c.fillRect(i*n/12,j*n/3,22,86);
      }
      c.fillStyle='white';c.textAlign='center';c.font='italic 900 67px system-ui';
      c.fillText('SILLY',123,117,122);c.fillText('RACE',134,202,116);
      paw(c,184,58,16);
    }
  });
  map.anisotropy=8;
  return new T.MeshBasicMaterial({map,side:T.DoubleSide});
}

// Two taut fabric panels per bay. Split the mesh along the crown to
// keep the color break sharp, with a rolled rim on the front and back.
function canopy(){
  const roof=new T.PlaneGeometry(1,1,24,12).rotateX(-Math.PI/2).toNonIndexed();
  const p=roof.attributes.position,colors=[];
  const depth=[-.5,-.49,-.481,-.47,-.32,-.16,0,.16,.32,.47,.481,.49,.5];
  for(let i=0;i<p.count;i+=3){
    const red=p.getZ(i)+p.getZ(i+1)+p.getZ(i+2)>0;
    for(let j=i;j<i+3;j++){
      const x=p.getX(j),k=Math.round(12*(p.getZ(j)+.5)),z=depth[k];
      const edge=Math.min(k,12-k);
      const roll=[-.13,.023,.05,0][Math.min(edge,3)];
      p.setXYZ(j,x,1.29-5.16*x*x+1.35*z*z+roll,z);
      const c=new T.Color(edge<3?0xfff5ed:red?0xff3629:0xffce06);
      c.multiplyScalar(edge===0?.78:.95+.33*Math.cos(x*4)+.27*Math.sin(z*6));
      colors.push(c.r,c.g,c.b);
    }
  }
  roof.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  roof.computeVertexNormals();
  return roof;
}

function roundedSign(){
  const shape=new T.Shape(),x=1.21,y=.589,r=.136;
  shape.moveTo(-x+r,-y);
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r);
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
  const geo=new T.ExtrudeGeometry(shape,{depth:.156,curveSegments:4,bevelSize:.066,
    bevelThickness:.068,bevelSegments:3}).translate(0,0,-.078);
  const {position:p,uv,normal}=geo.attributes,colors=[];
  for(let i=0;i<p.count;i++){
    uv.setXY(i,p.getX(i)/2.56+.5,p.getY(i)/1.32+.5);
    const tint=.43+.57*Math.abs(normal.getZ(i))+.72*normal.getY(i);
    const v=Math.max(.32,tint);
    colors.push(v,v,v);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}

function spectators({batch,rand,LOWFX}){
  const ball=batch('fans',new T.SphereGeometry(1,LOWFX?8:12,8),{range:180});
  const ear=batch('kitten ears',sculpt(9,[[0,1,0xdeb8b1],[.3,.97,0xffffff],
    [.9,.36,0xffdedb],[1,0,0xfff4d9]],v=>{v.x=.36*v.y;}),{range:115});
  const detail=batch('expressions',new T.SphereGeometry(1,7,5),{range:82});
  const cloth=new T.PlaneGeometry(1,1,8,2);
  const flags=cloth.attributes.position;
  for(let i=0;i<flags.count;i++){
    const x=flags.getX(i)+.5;
    flags.setY(i,flags.getY(i)+.18*Math.sin(x*6));
    flags.setZ(i,.16*Math.sin(x*5));
  }
  cloth.computeVertexNormals();
  const pennant=batch('team pennants',cloth,{range:120});
  const fur=[0xfff0dc,0xbc743a,0xffa22f,0xe49b5b,0xfffaf0,0xabb6cf];
  const jerseys=[0xe8394e,0x2d93fa,0x55d697,0xffbe24,0xb875f5];
  return (pos,yaw,kind)=>{
    const hide=fur[kind],ink=0x342336;
    const u=rand(1.03,1.24);
    const at=(x,y,z)=>shift(pos,u*(x*Math.cos(yaw)+z*Math.sin(yaw)),y*u,u*(z*Math.cos(yaw)-x*Math.sin(yaw)));
    function dot(draw,x,y,z,w,h,d,c){
      draw(at(x,y,z),w*u,h*u,d*u,yaw,c);
    }
    const bunny=kind===0,panda=kind===4,dog=kind===3,cat=kind===5;
    const kit=jerseys[Math.floor(rand(0,jerseys.length))];
    dot(ball,0,-.58,0,.39,.46,.33,kit);
    dot(ball,0,0,0,.475,.419,.398,hide);
    const wave=rand(0,1);
    for(const side of [-1,1]){
      const y=dog?.013:bunny?.55:.32,x=dog?.425:bunny?.185:.316;
      if(cat)ear(at(.274*side,.216,-.015),.173*u,.347*u,.135*u,yaw+(side<0?Math.PI:0),hide);
      else dot(ball,x*side,y,-.046,bunny?.124:.166,dog?.31:bunny?.36:.18,.116,panda?ink:dog?0x87422f:hide);
      if(!panda&&!dog)dot(detail,x*side,y,.025,bunny?.063:.095,bunny?.28:.11,.064,0xff978a);
      if(panda)dot(detail,.194*side,0,.336,.139,.163,.084,ink);
      dot(detail,.164*side,.018,panda?.411:.368,.056,.074,.043,ink);
      dot(detail,.164*side-.014,.048,panda?.451:.409,.018,.022,.012,0xffffff);
      dot(detail,.293*side,-.097,.293,.075,.039,.027,0xff8c84);
      const raised=side===1?wave>.2:wave<.58;
      dot(ball,.425*side,raised?-.342:-.47,.10,.15,.257,.148,kit);
      dot(ball,.474*side,raised?-.107:-.59,.19,.151,.178,.142,hide);
    }
    dot(detail,0,-.142,.36,.194,.147,.089,0xffebca);
    dot(detail,0,-.088,.443,.072,.048,.047,bunny?0xea6276:ink);
    const smile=wave>.46;
    dot(detail,0,-.194,.444,smile?.114:.073,smile?.071:.051,.023,ink);
    dot(detail,0,-.216,.462,smile?.071:.051,.026,.012,0xff7692);
    if(wave>.7){
      detail(at(.54,.309,.2),.027,.61,.027,yaw,0xffedb4);
      pennant(at(.89,.743,.2),.71,.456,1,yaw,kit);
    }
  };
}

export function paddock(ctx){
  const {theme,track,hw,wet,place,rand,batch}=ctx;
  const beam=batch('grandstand',new T.BoxGeometry(),{shadow:true});
  const cloth=new T.MeshLambertMaterial({side:T.DoubleSide,emissive:0x46180d});
  const awning=batch('sun shades',canopy(),{shadow:true,material:cloth});
  const board=batch('sponsor panels',new T.PlaneGeometry(),{material:racePrint('sponsor')});
  const bannerGeo=new T.PlaneGeometry(1,1,8,4);
  const v=bannerGeo.attributes.position;
  for(let i=0;i<v.count;i++)v.setZ(i,Math.sin(v.getX(i)*7+v.getY(i))*.095);
  const silk=racePrint('flag');
  silk.onBeforeCompile=shader=>{
    shader.uniforms.breeze=ctx.clock;
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wind=breeze*3.7+instanceMatrix[3].x+position.x*3.+position.y*5.;
      transformed.z+=.17*sin(wind)*(.5-position.y);
    `);
  };
  const banner=batch('paw flags',bannerGeo,{material:silk});
  const fan=spectators(ctx);
  const stands=[];
  const count=Math.round(track.length/337);
  for(let n=0;n<count;n++){
    const i=ctx.courseKey==='lake'&&n===1?134:Math.round((n*track.length/count+(n===0?80:rand(10,96)))/track.ds)%track.N;
    let side=n%2?-1:1;
    if(wet(i,side))side=-side;
    const p=place(i,side*(hw+5.45),0);
    if(wet(i,side)||!track.farFromTrack(p.x,p.z,hw+4.8))continue;
    const out=track.right[i],along=track.tan[i];
    const at=(x,y,z)=>shift(p,0,y,0).addScaledVector(along,x).addScaledVector(out,z*side);
    const yaw=track.yaw[i]-side*Math.PI/2;
    if([-10,10].some(x=>{
      const edge=at(x,0,-2.3);
      return !track.farFromTrack(edge.x,edge.z,hw+1.35);
    }))continue;
    stands.push({i,side,center:p});
    const blue=0x3866ce,white=0xfff6ee;
    for(let row=0;row<2;row++){
      const z=row*2.03-1.05,h=1.29+row*1.04;
      beam(at(0,(h-.55)*.5,z),19.6,h+.55,2.08,yaw,row===1?0xffc333:blue);
      for(let col=0;col<11;col++){
        const x=(col-5)*1.76+rand(-.08,.08)+(row%2?.21:0);
        fan(at(x,h+1.12+rand(-.08,.09),z),yaw+side*rand(.46,.95),Math.floor(rand(0,6)));
      }
    }
    for(const x of [-5,5]){
      awning(at(x,5.12,0),9.94,1,6.68,yaw);
      beam(at(x,3,2.86),.34,6.91,.36,yaw,white);
      beam(at(x,6.32,.2),.18,.19,5.99,yaw,0xffe6ce);
      beam(at(x,1.37,-2.27),4.51,.61,.52,yaw,0xffc624);
      board(at(x,.52,-2.68),5.48,1.07,1,yaw);
    }
    beam(at(0,.26,-2.36),20,1.68,.61,yaw,white);
    beam(at(0,1.36,-2.24),20,.63,.52,yaw,blue);
    beam(at(0,1.82,-2.35),20,.076,.09,yaw,white);
    for(let x=-10;x<=10;x+=2.5)beam(at(x,1.74,-2.35),.082,.22,.087,yaw,white);
    for(const x of [-10,10]){
      // Return the painted fascia around the bleacher steps.
      beam(at(x,.51,-1.1),.32,1.89,2.48,yaw,blue);
      beam(at(x,1.02,1.13),.32,2.91,2.07,yaw,blue);
      beam(at(x,1.84,-1.1),.08,.087,2.52,yaw,white);
      beam(at(x,2.68,1.12),.08,.087,2.05,yaw,white);
      for(const z of [-1.8,-.28,.34,1.96]){
        beam(at(x,z<0?1.64:2.56,z),.087,.44,.087,yaw,white);
      }
      beam(at(x,.28,-2.4),.46,1.64,.71,yaw,theme.accent);
      beam(at(x,2.67,-2.86),.175,5.9,.175,yaw,0x6678a8);
      beam(at(x,5.92,-2.86),.18,.96,.18,yaw,0x6678a8);
      beam(at(x,6.34,-3.24),.22,.165,.94,yaw,0x6273a7);
      beam(at(x,6.24,-3.56),.19,.082,.34,yaw,0xfff3c6);
      beam(at(x,5.51,-2.01),.14,.119,1.92,yaw,0xcad8fb);
      banner(at(x,4.21,-1.97),1.42,2.52,1,track.yaw[i]);
    }
  }
  return stands;
}

export function bends({track,place,hw,batch,stands}){
  const sign=batch('bend markers',roundedSign(),{material:racePrint('bend'),range:236,shadow:true});
  const post=batch('marker mounts',new T.BoxGeometry(),{shadow:true});
  for(const note of track.notes){
    const side=note.side==='LEFT'?1:-1;
    for(const gap of [-24,-13,-2,9,20]){
      const i=(note.i+Math.round(gap/track.ds)+track.N)%track.N;
      if(stands.some(s=>s.side===side&&Math.abs(s.i-i)*track.ds<13))continue;
      const p=place(i,side*(hw+2.04),1.57);
      if(!track.farFromTrack(p.x,p.z,hw+1.68))continue;
      const yaw=track.yaw[i]-.53*side;
      post(shift(p,0,-.96,0),.23,1.57,.26,yaw,0x4c62ae);
      sign(p,1,1,1,yaw+(side===1?Math.PI:0));
    }
  }
}
