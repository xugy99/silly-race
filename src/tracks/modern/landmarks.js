import * as T from 'three';
import {trackingArray} from './spaceport.js';
import {canvasTexture} from '../../shared/textures.js';

const ink=0x18273e,steel=0x72869b,alloy=0xdde6f3,glass=0x234d73,red=0xdd2132;

export function landmarks(ctx){
  const {key,track,place,batch,hw}=ctx;
  const box=batch('service buildings',new T.BoxGeometry(),{shadow:true});
  const glow=batch('venue lights',new T.BoxGeometry(),{material:new T.MeshBasicMaterial()});
  const brace=batch('structural diagonal',new T.BoxGeometry(.054,1,.075).rotateZ(.75));
  const post=batch('antenna',new T.CylinderGeometry(.75,1,1,12));
  const at=(s,side,distance)=>{
    const i=track.sToIdx(s),a=track.yaw[i];
    return {a,p:(x,y,z=0)=>place(i,side*(hw+distance)+x,y).addScaledVector(track.tan[i],z)};
  };
  if(key==='orbit'){
    const shell=batch('vaulted hangars',new T.CylinderGeometry(1,1,1,24,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2));
    const dish=trackingArray(batch);
    const map=canvasTexture(512,128,(c,w,h)=>{
      c.fillStyle='#234268';c.fillRect(0,0,w,h);
      c.font='bold 50px sans-serif';c.fillStyle='white';c.fillText('LAUNCH COMPLEX',20,81,465);
    });
    const sign=batch('launch complex',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map})});
    const doorSkin=canvasTexture(512,256,(c,w,h)=>{
      c.fillStyle='#203048';c.fillRect(0,0,w,h);
      for(let j=0;j<14;j++){
        c.fillStyle=j===7?'#d54a30':'#465a74';c.fillRect(0,18*j,w,16);
        c.fillStyle='#8f9fab';c.fillRect(0,18*j,w,2);
      }
      for(let j=0;j<12;j++){
        c.fillStyle='#152436';c.fillRect(j*43,89,42,31);
        c.fillStyle='#ffc592';c.fillRect(j*43+3,94,36,6);
      }
      const shade=c.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'#08152adf');shade.addColorStop(.41,'#0d1e375c');
      shade.addColorStop(.79,'#071a3600');shade.addColorStop(1,'#080e26b0');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
    });
    const door=batch('assembly doors',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map:doorSkin})});
    for(const [s,side] of [[207,1],[353,-1],[562,-1],[680,-1],[578,1],[843,-1],[1250,-1],[1570,-1],[1870,-1],[2340,-1],[3010,-1],[3380,1]]){
      const {a,p}=at(s,side,s===562?68:s===207?58:51),origin=p(0,0);
      if(!track.farFromTrack(origin.x,origin.z,hw+43))continue;
      // Mission control alternates with the assembly bays.
      if([353,680,1250,1870,3010].includes(s)){
        // The observation gallery looks over the return straight. Set
        // its upper storey back from the exposed truss on the apron.
        if(s===1870||s===1250){
          box(p(0,4),46,10,36,a,0x344459);
          box(p(0,8),49,2,38,a,steel);
          box(p(-5,12),31,8,30,a,glass);
          box(p(-5,16),33,1,31,a,alloy);
          for(let j=-3;j<=3;j++){
            box(p(-5+j*4.67,12),.46,7.82,30.55,a,steel);
            glow(p(-5+j*4.67,14.91,-15.36),3.49,.28,.23,a,0xffe6aa);
            box(p(0,5,j*5.7),47,8,.48,a,steel);
          }
          for(const y of [3,7])box(p(0,y),47.1,1.53,36.23,a,0x132440);
          box(p(5,18,4),8,5,17,a,steel);
          post(p(5,23,4),.37,10,.37,a,ink);
          dish(p(5,26,4),8,8,8,a+.64);
          continue;
        }
        box(p(0,11),42,24,36,a,0x687f99);
        for(let j=0;j<5;j++){
          box(p(0,3+j*4),42.4,2.9,36.5,a,glass);
          box(p(0,5+j*4),43.9,.47,37.8,a,j===3?red:steel);
          for(let n=-5;n<=5;n++)glow(p(n*3.61,4+j*4,-18.32),2.83,.19,.14,a,0xffebc0);
        }
        for(let k=-5;k<=5;k++)box(p(k*3.7,11,-18.41),.31,23,.41,a,alloy);
        post(p(7,26,3),.35,17,.35,a,steel);
        post(p(-7,27),1.45,8,1.45,a,steel);
        dish(p(-7,31),9,9,9,a-.39);
        continue;
      }
      box(p(0,6),54,14,43,a,alloy);
      shell(p(0,13),27,10,43,a,0x8095ae);
      // Recess the bay into the structural hoop. Keep the end ribs
      // and the narrow skylight legible above the door at speed.
      for(let j=-11;j<=11;j++){
        const h=9.63*Math.sqrt(1-(j/11.7)**2);
        box(p(j*2.25,13+h*.5,-21.65),2.17,h,.23,a,j%3?0x415674:steel);
      }
      box(p(0,13.54,-21.83),47,1.32,.28,a,glass);
      box(p(0,13.03,-22.04),48,.26,.39,a,0xd65430);
      for(let rib=-20;rib<=20;rib+=5)shell(p(0,13,rib),27.26,10.32,.4,a,steel);
      box(p(0,6,-21.57),44,14,.21,a,ink);
      door(p(0,6,-21.73),39,12,1,a);
      box(p(0,13,-22.5),45,.43,3.2,a,steel);
      for(const dx of [-21,21])glow(p(dx,8,-21.86),.24,8,.15,a,0xff7f39);
      for(let k=-18;k<=18;k+=3)box(p(k,6,-21.85),.15,13,.27,a,frameColor(k));
      sign(p(0,16.86,-22.03),17,4.25,1,a);
      for(const y of [3,9,12])box(p(0,y),54.3,1.13,43.2,a,y===9?red:glass);
      for(let j=-20;j<=20;j+=5){
        box(p(-side*27.3,6,j),.41,14,.53,a,steel);
        glow(p(-side*27.55,12,j),.19,.19,2.18,a,0xfff9db);
      }
      for(let j=-2;j<=2;j++){
        box(p(-side*27.2,6,j*7),.31,5.4,5.94,a,glass);
        glow(p(-side*27.41,7.87,j*7),.1,.14,5.9,a,0xa3e5ff);
      }
      post(p(-side*16,24,9),1.2,12,1.2,a,steel);
      dish(p(-side*16,30,9),6,6,6,a-.52*side);
      box(p(-side*32,-.26),12,.44,62,a,0x434f62);
      for(let dz=-28;dz<=28;dz+=4)box(p(-side*32,-.023,dz),.19,.02,2,a,0xffcf3c);
    }
    function frameColor(k){return k?0x41587a:red;}
    for(let i=0;i<track.N;i+=6){
      const a=track.yaw[i],side=i%12?1:-1,x=side*(hw+3);
      const centre=place(i,side*(hw+21));
      if(track.cum[i]>180&&track.farFromTrack(centre.x,centre.z,hw+17)){
        box(place(i,side*(hw+16),-.31),24,.35,31,a,0x596578);
        for(const lane of [6,11])box(place(i,side*(hw+lane),-.116),.16,.04,26,a,0xe6d081);
        for(const h of [1.36,1.93])box(place(i,side*(hw+15),h),.52,.47,31,a,alloy);
        for(const z of [-12,0,12])box(place(i,side*(hw+15),.78).addScaledVector(track.tan[i],z),.35,2.85,.41,a,red);
      }
      if(ctx.livePreview&&track.cum[i]<155)continue;
      box(place(i,x,3),.15,7,.15,a,ink);
      box(place(i,x-side,6.5),2.2,.17,.43,a,steel);
      glow(place(i,x-side*1.55,6.41),1,.05,.41,a,0xfffadc);
    }
  }
  if(key==='forest'||key==='alpine'){
    const snow=key==='alpine';
    if(snow)for(const s of [105,514,2810,3040,5310]){
      const {a,p}=at(s,1,10),o=p(0,0);
      if(!track.farFromTrack(o.x,o.z,hw+7))continue;
      box(p(0,2.5),6,8,7,a,0x354865);
      box(p(0,6.3),8.34,.43,9.1,a,ink);
      box(p(0,8),7,3.2,8,a,0x264564);
      box(p(0,9.74),8.96,.28,9.66,a,ink);
      for(const side of [-1,1]){
        for(const z of [-3.9,0,3.9])box(p(side*3.5,8,z),.21,3.5,.24,a,steel);
        glow(p(side*3.5,9.6),.26,.14,8,a,0xfff4d5);
      }
      box(p(0,10.17),8.89,.59,9.6,a,0xe5f5ff);
      post(p(2,11.5),.09,6,.09,a,steel);
    }
    const slope=batch('timber lodge roof',new T.BoxGeometry(1,.075,1).rotateZ(.46),{shadow:true});
    for(const [s,side] of [[186,-1],[375,1],[688,-1],[884,1],[1460,1],[1925,-1],[2255,1],[2820,1],[3790,-1],[4400,1],[5120,-1],[5960,1],[6740,-1]]){
      if(s>=track.length)continue;
      const {a,p}=at(s,side,s===375?23:17),o=p(0,0);
      if(!track.farFromTrack(o.x,o.z,hw+11))continue;
      ctx.lodges.push(o);
      box(p(0,2.65),13,7.8,11,a,0x774937);
      box(p(0,.59),13.34,2.73,11.26,a,0x5a5660);
      box(p(0,5.64),13.31,.46,11.45,a,0x462e26);
      box(p(0,2.78),13.73,.35,11.55,a,0x492f25);
      for(const j of [-1,1]){
        // Recess the timber gable under the verge. The rake casts into
        // the clerestory so the glazing reads from the bend.
        for(let k=-5;k<=5;k++){
          const h=2.36-.436*Math.abs(k);
          box(p(k,6.36+h*.5,j*5.4),1.01,h,.25,a,Math.abs(k)<3?glass:0x975437);
          if(Math.abs(k)<3)box(p(k,6.36+h*.5,j*5.57),.09,h,.15,a,0xc78147);
        }
        box(p(0,6.21,j*5.72),12.2,.29,.45,a,0xc58046);
        box(p(0,6.52,j*5.69),6.08,.12,.2,a,0xffca76);
        const roofYaw=a+(j===1?Math.PI:0);
        slope(p(j*3.6,7.06),8.19,8.19,13.8,roofYaw,0x98522d);
        slope(p(j*3.6,7.45),8.38,8.38,14,roofYaw,snow?0xf1f7ff:0x293d52);
        for(const n of [-1,1]){
          box(p(j*6.34,3,n*5.48),.41,6.62,.46,a,0x482e2a);
          box(p(j*6.72,1.37,n*3.92),.26,2.77,.26,a,0x452921);
        }
        box(p(j*7,2.89),1.48,.24,11.38,a,0x553a2c);
        box(p(j*7.59,3.76),.11,.12,11.39,a,0xbc9069);
        for(let k=-2;k<=2;k++){
          box(p(j*7.58,3.34,k*2.6),.12,.87,.14,a,0x8e6853);
          box(p(j*6.51,4,k*2),.17,1.9,1.51,a,glass);
          glow(p(j*6.62,4.87,k*2),.1,.064,1.45,a,0xffce81);
          box(p(k*2.48,4,j*5.55),2,1.84,.19,a,glass);
          glow(p(k*2.48,4.75,j*5.66),1.88,.24,.04,a,0xffda99);
          box(p(k*2.48,4,j*5.68),.08,1.8,.08,a,0xe4b78d);
          box(p(k*2.48,3.38,j*6.93),.09,.84,.09,a,0xc49974);
        }
        box(p(0,2.9,j*6),13.7,.33,2,a,0xb17a4c);
        box(p(0,3.78,j*6.93),13.7,.09,.08,a,0xc49974);
        brace(p(j*5,1.52,j*6),3.4,3.4,3.4,a,steel);
      }
    }
  }
  if(key==='mesa'){
    const event=canvasTexture(512,256,(c,w,h)=>{
      c.fillStyle='#702841';c.fillRect(0,0,w,h);
      for(let j=0;j<5;j++){
        c.fillStyle=j%2?'#d55e32':'#e08146';
        c.fillRect(0,j*16,w,5);
      }
      c.fillStyle='#ffdf76';c.font='italic 900 83px sans-serif';c.fillText('RED MESA',28,151,452);
      c.font='bold 42px sans-serif';c.fillStyle='#fff';c.fillText('RALLY',187,211);
    });
    const board=batch('mesa rally boards',new T.PlaneGeometry(),{material:new T.MeshBasicMaterial({map:event})});
    for(const [s,side] of [[149,1],[319,-1],[561,1],[975,-1],[1320,1],[1770,-1],[2205,1],[2775,-1],[3130,-1]]){
      const {a,p}=at(s,side,11);
      if(!track.farFromTrack(p(0,0).x,p(0,0).z,hw+9))continue;
      ctx.boards.push({s,side});
      const yaw=a-side*.68;
      box(p(0,6),12,6.2,.57,yaw,ink);
      board(p(-Math.sin(yaw-a)*-.31,6,-Math.cos(yaw-a)*.31),11.6,5.8,1,yaw);
      for(const j of [-1,1])post(p(j*3.5*Math.cos(yaw-a),1.55,j*3.5*Math.sin(yaw-a)),.21,5,.21,a,steel);
      post(p(0,7.25,5),.22,16,.22,a,steel);
      for(let j=-2;j<=2;j++){
        box(p(j*.84,15.3,5),.8,1.63,.52,a,ink);
        glow(p(j*.84,15.3,4.71),.63,1.48,.11,a,0xfff6ca);
      }
    }
  }
}
