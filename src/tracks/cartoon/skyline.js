import * as T from 'three';
import { paintTexture } from '../../shared/art.js';
import { sculpt, shift, solid, tau, tint } from './shapes.js';

export function daylight({scene,sun,dirLight,LOWFX,theme,mid,span,batch,rand}){
  const sky=scene.getObjectByName('sky');
  if(sky)scene.remove(sky);
  for(const o of scene.children)if(o.isPoints)o.visible=false;
  sun.set(-.94,1.06,-.34).normalize();
  dirLight.color.set(0xffefd3);
  dirLight.intensity=2.64;
  dirLight.castShadow=!LOWFX;
  dirLight.shadow.normalBias=.023;
  dirLight.shadow.mapSize.set(LOWFX?512:2048,LOWFX?512:2048);
  for(const o of scene.children)if(o.isHemisphereLight){
    o.color.set(0xceddff);
    o.groundColor.set(0xf4c7bd);
    o.intensity=1.89;
  }
  // Rose bounce on the shaded side, pale blue atmospheric perspective.
  scene.background=new T.Color(theme.sky);
  scene.fog=new T.FogExp2(new T.Color(theme.sky).lerp(new T.Color(0xbac9fa),.72),.00155);
  const dome=new T.SphereGeometry(3300,48,48),pos=dome.attributes.position;
  const colors=[],v=new T.Vector3();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).normalize();
    const c=new T.Color(0xfff5eb).lerp(new T.Color(theme.sky),T.MathUtils.smoothstep(v.y,-.03,.17));
    c.lerp(new T.Color(0x1277ed),T.MathUtils.smoothstep(v.y,.05,.49));
    c.lerp(new T.Color(0xfff9db),Math.max(0,sun.dot(v))**8*.65);
    colors.push(c.r,c.g,c.b);
  }
  dome.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const shell=new T.Mesh(dome,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false}));
  shell.name='cartoon-sky';
  shell.position.set(mid.x,0,mid.y);
  shell.renderOrder=-10;
  scene.add(shell);

  // Flat-bottom cumulus clouds with a pearl edge and lavender undersides.
  const cloudGeo=sculpt(20,[[0,0,0x91a9de],[.034,.61,0x9cb6ef],[.15,.921,0xb5c6f4],
    [.33,1,0xd1d9ff],[.57,.919,0xffedf8],[.79,.724,0xfffaf0],[.946,.39,0xfffcfa],[1,0,0xffffff]],
    v=>{
      v.r*=1+.058*Math.sin(4*v.a+v.y);
      const light=.5+.5*Math.cos(v.a+1.23);
      v.c.lerp(new T.Color(0xb0b5e5),.46*light*(1-v.y));
    });
  const puff=batch('pearl clouds',cloudGeo,{material:new T.MeshBasicMaterial({fog:false})});
  for(let i=0;i<21;i++){
    const a=(i+rand(-.26,.26))*tau/21,h=rand(42,113);
    const p=new T.Vector3(mid.x+Math.sin(a)*(span.x*.53+840),rand(115,269),mid.y+Math.cos(a)*(span.y*.53+840));
    const put=(x,y,z,w,r)=>puff(shift(p,h*(Math.cos(a)*x+Math.sin(a)*z),y*h,
      h*(-Math.sin(a)*x+Math.cos(a)*z)),w*h,r*h,w*h*.91,a);
    put(0,.025,.18,1.87,.52);
    for(let j=-2;j<=2;j++){
      const size=(1-.26*Math.abs(j))*rand(.71,1.25);
      put(j*.706,.044,rand(-.14,.21),size*.97,size*1.57);
      put(j*.71+.23,.045,-.57,size*.62,size*(.77+.21*Math.sin(j*4+i)));
    }
  }
}

