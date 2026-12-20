import * as T from 'three';
import { paintTexture } from '../shared/art.js';

const box=new T.BoxGeometry();
const up=new T.Vector3(0,1,0);
const solid=(color,metalness=.14,roughness=.42)=>new T.MeshStandardMaterial({color,metalness,roughness});
const lit=color=>new T.MeshBasicMaterial({color,toneMapped:false});

// Two open cockpits. Negative Z is the nose, dimensions are in metres.
export function pigRacer(g,kind,paint,carbon,metal,tail,loft,interpolate){
  const jet=kind==='manta';
  const ball=g.userData.preview?new T.SphereGeometry(1,20,12):new T.SphereGeometry(1,32,20);
  const accent=solid(jet?0x38f1df:0xffba38,.42,.25),trim=solid(jet?0x20164a:0x472425);
  const ivory=solid(0xfff2d3),light=lit(jet?0xadfffc:0xfff5c4),dark=solid(0x151925);
  const skin=solid(jet?0xffb3a9:0xffa691,0,.57),pink=solid(0xf57480,0,.57);
  const black=solid(0x291921,0,.2),white=lit(0xfffefc);
  const add=(parent,geo,m,x,y,z,w=1,h=1,d=1)=>{
    const part=new T.Mesh(geo,m);
    part.position.set(x,y,z);part.scale.set(w,h,d);part.castShadow=true;
    parent.add(part);return part;
  };
  const oval=(...args)=>{const [p,...a]=args;return add(p,ball,...a)};
  function bar(p,m,a,b,r){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const mid=new T.Vector3(...a).addScaledVector(v,.5);
    const mesh=add(p,new T.CylinderGeometry(r,r,1,12),m,...mid,1,v.length(),1);
    mesh.quaternion.setFromUnitVectors(up,v.normalize());return mesh;
  }
  function line(p,m,points,r){
    const path=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)));
    return add(p,new T.TubeGeometry(path,25,r,8),m,0,0,0);
  }
  function shell(m,rows,x=0){
    const shape=loft(interpolate(rows,.04),m);
    shape.position.x=x;g.add(shape);return shape;
  }
  const nose=jet?-1.84:-1.64,rear=jet?1.58:1.42;
  shell(carbon,[[nose,.17,.13,.17],[-1.25,.39,.11,.22],[-.48,.62,.11,.23],[.56,.74,.11,.24],[rear,.51,.17,.23]]);
  shell(paint,jet?[[nose,.08,.18,.28],[-1.5,.27,.16,.42],[-.72,.45,.16,.71],[-.32,.49,.17,.74],[.12,.52,.16,.55],[.8,.5,.15,.68],[rear,.39,.25,.47]]:
    [[nose,.16,.2,.34],[-1.55,.28,.18,.44],[-1.05,.39,.15,.6],[-.5,.5,.14,.74],[-.1,.52,.14,.57],[.55,.53,.15,.69],[1.05,.48,.17,.81],[rear,.25,.24,.58]]);
  const decal=paintTexture(256,(c,n)=>{
    c.fillStyle=jet?'#40ffef':'#ffbd38';c.beginPath();c.arc(128,128,124,0,7);c.fill();
    c.fillStyle='#191929';c.beginPath();c.arc(128,128,110,0,7);c.fill();
    c.font='italic 1000 131px Arial';c.fillStyle='white';c.textAlign='center';c.fillText(jet?'82':'36',124,173);
  });
  const number=new T.MeshBasicMaterial({map:decal,alphaTest:.45});
  for(const s of [-1,1]){
    for(const z of [jet?-1.03:-.93,jet?1.03:.93]){
      for(const y of [.2,.37])for(const offset of [-.23,.23])
        bar(g,carbon,[s*.31,y,z+offset],[s*.83,y+.025,z],.024);
    }
    const pod=shell(paint,jet?[[-.67,.032,.22,.28],[-.38,.17,.18,.45],[.38,.224,.16,.68],[.64,.174,.21,.74],[.78,.07,.29,.66]]:
      [[-.61,.061,.24,.39],[-.47,.205,.21,.54],[.16,.224,.17,.59],[.52,.15,.22,.52],[.63,.071,.26,.42]],s*.632);
    pod.rotation.y=jet?s*.106:0;
    const plate=add(g,new T.PlaneGeometry(.29,.29),number,s*(jet?.902:.861),.395,.12);
    plate.rotation.y=s*Math.PI/2;
    line(g,accent,[[s*.11,.26,nose+.006],[s*.253,.39,-1.27],[s*.345,.6,-.72],[s*.457,.63,-.2],[s*.49,.56,.28],[s*.42,.69,.88]],.022);
    if(jet){
      shell(trim,[[-1.72,.055,.12,.21],[-1.51,.23,.13,.35],[-1.36,.25,.14,.37],[-1.31,.18,.15,.28]],s*.72).rotation.y=-s*.04;
      bar(g,light,[s*.54,.301,-1.606],[s*.93,.204,-1.558],.033);
      add(g,box,accent,s*.55,.164,-1.56,1,.058,.21).rotation.y=s*.14;
      const fin=shell(paint,[[.5,.054,.41,.59],[1.02,.085,.74,.92],[1.52,.072,.71,1.25],[1.64,.037,.71,1.32]],s*.58);
      fin.rotation.z=-s*.15;
      bar(g,accent,[s*.734,.89,1.03],[s*.787,1.32,1.64],.031);
      bar(g,light,[s*.687,.802,.89],[s*.738,1.03,1.45],.02);
      for(let j=0;j<4;j++)add(g,box,carbon,s*.77,.34,-.38+.058*j,.055,.175,.022).rotation.x=.28;
    }else{
      // Flared wheel arches and vertical brass-backed lamps.
      for(const [z,r] of [[-.93,.33],[.93,.366]]){
        const arch=new T.TorusGeometry(r,.061,12,36,2.8).rotateZ(.16).rotateY(Math.PI/2);
        add(g,arch,paint,s*.815,r-.041,z,2.32,1,1);
        add(g,arch,accent,s*.943,r-.041,z,.24,1,1);
      }
      for(const [m,r,z] of [[trim,.15,-1.37],[accent,.128,-1.448],[light,.091,-1.501]])
        oval(g,m,s*.573,.442,z,r,r,r*.72);
      bar(g,metal,[s*.27,.322,-1.302],[s*.58,.406,-1.36],.041);
      for(let j=0;j<5;j++)add(g,box,trim,s*.365,.416,-1.14+j*.071,.042,.145,.037).rotation.x=-.34;
      add(g,box,accent,s*.539,.188,-1.49,.946,.067,.26).rotation.y=s*.15;
      bar(g,trim,[s*.295,.425,.94],[s*.407,.971,1.31],.035);
    }
    // Exhaust sleeves, tail lamps and diffuser strakes.
    for(const [m,r,z] of [[metal,.123,rear],[dark,.098,rear+.082],[accent,.068,rear+.091]])
      add(g,new T.CylinderGeometry(r,r,.119,24),m,s*.349,.35,z).rotation.x=Math.PI/2;
    oval(g,tail,s*.31,.546,rear-.035,.16,.043,.096);
    for(let j=0;j<3;j++)add(g,box,carbon,s*(.07+.13*j),.139,rear-.08,.023,.126,.325);
    oval(g,trim,s*.377,.709,.14,.083,.184,.49);
  }
  if(jet){
    add(g,box,carbon,0,.793,1.45,1.58,.052,.354).rotation.x=-.16;
    add(g,box,accent,0,.829,1.595,1.62,.04,.063);
    line(g,light,[[0,.294,nose],[0,.438,-1.5],[0,.641,-.93],[0,.74,-.56]],.029);
  }else{
    oval(g,dark,0,.317,-1.597,.202,.11,.074);
    for(let k=-3;k<=3;k++)bar(g,metal,[k*.043,.26,-1.664],[k*.043,.374,-1.664],.009);
    add(g,box,paint,0,.951,1.335,1.59,.088,.331).rotation.x=-.12;
    add(g,box,ivory,0,.982,1.486,1.59,.036,.062);
    for(const s of [-1,1])oval(g,accent,s*.771,.945,1.342,.051,.131,.23);
    for(const s of [-1,1])line(g,ivory,[[s*.067,.36,-1.64],[s*.067,.467,-1.5],[s*.067,.604,-1.05],[s*.067,.746,-.5]],.021);
  }
  oval(g,dark,0,.622,.2,.424,.16,.54);
  oval(g,trim,0,.836,.53,.406,.387,.156);
  const pilot=new T.Group();g.add(pilot);
  const head=new T.Group();head.position.set(0,1.284,.145);pilot.add(head);
  oval(pilot,trim,0,.894,.203,.309,.349,.241);
  oval(pilot,accent,0,1.092,.146,.29,.07,.238);
  const wheel=add(pilot,new T.TorusGeometry(.192,.025,12,40),dark,0,.895,-.258);
  wheel.rotation.x=-.41;
  bar(pilot,metal,[-.17,.895,-.258],[.17,.895,-.258],.026);
  oval(head,skin,0,0,0,.422,.389,.391);
  oval(head,pink,0,-.069,-.371,.165,.104,.087);
  oval(head,skin,0,-.063,-.399,.155,.089,.07);
  const cap=new T.SphereGeometry(1,40,20,0,Math.PI*2,0,1.12);
  add(head,cap,jet?trim:ivory,0,0,0,.458,.45,.427);
  oval(head,jet?trim:ivory,0,.084,.174,.433,.353,.265);
  line(head,accent,[[0,.2,-.38],[0,.38,-.225],[0,.451,0],[0,.38,.255],[0,.19,.424],[0,-.092,.395]],.036);
  for(const s of [-1,1]){
    // Separate ears, inner folds, glass rims, pupils, highlights and freckles.
    oval(head,skin,s*.328,.301,.005,.125,.199,.079).rotation.z=-s*.55;
    oval(head,pink,s*.338,.319,-.055,.077,.128,.032).rotation.z=-s*.55;
    oval(head,trim,s*.412,.031,.024,.054,.143,.14);
    oval(head,accent,s*.455,.031,.024,.034,.109,.112);
    oval(head,ivory,s*.481,.031,.024,.017,.056,.056);
    oval(head,black,s*.058,-.068,-.464,.024,.041,.014);
    oval(head,pink,s*.277,-.094,-.277,.067,.036,.027).rotation.y=-s*.63;
    const rim=add(head,new T.TorusGeometry(.113,.014,10,36),jet?accent:trim,s*.151,.081,-.348);
    rim.rotation.y=-s*.4;rim.scale.y=.89;
    oval(head,ivory,s*.15,.078,-.348,.106,.088,.036).rotation.y=-s*.4;
    oval(head,black,s*.143,.077,-.379,.046,.068,.02);
    oval(head,white,s*.144-.012,.108,-.4,.015,.019,.008);
    bar(pilot,accent,[s*.18,1.057,.027],[s*.103,.773,-.015],.035);
    line(pilot,jet?ivory:trim,[[s*.224,1.01,.139],[s*.311,.859,-.006],[s*.185,.898,-.249]],.083);
    oval(pilot,accent,s*.185,.898,-.249,.085,.087,.076);
  }
  bar(head,trim,[-.048,.078,-.39],[.048,.078,-.39],.013);
  line(head,black,[[-.079,-.19,-.341],[0,-.21,-.343],[.079,-.19,-.341]],.009);
  return {pilot,pose(steer,load){
    head.rotation.set(load*.09,-.32*steer,.16*steer);
    wheel.rotation.z=-steer*.49;
  }};
}
