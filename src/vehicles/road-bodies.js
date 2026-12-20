import * as T from 'three';

const {lerp, smoothstep, clamp} = T.MathUtils;
const {sin,cos,abs,PI,exp} = Math;
const gaussian = x => exp(-x*x);
const sides = [-1,1];

// Stations in metres. Each section gives longitudinal position, half-width,
// centre height and outer fender height. The hood and fenders rise independently.
const bodies = {
  ferrari: {
    stations:[[-2.28,.89,.532,.58],[-1.94,.96,.617,.742],[-1.34,.991,.685,.835],[-.86,.951,.738,.776],[-.27,.919,.748,.74],[.29,.922,.772,.755],[.77,.972,.855,.89],[1.29,1,.87,.937],[1.79,.977,.837,.894],[2.28,.91,.825,.839]],
    cabin:[-1.08,-.19,.50,1.59,1.195,.777,.621],doors:[-.88,.58],sill:.137,round:.33,
    pillars:[.74],mirror:-.68,lip:.17
  },
  mazda6: {
    stations:[[-2.45,.814,.79,.806],[-2.04,.89,.846,.871],[-1.42,.928,.87,.918],[-.91,.91,.921,.945],[-.14,.893,.943,.954],[.73,.899,.97,.992],[1.44,.924,.996,1.035],[1.97,.905,1.015,1.02],[2.45,.839,.968,.951]],
    cabin:[-1.04,-.12,.66,1.93,1.455,.827,.675],doors:[-.966,.19,1.18],sill:.168,round:.31,
    pillars:[.46,.82],mirror:-.68,lip:.23
  },
  rally: {
    stations:[[-2.065,.84,.765,.756],[-1.83,.926,.821,.884],[-1.3,.966,.863,.947],[-.82,.907,.921,.964],[-.05,.894,.972,1.01],[.61,.916,.99,1.031],[1.25,.97,1.015,1.08],[1.72,.947,1.043,1.054],[2.06,.866,1.009,.98]],
    cabin:[-1.09,-.244,1.091,1.983,1.482,.811,.664],doors:[-.848,.524],sill:.202,round:.255,
    pillars:[.557],mirror:-.69
  },
  golf: {
    stations:[[-2.137,.836,.752,.768],[-1.72,.886,.826,.846],[-1.34,.907,.875,.889],[-.89,.897,.938,.924],[.2,.891,.964,.959],[1.31,.91,.987,.999],[1.78,.892,.999,1.008],[2.14,.841,.961,.932]],
    cabin:[-1.12,-.32,1.21,2.05,1.458,.82,.693],doors:[-.949,.17,1.09],sill:.151,round:.216,
    pillars:[.43,.8],mirror:-.76,lip:.195
  },
  van: {
    stations:[[-2.57,.925,.877,.89],[-2.22,.998,.95,.984],[-1.50,1.012,1.07,1.065],[-.78,1,1.115,1.094],[.24,.99,1.116,1.077],[.83,.99,1.092,1.023],[1.5,1.008,1.084,1.036],[2.55,.95,1.128,1.085]],
    cabin:[-1.77,-.71,1.98,2.49,1.775,.924,.81],doors:[-1.13,.068,1.43],sill:.19,round:.232,
    pillars:[.42,.73],mirror:-1.08,lip:.24
  }
};

function sample(rows,z) {
  if(z>=rows.at(-1)[0])return rows.at(-1);
  const i=clamp(rows.findIndex(row=>row[0]>=z)-1,0,rows.length-2);
  const a=rows[i], b=rows[i+1], prev=rows[Math.max(i-1,0)], next=rows[Math.min(i+2,rows.length-1)];
  const dz=b[0]-a[0], t=clamp((z-a[0])/dz,0,1);
  return a.map((v,k)=>{
    const start=(b[k]-prev[k])*dz/(b[0]-prev[0]);
    const end=(next[k]-v)*dz/(next[0]-a[0]);
    return lerp(v,b[k],t*t*(3-2*t))+t*(1-t)*(start*(1-t)-end*t);
  });
}