// Ribs continue vertically through the rock. Each joint has its own
// depth, with a thin warm ledge above a cool, recessed band.
function bluff(stone,cap,mesa,snow,lake){
  const rock=f=>tint(stone,f);
  const face=[
    [-.24,.89,0x705d85],[.04,1,0x886882],[.29,.94,rock(.92)],
    [.362,.87,rock(1.08)],[.397,.838,rock(.94)],[.41,.79,rock(.56)],
    [.423,.84,rock(.72)],[.48,.832,rock(1.04)],[.63,.764,rock(1.19)],
    [.686,.721,rock(.94)],[.7,.673,rock(.67)],[.718,.69,rock(.82)],
    [.79,.66,rock(1.17)],[.881,.58,rock(1.28)],[.933,.454,rock(1.3)],
    [.94,.424,tint(cap,.66)],[.958,.43,cap],[.987,.308,tint(cap,1.18)],[1,0,cap]];
  const cool=new T.Color(snow?0x7ea0d2:mesa?0xc2634d:0x826394);
  return sculpt(44,face,(v,j)=>{
    const a=v.a+v.y*.23;
    const rib=Math.cos(7*a+.86*Math.sin(3*a)+.18*Math.sin(5*v.y));
    const seam=Math.max(0,rib)**2;
    const fold=.052*Math.cos(2*a+2*v.y)+.022*Math.sin(5*a+4*v.y);
    const relief=.11*Math.sin(3*a)+.06*Math.sin(5*a+1)-.102*seam;
    v.r*=1+relief;
    if(mesa)v.r*=.86+.38*v.y;
    if(snow)v.r*=1-.68*v.y;
    v.y+=Math.min(1,v.r*2)*fold;
    v.x=.175*v.y;
    v.z=.103*Math.sin(v.y*4);
    if(j<15){
      const joint=j===5||j===10;
      if(joint)v.r+=.044*Math.cos(a*3);
      const crevice=.07*Math.sin(18*a+2*v.y)+.12*Math.sin(5*a);
      v.c.lerp(cool,.39*seam+.39*(1-v.y)+crevice);
    }
    if(lake){
      // Offset the ledges above each joint. The narrower vertical grooves
      // run through all the strata and end just below the grass.
      const cut=Math.max(0,Math.cos(11*a+Math.sin(4*a)+.35*v.y))**4;
      const lip=j===6||j===11;
      if(j<15){
        v.r-=cut*.041;
        v.c.lerp(cool,.32*cut+.12*(1-v.y));
        v.c.multiplyScalar((lip?.71:1)-.16*cut);
        if(lip)v.r+=.037;
      }else{
        v.r*=1.095;
        v.y-=.019*(.5+.5*Math.cos(6*a))*v.r;
      }
    }
    v.c.multiplyScalar(1-.19*seam+.069*Math.sin(14*a)+.04*Math.cos(3*a+6*v.y));
  });
}