// Adjacent panels call the same boundary functions so their edges meet.
function surface(group,mat,cols,rows,point,reverse=false) {
  if(group.userData.preview){
    if(cols>=12)cols=Math.ceil(cols/2);
    if(rows>=12)rows=Math.ceil(rows/2);
  }
  const coords=[],uv=[],ix=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    coords.push(...point(u,v));
    uv.push(u,v);
    if(i<cols&&j<rows) {
      const a=j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;
      if(reverse)ix.push(a,c,b,b,c,d);
      else ix.push(a,b,c,b,d,c);
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setIndex(ix);
  geom.computeVertexNormals();
  const mesh=new T.Mesh(geom,mat);
  mesh.castShadow=!mat.transparent;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function seam(group,mat,radius,count,point,loop=false) {
  const path=Array.from({length:count+1},(_,i)=>new T.Vector3(...point(i/count)));
  if(loop)path.pop();
  const line=new T.CatmullRomCurve3(path,loop);
  const segments=group.userData.preview?count:count*2;
  const mesh=new T.Mesh(new T.TubeGeometry(line,segments,radius,6,loop),mat);
  group.add(mesh);
  return mesh;
}

function oval(group,mat,position,scale) {
  const mesh=new T.Mesh(group.userData.preview?new T.SphereGeometry(1,16,10):new T.SphereGeometry(1,24,14),mat);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

function lettering(group,content,width,height,y,z,plate=false) {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d');
  if(plate){
    c.fillStyle='#141a21';c.fillRect(0,0,512,128);
    c.fillStyle='#ebecdf';c.fillRect(6,6,500,116);
    c.fillStyle='#244e8a';c.fillRect(6,6,44,116);
  }
  c.font='italic 800 86px sans-serif';c.textAlign='center';
  c.fillStyle=plate?'#192332':'#d5d9df';
  c.fillText(content,plate?278:256,94,plate?411:505);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,transparent:true}));
  mesh.position.set(0,y,z);group.add(mesh);
}