// Beyond the moving shadow camera, paint the footprints of the actual
// trees once. All the hills share one projection, even where they overlap.
function woodlandMaterial({mid,span,sun,LOWFX},trees){
  const material=solid();
  const size=Math.max(span.x,span.y)+410;
  const map=paintTexture(LOWFX?384:768,(c,n)=>{
    c.fillStyle='#ffffff';
    c.fillRect(0,0,n,n);
    c.scale(n/size,n/size);
    c.translate(size/2-mid.x,size/2-mid.y);
    function shade(x,z,r,opacity){
      const falloff=c.createRadialGradient(x,z,0,x,z,r);
      falloff.addColorStop(0,'rgba(29,61,110,'+opacity+')');
      falloff.addColorStop(1,'rgba(29,61,110,0)');
      c.fillStyle=falloff;
      c.fillRect(x-r,z-r,2*r,2*r);
    }
    for(const [p,h] of trees){
      const reach=h*.46/sun.y;
      shade(p.x,p.z,.39*h,.69);
      shade(p.x-sun.x*reach,p.z-sun.z*reach,.45*h,.51);
    }
  });
  map.repeat.set(1/size,-1/size);
  map.offset.set(.5-mid.x/size,.5+mid.y/size);
  material.map=map;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      vec4 hillPoint=modelMatrix*instanceMatrix*vec4(position,1.);
      vMapUv=(mapTransform*vec3(hillPoint.xz,1.)).xy;
    `);
  };
  return material;
}

export function landscape(ctx,grove){
  const {courseKey:key,theme,track,mid,span,rand,batch,hw,snow,urban}=ctx;
  const mesa=key==='mesa';
  const cap=mesa?0xffbd65:snow?0xf9faff:theme.ground;
  const cliff=batch('layered escarpments',bluff(theme.hill,cap,mesa,snow,key==='lake'));
  const rock=batch('shore outcrops',sculpt(14,[[-.28,.76,0x9984ac],[.12,1,0xbeabcb],[.58,.88,0xeacbd4],
    [.89,.52,0xffeee3],[1,0,0xfff5ed]],v=>{v.r*=1+.105*Math.sin(4*v.a+v.y);v.x=v.y*.22;}));
  const mound=batch('rolling banks',sculpt(24,[[-.4,.99,0x69928c],[.07,1,0x88ae95],
    [.44,.84,0xbada85],[.75,.57,0xd5e686],[.93,.32,0xf2f89f],[1,0,0xffffc3]],
    v=>{v.r*=1+.1*Math.sin(3*v.a+v.y);v.x=v.y*.23;}));
  // Put an apron of grassy spurs around each island. Use the same
  // radial profile for planting the tree roots and for drawing the turf.
  const roots=[],banks=[];
  function plant(p,h,i){
    roots.push([p,h]);
    grove(p,h,i,true);
  }
  const shelfGeometry=sculpt(26,[[-.46,.87,0x485966],[.04,1,0x598261],
    [.45,.86,0x87b44a],[.81,.54,0x9bc945],[.97,.23,0xb7d649],[1,0,0xd3e569]],v=>{
    const fold=Math.sin(4*v.a+v.y)+.55*Math.sin(7*v.a);
    v.r*=1+.063*fold*v.r;
    v.c.multiplyScalar(.94+.091*fold+.038*Math.sin(11*v.a));
  });
  const slope=r=>r<.54?.97-.16*(r-.23)/.31:.81-.36*(r-.54)/.32;
  function spur(p,w,h,angle,trees){
    const width=w*rand(.33,.54),height=h*rand(.13,.33);
    const q=shift(p,w*1.09*Math.sin(angle),0,w*1.09*Math.cos(angle));
    if(!track.farFromTrack(q.x,q.z,width+hw+6))return;
    banks.push([q,width,height,width,angle]);
    ctx.shore.push([q,width]);
    for(let j=0;j<trees;j++){
      const a=angle+rand(-1.55,1.55);
      const r=rand(.29,.84);
      const y=slope(r);
      const b=shift(q,Math.sin(a)*width*r,y*height-.24,Math.cos(a)*width*r);
      plant(b,rand(4.8,13.2),j);
    }
    for(let j=-1;j<=1;j++){
      const a=angle+j*.51;
      const b=shift(q,Math.sin(a)*width,0,Math.cos(a)*width);
      rock(b,width*.235,height*rand(.25,.58),width*.2,a,0xe8c5bf);
    }
  }
  function headland(x,z,w,h,y,island=false){
    const p=new T.Vector3(x,y,z);
    if(!track.farFromTrack(x,z,w*1.35+hw+5))return;
    const yaw=rand(0,tau);
    cliff(p,w,h,w*.88,yaw);
    for(const side of [-1,1]){
      const q=shift(p,side*w*.67,0,w*.16);
      if(track.farFromTrack(q.x,q.z,w*.85+hw+5))
        cliff(q,w*.58,h*rand(.4,.86),w*.65,yaw+side*1.3);
    }
    if(mesa||snow||urban)return;
    if(island){
      ctx.shore.push([p,w]);
      for(let j=0;j<10;j++)spur(p,w,h,j*tau/10,ctx.LOWFX?4:8);
      return;
    }
    const angle=Math.atan2(mid.x-x,mid.y-z);
    const shore=shift(p,Math.sin(angle)*w*.84,0,Math.cos(angle)*w*.84);
    if(!track.farFromTrack(shore.x,shore.z,w*.98+hw+4))return;
    mound(shore,w*.78,h*.28,w*.69,angle,0xe0fff4);
    for(let j=0;j<12;j++){
      const d=rand(-.6,.6),r=Math.sqrt(.71**2-d*d);
      const q=shift(shore,w*(Math.cos(angle)*d+Math.sin(angle)*r),0,w*(Math.cos(angle)*r-Math.sin(angle)*d));
      const height=h*rand(.06,.115);
      rock(q,w*.13,height,w*.13,j,theme.hill);
      grove(shift(q,0,height*.63,0),rand(6,13),j,true);
    }
  }
  for(let j=0;j<32;j++){
    const a=tau*j/32,r=rand(165,315);
    const x=mid.x+Math.sin(a)*(span.x*.6+r),z=mid.y+Math.cos(a)*(span.y*.6+r);
    if(key==='cape'&&x<ctx.box.min.x-90)continue;
    if(key==='lake'&&(j%3===0||x<-200&&z>20))continue;
    headland(x,z,rand(62,111),rand(46,128)*(snow?2.15:urban?.54:1),snow?23:-1);
  }
  if(mesa){
    // Narrow, staggered sandstone towers rise out of the dunes.
    for(let i=0;i<track.N;i+=27){
      const sign=i%2?1:-1;
      const p=ctx.place(i,sign*rand(52,83),-5);
      const h=rand(24,46),w=rand(9,19);
      if(track.farFromTrack(p.x,p.z,w*1.5+hw+5)){
        cliff(p,w,h,w,i);
        const q=shift(p,w*.72,0,w*.54);
        if(track.farFromTrack(q.x,q.z,w+hw+4))cliff(q,w*.58,h*.72,w*.61,i+1);
      }
    }
  }
  if(key==='lake'){
    for(const [x,z] of [[-55,-167],[48.5,-227.7]]){
      const p=new T.Vector3(x,-1.5,z);
      banks.push([p,24,18,24,0]);
      ctx.shore.push([p,24]);
      for(let j=0;j<13;j++){
        const r=.25+.56*Math.abs(Math.sin(j));
        plant(shift(p,r*24*Math.sin(j*2.4),slope(r)*18-.45,r*24*Math.cos(j*2.4)),7+j%7,j);
      }
    }
    // Compose the outside of the sweeper in three planes. Summit
    // groups overlap at varied heights above the wooded bridge landings.
    for(const [x,z,w,h] of [[-307,319,72,53],[-232,371,70,80],[-161,344,51,63],[-107,352,42,48],
      [-352,90,58,42],[-212,-117,42,38]]){
      headland(x,z,w,h,-3);
    }
    for(const [x,z,r,h] of [[-198,207,33,17],[-87,208,33,17],[-273,212,50,21],
      [-253,267,47,24],[-184,299,62,29],[-87,263,51,16],[-294,126,42,19]]){
      const p=new T.Vector3(x,-2,z);
      banks.push([p,r,h,r,0]);
      ctx.shore.push([p,r]);
      for(let i=0;i<(ctx.LOWFX?19:44);i++){
        const a=rand(0,tau),d=rand(.23,.84);
        plant(shift(p,Math.sin(a)*r*d,h*slope(d)-.45,Math.cos(a)*r*d),rand(4,11),i);
      }
      // Rock toes meet the lake at different heights, clustered around
      // the roots of the banks rather than along a uniform waterline.
      for(let i=0;i<6;i++){
        const a=rand(2.24,4.07),w=rand(.113,.251)*r;
        for(let j=-1;j<=1;j++){
          const t=a+.21*j,size=j?w*.58:w;
          const q=shift(p,r*.97*Math.sin(t),0,r*.97*Math.cos(t));
          rock(q,size,size*(.97+.24*Math.sin(i)),size*.81,t,0xf1bab1);
        }
      }
      for(let i=0;i<24;i++){
        const a=2.1+i*.086,d=.72+.12*Math.sin(i*2.53);
        const q=shift(p,r*d*Math.sin(a),h*slope(d)-1.24,r*d*Math.cos(a));
        plant(q,5.6+2.3*Math.sin(i*1.71),i);
      }
    }
    // Islands frame the water from both straights. Leave a channel for sails.
    for(const args of [[47,-134,61,68],[261,-125,51,46],[250,44,66,69],
      [278,-317,57,56],[95,-479,51,41],[-15,55,27,18]]){
      headland(...args,-1.6,true);
    }
  }
  // Stagger woodland behind the immediate verge. Clumps are planted
  // on the same rounded shelves as the islands, with gaps at the crests.
  if(key==='lake'||key==='forest'){
    for(const side of key==='lake'?[1]:[-1,1]){
      for(let i=0;i<track.N;i+=Math.round(rand(8,16))){
        if(ctx.wet(i,side))continue;
        const p=ctx.place(i,side*rand(42,71),-2);
        const w=rand(17,31),h=rand(8,19);
        if(!track.farFromTrack(p.x,p.z,w+hw+8))continue;
        banks.push([p,w,h,w,0]);
        for(let j=0;j<(ctx.LOWFX?4:9);j++){
          const a=rand(0,tau),r=rand(.23,.83);
          plant(shift(p,w*r*Math.cos(a),h*slope(r)-.4,w*r*Math.sin(a)),rand(7,18),j);
        }
      }
    }
  }
  if(banks.length){
    const shelf=batch('wooded spurs',shelfGeometry,{material:woodlandMaterial(ctx,roots)});
    for(const args of banks)shelf(...args);
  }
  return rock;
}