export function roadBody(group,k,m,box,vehicle,putBadge,grille) {
  const spec=bodies[k];
  const {stations,cabin,round,sill}=spec;
  const {paint,metal,white,red}=m;
  const [front,fw]=stations[0], [rear,rw]=stations.at(-1);
  const [baseF,roofF,roofR,baseR,roof,windowW,roofW]=cabin;
  const coupe=k==='ferrari', sedan=k==='mazda6', rally=k==='rally', hatch=k==='golf'||rally, van=k==='van';
  const trim=new T.MeshStandardMaterial({color:0x090c10,roughness:.47,metalness:.18,side:T.DoubleSide});
  const satin=new T.MeshStandardMaterial({color:0x42474e,roughness:.29,metalness:.74,side:T.DoubleSide});
  const chrome=metal.clone();chrome.side=T.DoubleSide;
  const enamel=paint.clone();enamel.side=T.DoubleSide;
  const lens=new T.MeshPhysicalMaterial({color:0x340207,clearcoat:1,roughness:.24,side:T.DoubleSide});
  grille.side=T.DoubleSide;
  const orange=rally?new T.MeshStandardMaterial({color:0xff5111,roughness:.32,side:T.DoubleSide}):null;
  const navy=rally?new T.MeshStandardMaterial({color:0x102751,roughness:.38,side:T.DoubleSide}):null;
  const axles=[vehicle.wheelFZ,vehicle.wheelRZ].map(z=>z/vehicle.shellScale[2]);
  function endZ(dir,t) {
    // Roll the last part of each bumper into the fender.
    const corner=1-Math.sqrt(Math.max(0,1-t**6));
    const depth=.44*t*t+.56*corner;
    return dir<0?front+round*depth:rear-.206*depth;
  }
  function taper(z) {
    return 1-smoothstep(z,front,front+.34)+smoothstep(z,rear-.39,rear);
  }
  function longitude(z,t) {
    const frontWeight=1-smoothstep(z,front,front+.78);
    const rearWeight=smoothstep(z,rear-.69,rear);
    return z+(endZ(-1,t)-front)*frontWeight+(endZ(1,t)-rear)*rearWeight;
  }
  function top(z,t){
    const [,width,center,crest]=sample(stations,z);
    const u=abs(t);
    const crown=lerp(center,crest,smoothstep(u,.31,.84));
    const valley=(coupe?.041:.014)*gaussian((u-.56)/.105)*gaussian((z+1.55)/.69);
    const y=crown-valley-.064*smoothstep(u,.855,1)+.018*(1-u*u)*sin(PI*(z-front)/(rear-front));
    return [width*t,y,longitude(z,u)+.028*(1-u**6)*((1-smoothstep(z,front,front+.12))-smoothstep(z,rear-.12,rear))];
  }
  function sidePoint(sign,z,y,extra=0) {
    const [,w,,crest]=sample(stations,z);
    const level=clamp((y-sill)/(crest-.064-sill),0,1);
    const waist=gaussian((z-.06)/.86);
    const inset=.046*(1-level)**5+.024*waist*gaussian((level-.40)/.24)+taper(z)*(.018*sin(PI*level)**2+.045*(1-level)**3);
    const line=.009*gaussian((level-.77)/.05);
    const x=w-inset+line*(1-taper(z))+extra;
    return [sign*x,y,longitude(z,1)+taper(z)*(z<0?1:-1)*.052*(1-level)**3];
  }
  const floorAt=z=>sill+taper(z)*(z<0?.018:.071);
  function edgeHeight(z){
    const nearest=z<0?0:1;
    const tire=vehicle.tires[nearest],r=tire+.032;
    const distance=abs(z-axles[nearest]);
    if(distance<r)return tire+Math.sqrt(r*r-distance*distance);
    return lerp(tire,floorAt(z),smoothstep(distance,r,r+.034));
  }
  const length=rear-front;
  // Leave the cabin open down to the floor. Only the hood and rear deck
  // run across the whole car, with narrow painted shoulders beside the doors.
  const deck=(z0,z1,dir)=>surface(group,enamel,48,44,(u,v)=>{
    const t=u*2-1;
    const bow=(dir<0?.137:-.13)*Math.min(1,t*t/.81);
    const z=lerp(z0,z1,v)+bow*(dir<0?v:1-v);
    return top(z,t);
  },true);
  deck(front,baseF+.013,-1);
  deck(baseR-.013,rear,1);
  for(const sign of sides){
    surface(group,enamel,12,80,(u,v)=>top(lerp(baseF+.129,baseR-.129,v),sign*(.846+.154*u)),sign>0);
  }
  box(1.43,.14,baseR-baseF,trim,0,.305,(baseR+baseF)/2);
  for(const sign of sides){
    surface(group,trim,56,6,(u,v)=>{
      const z=lerp(baseF+.115,baseR-.105,u);
      const lip=top(z,sign*.855);
      return [lip[0],lerp(.31,lip[1],v),z];
    });
  }
  box(1.37,.07,length-.65,trim,0,sill+.02,(front+rear)/2);
  for(const sign of sides){
    surface(group,enamel,196,18,(u,v)=>{
      const z=front+u*length,hi=top(z,1)[1];
      return sidePoint(sign,z,lerp(edgeHeight(z),hi,v));
    },sign>0);
    for(const [index,z] of axles.entries()){
      const tire=vehicle.tires[index],r=tire+.032;
      const arc=(u,offset)=>sidePoint(sign,z+r*cos(PI*u),tire+r*sin(PI*u),offset);
      surface(group,trim,52,2,(u,v)=>arc(u,-.25*v));
      seam(group,rally?trim:enamel,rally?.026:.012,38,u=>arc(u,.003));
      if(rally){
        surface(group,enamel,46,6,(u,v)=>{
          const a=PI*u,rr=r+.087*v;
          return sidePoint(sign,z+rr*cos(a),tire+rr*sin(a),.016+.027*sin(PI*v));
        });
        box(.254,.272,.026,orange,sign*.81,.206,z+.397).rotation.x=-.14;
      }
      oval(group,trim,[sign*.685,tire,z],[.055,tire,tire+.012]);
    }
    const lowerStart=axles[0]+vehicle.tires[0]+.071,lowerEnd=axles[1]-vehicle.tires[1]-.071;
    surface(group,trim,40,5,(u,v)=>sidePoint(sign,lerp(lowerStart,lowerEnd,u),sill+.075*v,.017+.02*sin(PI*v)));
    seam(group,coupe?satin:chrome,.007,28,u=>sidePoint(sign,lerp(lowerStart,lowerEnd,u),sill+.09,.012));
    for(const z of spec.doors){
      const low=edgeHeight(z)+.028, high=top(z,1)[1];
      seam(group,trim,.0038,22,u=>sidePoint(sign,z+.028*sin(u*PI)-.04*(1-u),lerp(low,high,u),.002));
    }
    for(const z of spec.doors.slice(1)){
      const at=z-.16, y=top(at,1)[1]-.09;
      oval(group,trim,sidePoint(sign,at,y,.002),[.012,.023,.103]);
      oval(group,coupe?satin:enamel,sidePoint(sign,at,y+.006,.013),[.017,.016,.092]);
    }
    seam(group,trim,.0036,40,u=>top(lerp(front+.025,baseF+.13,u),sign*(.56+.16*u)));
    if(coupe){
      const port=(u,v)=>sidePoint(sign,.524+.315*u+.154*(v-.5),.57+.129*u+v*(.012+.126*u),.012);
      surface(group,trim,20,8,port);
      seam(group,enamel,.011,18,u=>port(u,1));
      seam(group,satin,.006,14,v=>port(.94,v));
      const crest=putBadge(group,k,sign*.963,.674,-.821,.106);
      crest.rotation.y=sign*PI/2;
    }
    if(rally){
      const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=384;
      const c=canvas.getContext('2d');
      const stripe=(color,x0,x1,shift)=>{
        c.fillStyle=color;c.beginPath();c.moveTo(x0,0);c.lineTo(x1,0);
        c.lineTo(x1+shift,384);c.lineTo(x0+shift,384);c.fill();
      };
      stripe('#102144',690,1400,-462);stripe('#ff5516',584,660,-462);stripe('#ff5516',985,1060,-462);
      c.fillStyle='#122036';c.fillRect(37,56,225,225);
      c.fillStyle='#ff6520';c.fillRect(37,56,225,46);
      if(sign===1){c.translate(299,0);c.scale(-1,1);}
      c.textAlign='center';c.fillStyle='#ffffff';c.font='bold 32px sans-serif';c.fillText('RALLY',150,91);
      c.font='italic 900 165px sans-serif';c.fillText(String(m.raceNumber).padStart(2,'0'),144,251);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      const graphic=new T.MeshStandardMaterial({map,alphaTest:.25,side:T.DoubleSide,roughness:.36});
      surface(group,graphic,64,18,(u,v)=>{
        const z=lerp(-.823,.815,u);
        return sidePoint(sign,z,lerp(.241,top(z,1)[1]-.011,v),.007);
      });
      box(.095,.081,1.73,navy,sign*.862,.221,0);
      seam(group,orange,.016,32,u=>sidePoint(sign,lerp(-.86,.86,u),.253,.041));
      // Two broad bonnet bands and separate louvres above each front wheel.
      for(const [mat,x,w] of [[navy,.291,.154],[orange,.452,.047]]){
        surface(group,mat,9,38,(u,v)=>{
          const p=top(lerp(front+.02,baseF+.03,v),sign*(x+w*u-.082*v));
          p[1]+=.006;return p;
        });
      }
      for(let n=0;n<5;n++)seam(group,trim,.014,12,u=>{
        const p=top(-1.5+n*.05,sign*(.43+.188*u));p[1]+=.013;return p;
      });
    }
    if(van)seam(group,trim,.014,36,u=>sidePoint(sign,.16+1.91*u,.928-.066*smoothstep(u,.1,.36),.005));
  }

  // The roof, windscreen and door windows share the same curved roof rail.
  const glass=m.glass.clone();
  Object.assign(glass,{transparent:false,opacity:1,roughness:.193,metalness:.38,envMapIntensity:.34,side:T.FrontSide});
  glass.color.setHex(0x112035);
  function pane(cols,rows,point,flip) {
    const mesh=surface(group,glass,cols,rows,point,flip);
    mesh.name='cockpit-glazing';
    mesh.castShadow=false;
  }
  function roofPoint(u,t){
    return [roofW*t*(1+.034*sin(u*PI)),roof-.035*(2*u-1)**2-.055*t**4,
      lerp(roofF,roofR,u)+(.094-.18*u)*t*t];
  }
  function glassBase(u){
    const z=lerp(baseF+.137,baseR-.13,u);
    return top(z,windowW/sample(stations,z)[1]);
  }
  const mix=(a,b,u)=>a.map((x,i)=>lerp(x,b[i],u));
  function sideWindow(sign,u,v){
    const a=glassBase(u);a[0]*=sign;
    const p=mix(a,roofPoint(u,sign),v);
    p[0]+=sign*.045*sin(PI*v);
    p[1]+=.087*sin(PI*u)*v*(1-v);
    return p;
  }
  function windshield(dir,t,v) {
    const z=dir<0?baseF+.137*t*t:baseR-.13*t*t;
    const p=mix(top(z,windowW*t/sample(stations,z)[1]),roofPoint(dir<0?0:1,t),v);
    p[0]+=.045*t*sin(PI*v);
    p[1]+=.062*(1-t*t)*sin(PI*v);
    p[2]+=dir*.052*(1-t*t)*sin(PI*v);
    return p;
  }
  // Seat the blades and their arms on the curved windshield.
  for(const sign of sides){
    function blade(u,arm){
      const p=windshield(-1,.42*sign+(u-.5)*(arm?.52:.79),arm?.045+u*.053:.095+.04*u);
      p[1]+=.009;p[2]-=.009;return p;
    }
    seam(group,trim,.009,22,t=>blade(t,false));
    seam(group,satin,.007,15,t=>blade(t,true));
    oval(group,trim,blade(0,true),[.019,.014,.019]);
    if(van){
      seam(group,satin,.024,26,u=>{
        const p=roofPoint(.06+.87*u,sign*.86);p[1]+=.085*sin(PI*u)**.32;return p;
      });
      for(const u of [.18,.68]){
        const p=roofPoint(u,sign*.86);
        oval(group,trim,[p[0],p[1]+.026,p[2]],[.042,.048,.125]);
      }
    }
    if(rally||coupe){
      for(let j=0;j<(rally?5:3);j++){
        const z=front+.42+j*.083;
        surface(group,trim,10,2,(u,v)=>{
          const p=top(z+v*.055,sign*(.21+.209*u));p[1]+=.009+.015*v;return p;
        });
        seam(group,satin,.005,12,u=>{
          const p=top(z+.055,sign*(.21+.209*u));p[1]+=.024;return p;
        });
      }
    }
    if(k==='golf'||sedan){
      const finish=sedan?chrome:new T.MeshStandardMaterial({color:0xbf1727});
      seam(group,finish,.009,32,u=>sidePoint(sign,lerp(-.93,.95,u),sill+.119,.018));
    }
  }
  if(sedan||k==='golf'){
    const p=roofPoint(.86,0);
    const fin=oval(group,enamel,[0,p[1]+.035,p[2]],[.048,.054,.123]);
    fin.rotation.x=.3;
    fin.name='Antenna';
  }
  surface(group,enamel,36,24,(u,v)=>roofPoint(v,2*u-1),true);
  for(const dir of sides){
    pane(32,18,(u,v)=>windshield(dir,u*2-1,v),dir<0);
    for(const v of [0,1])seam(group,trim,.012,32,u=>windshield(dir,2*u-1,v));
  }
  for(const sign of sides){
    const side=(u,v)=>sideWindow(sign,u,v);
    // Tail lamps wrap onto the rear quarter panels.
    const wrap=(u,v)=>{
      const z=rear-(1-u)*(coupe?.235:.335);
      const edge=top(z,1)[1];
      return sidePoint(sign,z,edge-.048-v*.089*(.12+.88*u),.004);
    };
    surface(group,lens,22,6,wrap);
    seam(group,red,.009,22,u=>wrap(u,.38));
    pane(40,16,side,sign>0);
    const backWidth=coupe?.32:sedan?.24:hatch?.18:.105;
    // Wide body-colour C-pillars wrap over the rear haunches.
    const rearEdge=v=>1-backWidth*(1-.22*sin(PI*v));
    surface(group,enamel,10,16,(u,v)=>{
      const p=side(lerp(rearEdge(v),1,u),v);p[0]+=sign*(.006+.014*sin(u*PI));return p;
    });
    for(const edge of [v=>.021+.012*(1-v),rearEdge]){
      seam(group,trim,.019,20,v=>side(edge(v),v));
    }
    seam(group,enamel,.032,22,v=>side(0,v));
    seam(group,enamel,.039,22,v=>side(1,v));
    seam(group,enamel,.027,30,u=>side(u,1));
    seam(group,sedan||van?chrome:trim,.012,36,u=>side(u,0));
    for(const pillar of spec.pillars.filter(f=>f<rearEdge(0)-.015)){
      surface(group,trim,3,14,(u,v)=>{
        const p=side(pillar+(u-.5)*.042,v);p[0]+=.009*sign;return p;
      });
    }
    const mirrorStart=group.children.length;
    const y=top(spec.mirror,1)[1]+.116;
    seam(group,trim,.028,10,t=>[sign*lerp(windowW-.014,windowW+.15,t),y-.102+.104*t,spec.mirror+.072*t]);
    const center=[sign*(windowW+.167),y,spec.mirror+.063];
    oval(group,trim,center,[.126,.064,.094]);
    oval(group,enamel,[center[0],y+.021,center[2]-.015],[.127,.054,.087]);
    oval(group,m.amber,[center[0]+sign*.021,y,center[2]-.096],[.079,.008,.011]);
    oval(group,chrome,[center[0],y,center[2]+.085],[.101,.045,.017]);
    for(const part of group.children.slice(mirrorStart))part.name='Side mirror';
    oval(group,trim,[sign*.37,roof-.32,.47],[.205,.31,.081]);
    oval(group,trim,[sign*.37,roof-.168,.5],[.133,.107,.075]);
  }
  if(coupe){
    const cover=new T.MeshPhysicalMaterial({color:0x10151c,roughness:.2,metalness:.48,clearcoat:1,side:T.DoubleSide});
    const coverPoint=(u,v)=>{
      const p=top(lerp(1.57,2.096,v),(u*2-1)*(.554-.105*v));p[1]+=.007;return p;
    };
    surface(group,cover,28,14,coverPoint);
    // Raised buttresses run from the roof edges to the engine deck.
    for(const sign of sides){
      const buttress=(u,v)=>{
        const root=windshield(1,sign*(.68+.32*v),1-u);
        const deck=top(lerp(1.6,2.094,u),sign*(.52+.27*v));
        const p=mix(root,deck,u**2);
        p[1]+=(.095+.075*sin(PI*v))*sin(u*PI);
        p[0]+=sign*.041*sin(PI*u);
        return p;
      };
      surface(group,enamel,42,16,buttress);
      for(const border of [0,1]){
        surface(group,border===1?enamel:trim,42,5,(u,v)=>{
          const p=buttress(u,border);
          const deckHeight=top(p[2],p[0]/sample(stations,p[2])[1])[1];
          p[1]=lerp(p[1],deckHeight-.006,v);
          return p;
        });
      }
      seam(group,trim,.006,30,u=>top(lerp(1.525,2.139,u),sign*(.59-.092*u)));
      for(let i=0;i<6;i++){
        seam(group,satin,.007,14,u=>coverPoint(.5+sign*(.2+.26*u),.15+i*.128));
      }
    }
    surface(group,enamel,14,22,(u,v)=>{
      const p=coverPoint(.5+(u-.5)*(.22-.11*v),v);
      p[1]+=.01+.018*sin(PI*u);
      return p;
    });
    seam(group,trim,.009,40,u=>top(2.163,1.6*u-.8));
    seam(group,red,.009,20,u=>top(2.18,.48*u-.24));
  }
  if(rally){
    // Roof scoop, antenna, double-plane spoiler and mud guards.
    oval(group,navy,[0,1.488,.061],[.239,.079,.36]);
    oval(group,trim,[0,1.51,-.211],[.167,.046,.072]);
    seam(group,trim,.008,9,t=>[0,1.46+.367*t,.58+.18*t]).name='Antenna';
    for(const sign of sides){
      box(.056,.271,.342,trim,sign*.588,1.427,1.511).rotation.x=.39;
      box(.038,.182,.467,navy,sign*.776,1.536,1.689);
      box(.04,.047,.462,orange,sign*.777,1.604,1.688);
    }
    box(1.562,.047,.34,navy,0,1.553,1.641).rotation.x=-.105;
    box(1.55,.036,.118,orange,0,1.602,1.843).rotation.x=-.25;
    box(.602,.036,.045,red,0,1.38,1.46);
    // Tailgate, belt line and lower bumper.
    box(1.37,.07,.082,trim,0,.259,1.977);
  }
  if(hatch||van){
    surface(group,enamel,30,8,(u,v)=>{
      const p=roofPoint(1,2*u-1);p[2]+=v*(van?.31:.39);p[1]-=.103*v*v;return p;
    });
    box(.52,.023,.03,red,0,roof-.12,roofR+(van?.28:.36));
  }
  // Conforming bumper skins, grilles, lamp recesses and their light guides.
  for(const dir of sides){
    const z=dir<0?front:rear,w=dir<0?fw:rw;
    const point=(x,y,depth=0)=>{
      const t=x/w, level=clamp((y-sill)/(top(z,1)[1]-.064-sill),0,1);
      const edge=sidePoint(1,z,y);
      const lower=(1-level)**3;
      const roll=.054*lower+.028*level**9;
      return [x+(edge[0]-w)*t**5,y,endZ(dir,t)+dir*(depth-roll*(1-t**6)-.052*lower*t**6)];
    };
    surface(group,enamel,80,18,(u,v)=>{
      const t=sin(PI*(u-.5));
      return point(t*w,lerp(floorAt(z),top(z,t)[1],v),-.014*sin(v*PI)**2);
    },dir<0);
    function strip(mat,knots,depth=.007) {
      const span=knots.at(-1)[0]-knots[0][0];
      const path=(u,v)=>{
        const [x,low,high]=sample(knots,knots[0][0]+span*u);
        return point(x,lerp(low,high,v),depth);
      };
      surface(group,mat,34,4,path,dir<0);
      return path;
    }
    const pair=(mat,rows,depth)=>sides.map(sign=>strip(mat,rows.map(([x,a,b])=>[x*sign,a,b]).sort((a,b)=>a[0]-b[0]),depth));
    const light=(data,tail=false)=>{
      const paths=pair(tail?lens:trim,data,.016);
      for(const path of paths){
        seam(group,tail?red:white,tail?.014:.01,23,t=>path(.045+t*.91,.72-.42*sin(t*PI)));
        if(tail)for(let j=0;j<7;j++){
          const p=path(.16+.106*j,.48);
          oval(group,red,[p[0],p[1],p[2]+.009],[.013,.012,.009]);
        }
        if(tail)seam(group,red,.007,18,t=>path(.32+t*.62,.78));
        else for(const u of [.43,.65]){
          const p=path(u,.51);p[2]-=.005;
          oval(group,chrome,p,[.038,.025,.011]);
          oval(group,white,[p[0],p[1],p[2]-.009],[.018,.014,.006]);
        }
      }
    };
    if(dir<0){
      strip(trim,[[-w*.99,sill-.01,sill+.035],[0,sill-.015,sill+.047],[w*.99,sill-.01,sill+.035]],.024);
      if(coupe){
        strip(trim,[[-.265,.237,.39],[0,.215,.381],[.265,.237,.39]]);
        pair(grille,[[.041,.238,.377],[.33,.237,.411],[.6,.237,.424],[.79,.252,.405],[.85,.309,.355]]);
        light([[.41,.471,.502],[.55,.466,.553],[.734,.477,.566],[.836,.49,.509]]);
        for(const sign of sides)seam(group,satin,.018,20,t=>point(sign*(.12+.7*t),.234+.048*t*t,.033));
      }else if(sedan){
        const shield=strip(grille,[[-.51,.655,.716],[-.434,.46,.728],[-.225,.393,.738],[0,.382,.742],[.225,.393,.738],[.434,.46,.728],[.51,.655,.716]]);
        seam(group,chrome,.021,42,t=>shield(t,0));
        seam(group,satin,.009,42,t=>shield(t,1));
        light([[.458,.623,.717],[.566,.616,.737],[.732,.666,.743],[.799,.685,.701]]);
        strip(trim,[[-.714,.244,.25],[-.41,.225,.31],[.41,.225,.31],[.714,.244,.25]]);
        const fins=pair(trim,[[.494,.31,.338],[.632,.309,.363],[.743,.303,.398],[.769,.318,.349]]);
        for(const fin of fins)seam(group,chrome,.007,18,t=>fin(t,.22));
        for(const sign of sides)seam(group,chrome,.011,20,u=>point(sign*(.47+.31*u),.64+.052*u,.026));
      }else if(rally){
        strip(grille,[[-.675,.289,.455],[-.49,.256,.573],[0,.253,.582],[.49,.256,.573],[.675,.289,.455]]);
        strip(trim,[[-.65,.624,.694],[0,.588,.696],[.65,.624,.694]]);
        light([[.31,.638,.695],[.516,.601,.722],[.733,.637,.742],[.814,.69,.723]]);
        pair(trim,[[.675,.303,.48],[.771,.311,.526],[.811,.341,.455]]);
        seam(group,orange,.024,40,u=>point(1.56*u-.78,.235,.027));
        for(const sign of sides){
          for(const x of [.143,.364]){
            const p=point(sign*x,.717,.047);
            oval(group,navy,p,[.116,.112,.101]);
            oval(group,chrome,[p[0],p[1],p[2]-.069],[.097,.095,.052]);
            oval(group,white,[p[0],p[1],p[2]-.101],[.078,.078,.029]);
          }
        }
      }else if(hatch){
        strip(grille,[[-.79,.318,.45],[-.683,.204,.516],[0,.198,.531],[.683,.204,.516],[.79,.318,.45]]);
        strip(trim,[[-.76,.6,.695],[0,.592,.699],[.76,.6,.695]]);
        light([[.321,.607,.695],[.466,.55,.699],[.657,.57,.705],[.807,.641,.678]]);
        for(const sign of sides)for(const [x,y] of [[0,0],[-1,-1],[-1,1],[1,-1],[1,1]])oval(group,white,point(sign*(.584+x*.053),.36+y*.053,.022),[.019,.019,.012]);
        const gtiStripe=new T.MeshStandardMaterial({color:0xde0e18,roughness:.36});
        seam(group,gtiStripe,.009,40,t=>point(1.56*t-.78,.699,.024));
        seam(group,white,.005,30,t=>point(.72*t-.36,.642,.024));
      }else{
        strip(grille,[[-.64,.68,.813],[-.43,.524,.808],[.43,.524,.808],[.64,.68,.813]]);
        strip(chrome,[[-.87,.748,.79],[0,.729,.808],[.87,.748,.79]],.019);
        light([[.5,.664,.74],[.68,.616,.77],[.864,.69,.78]]);
        strip(trim,[[-.64,.275,.34],[0,.268,.444],[.64,.275,.34]]);
        pair(trim,[[.674,.299,.44],[.83,.29,.514],[.879,.322,.461]]);
      }
      putBadge(group,k,0,coupe?.47:sedan?.599:hatch?.65:.722,z-.035,coupe?.076:.155,-1);
    }else{
      const height=coupe?.686:van?.899:sedan?.828:.819;
      if(coupe)strip(trim,[[-.879,.592,.709],[0,.566,.751],[.879,.592,.709]]);
      if(coupe){
        const lamps=pair(lens,[[.376,.669,.703],[.415,.632,.734],[.737,.634,.733],[.816,.675,.717]],.022);
        for(const path of lamps){
          for(const v of [.17,.83])seam(group,red,.009,20,t=>path(t,v));
          seam(group,red,.008,9,t=>path(.043,.14+.72*t));
        }
      }else if(sedan){
        light([[.255,.821,.855],[.496,.765,.884],[.68,.756,.894],[.811,.841,.891]],true);
        for(const sign of sides){
          const ring=new T.Mesh(new T.TorusGeometry(.057,.011,8,32),red);
          ring.position.set(...point(sign*.583,.819,.026));ring.scale.y=.82;group.add(ring);
        }
      }else{
        const lamps=pair(lens,[[.254,height-.077,height+.025],[.53,height-.083,height+.069],[w*.92,height-.047,height+.071],[w*.98,height-.025,height+.029]],.018);
        for(const path of lamps){
          for(const level of [.28,.76])seam(group,red,.011,26,t=>path(.02+t*.95,level));
          for(const u of [.44,.6,.76])seam(group,red,.008,8,t=>path(u+.05*t,.31+.44*t));
        }
      }
      if(!coupe){
        for(const sign of sides){
          seam(group,trim,.004,26,u=>point(sign*(.545+.1*u),lerp(.387,height+.051,u),.002));
          seam(group,red,.015,17,u=>point(sign*(.55+.18*u),.334+.023*u,.006));
        }
        seam(group,trim,.004,26,u=>point(1.09*u-.545,.387,.003));
      }
      if(sedan||van)seam(group,chrome,.014,34,u=>point(1.26*u-.63,height+.011,.022));
      const bottom=coupe?.348:van?.361:.264;
      strip(trim,[[-w*.96,sill,bottom-.068],[0,sill,bottom],[w*.96,sill,bottom-.068]]);
      putBadge(group,k,0,height,z+.031,.116);
      const plateY=coupe?.443:van?.584:.511;
      lettering(group,'OCTANE',.455,.114,plateY,z+.025,true);
      if(rally){
        strip(navy,[[-.835,.714,.897],[0,.716,.925],[.835,.714,.897]],.012);
        seam(group,orange,.013,38,u=>point(1.6*u-.8,.699,.024));
        lettering(group,'KESTREL   R5',.474,.082,.758,z+.04);
      }
      if(!coupe&&!rally)lettering(group,sedan?'MAZDA 6':hatch?'G T I':'ODYSSEY',.199,.048,.692,z+.017);
      for(const sign of sides){
        if(coupe){
          for(const n of [1,2,3]){
            const fin=box(.016,.126,.22,trim,sign*n*.163,.214,rear-.043);
            fin.rotation.x=-.19;
          }
          continue;
        }
        const x=sign*.621,y=.24;
        const p=point(x,y,.037);
        const pipe=new T.Mesh(new T.TorusGeometry(.052,.009,8,28),chrome);
        pipe.position.set(...p);group.add(pipe);
        const tube=new T.Mesh(new T.CylinderGeometry(.054,.054,.178,28,1,true),satin);
        tube.rotation.x=Math.PI/2;tube.position.set(x,y,p[2]-.089);group.add(tube);
        oval(group,trim,[x,y,p[2]-.006],[.05,.05,.006]);
      }
      if(coupe){
        // A single high, flattened outlet with a rolled rim and dark bore.
        const lip=(u,v)=>{
          const a=2*PI*u;
          const x=.128*Math.sign(cos(a))*abs(cos(a))**.67;
          const y=.051*Math.sign(sin(a))*abs(sin(a))**.69;
          return [x*(1+y*1.9),.574+y,rear-.068+.131*v];
        };
        surface(group,satin,52,3,lip);
        seam(group,chrome,.009,52,t=>lip(t,1),true);
        surface(group,trim,52,3,(u,v)=>mix([0,.574,rear+.028],lip(u,.81),v));
        pair(grille,[[.575,.326,.399],[.733,.318,.465],[.825,.361,.475],[.857,.405,.455]],.012);
      }
    }
  }
}
