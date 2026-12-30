import {BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LatheGeometry, Mesh,
  MeshStandardMaterial, Matrix4, Vector2, Vector3} from '../../three.module.js';

// All distances are local metres. The imported rig stays in charge of wheel
// centres, steering, spin and suspension. Only the Web display skin changes.
const styles = {
  // Tail plane, shell, trim and wing centre height.
  comet: [1.30,0xe9122c,0xffbd12,1.015],
  manta: [1.42,0x163bdd,0x20eaff,0],
  rose:  [1.48,0xff348d,0xffd447,1.08],
  ember: [1.49,0xfff8ed,0xff7015,1.11],
  abyss: [1.51,0x218953,0xb643fc,0],
  star:  [1.51,0xf4f7ff,0x14dfec,1.08],
};

function ease(x) {
  x = Math.max(0,Math.min(1,x));
  return x*x*(3-2*x);
}

// A continuous bend across every painted panel, seam and decal. The source
// has X forward, Y up, Z across. Pull the skirts in behind the rear axle,
// turning the long covered wheel pods into shorter, swept wheel arches.
function shapeBody(body, axle, end, wing, install) {
  body.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.pigSteeringLimb) return;
    const g = mesh.geometry;
    const p = g.attributes.position.clone();
    for (let i=0; i<p.count; i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), side=Math.abs(z);
      const aft = ease((-x-.18)/.67);
      const pod = ease((side-.39)/.30)*(1-ease((y-.84)/.16));
      const rear = aft*pod;
      const bubble = ease((y-.54)/.44)*(1-ease((Math.abs(x)-.43)/.45));
      const nose = ease((x-.44)/.82);
      const swept = Math.max(0,-x-axle+.36);
      // Nest the original tail detail behind the new light panel.
      const fold = Math.max(0,-x-.64);
      const tx = x + rear*swept*.82 + (1-rear)*fold*.57;
      const ty = y + .126*bubble + .095*nose*ease(y/.45);
      const tz = z*(1-.29*rear-.074*nose*pod+.20*bubble);
      if (wing && x<-.97 && y>.9) {
        const u=z*.74;
        p.setXYZ(i,-end+.17+.105*u*u+.12*(x+1.4),wing+.055*u*u+.075*(y-1.07),u);
      } else {
        p.setXYZ(i,tx,ty,tz);
      }
    }
    install(mesh,p);
  });
}

// A rounded shoulder on both sides of the original rim. Leave a pair of
// shallow tread channels wide enough to read from the chase camera.
function tireSkin(spinner, half, low) {
  const radius=spinner.userData.radius;
  const profile = low ? [[.62,-.84],[.83,-1],[.96,-.91],[1,-.64],
    [1,.64],[.96,.91],[.83,1],[.62,.84]] : [[.62,-.84],[.74,-.98],[.85,-1],[.94,-.955],[.985,-.82],[1,-.62],
    [1,-.39],[.973,-.35],[1,-.31],[1,.31],[.973,.35],[1,.39],[1,.62],
    [.985,.82],[.94,.955],[.85,1],[.74,.98],[.62,.84]];
  for (const part of spinner.children) {
    if (!part.name.startsWith('Export_Wheel')) continue;
    // The wheel nodes are rotated 90 degrees about Y. Z is the axle.
    part.scale.z *= half/.12;
    part.traverse(m => {
      if (m.material?.name !== 'Rubber') return;
      const curve=profile.map(([r,z])=>new Vector2(radius*r,.12*z));
      m.geometry = new LatheGeometry(curve, low ? 20 : 48).rotateX(Math.PI/2);
    });
  }
}

// Loft a rounded rectangle through a stack of bevel rings. Bake all the
// coloured parts into one batch so a wing tip costs no extra draw call.
class Mould {
  constructor(low=false) { this.low=low; }

  vertices = [];
  colors = [];
  triangles = [];

  add(color, width, height, depth, radius, place) {
    const col = new Color(color);
    const bevel = Math.min(radius*.56,depth*.45);
    const start=this.vertices.length/3;
    // Midpoints let a panel bow across the car. Centre fans avoid a
    // diagonal crease across curved end caps.
    const steps=this.low?3:5;
    const n=4*steps;
    let row=0;
    const rings=this.low ? [[-depth/2,bevel],[-depth/2+bevel,0],
      [depth/2-bevel,0],[depth/2,bevel]] :
      [[-depth/2,bevel],[-depth/2+bevel*.29,bevel*.29],
      [-depth/2+bevel,0],[depth/2-bevel,0],[depth/2-bevel*.29,bevel*.29],[depth/2,bevel]];
    for (const [z,inset] of rings) {
      for(let i=0; i<n; i++) {
        const corner=Math.floor(i/steps);
        const a=(corner+(i%steps)/(steps-2))*Math.PI/2;
        let x=(width/2-radius)*(corner===0||corner===3?1:-1)+(radius-inset)*Math.cos(a);
        let y=(height/2-radius)*(corner<2?1:-1)+(radius-inset)*Math.sin(a);
        if (i%steps===steps-1) {
          x=[0,-1,0,1][corner]*(width/2-inset);
          y=[1,0,-1,0][corner]*(height/2-inset);
        }
        this.vertices.push(...place(x,y,z));
        this.colors.push(col.r,col.g,col.b);
        const k=start+row*n+i, next=start+row*n+(i+1)%n;
        if (row) this.triangles.push(k-n,next-n,k, next-n,next,k);
      }
      row++;
    }
    for (const front of [true,false]) {
      const centre=this.vertices.length/3;
      this.vertices.push(...place(0,0,front?-depth/2:depth/2));
      this.colors.push(col.r,col.g,col.b);
      const ring=start+(front?0:(rings.length-1)*n);
      for(let i=0;i<n;i++){
        const a=ring+i,b=ring+(i+1)%n;
        this.triangles.push(centre,front?b:a,front?a:b);
      }
    }
  }

  mount(parent,name) {
    const g = new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.vertices,3));
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3));
    g.setIndex(this.triangles);
    g.computeVertexNormals();
    const mat = new MeshStandardMaterial({name,vertexColors:true});
    const mesh = new Mesh(g,mat);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mat;
  }
}

function rearBody(car, style) {
  const [end,paint,trim,wing]=style;
  const low=car.group.userData.lod==='rival';
  const body=new Mould(low), lamps=new Mould(low);
  const dark=0x201931;
  const rose=car.kind==='rose', abyss=car.kind==='abyss', star=car.kind==='star';
  const manta=car.kind==='manta', ember=car.kind==='ember';
  const slope=rose?-.085:abyss?.21:star?.135:.052;
  const band=star?0x057b9b:trim;
  // Blend the deck into the centre spine with a tucked lower valance.
  body.add(paint,1.385,.57,.74,.17,(x,y,z)=>
    [x*(.96+.21*y),.465+y-.10*x*x-.145*z,end-.37+z-.16*x*x]);
  body.add(dark,1.22,.20,.16,.08,(x,y,z)=>[x,.228+y,end-.077+z-.15*x*x]);
  for (const sign of [-1,1]) {
    const lamp=(advance)=>(x,y,z)=>{
      const side=.37+sign*x+.40*y;
      return [x+sign*(.37+.40*y),.49+y+slope*side,end+advance+z-.16*side*side];
    };
    if (abyss || star) {
      // Three claw slashes for Abyss and a pair of slim jets for Star.
      body.add(dark,.52,.16,.054,.057,lamp(.022));
      const count=abyss?3:2;
      for(let i=0;i<count;i++){
        const offset=(i-(count-1)/2)*.45/count;
        lamps.add(0xff4321,.38/count,.097,.024,.029,(x,y,z)=>
          lamp(.059)(x+offset+sign*y*.32,y,z));
      }
    } else if (rose) {
      for (const offset of [-.105,.105]) {
        const bulb=(d)=>(x,y,z)=>lamp(d)(x+offset,y,z);
        body.add(0x891139,.208,.208,.056,.103,bulb(.019));
        lamps.add(0xff1c47,.176,.176,.031,.086,bulb(.046));
        lamps.add(0xffcf6c,.102,.102,.019,.05,bulb(.064));
      }
    } else {
      body.add(0x6e1226,.518,.151,.055,.056,lamp(.018));
      lamps.add(0xfc1626,.478,.114,.032,.044,lamp(.046));
      lamps.add(0xffed83,.396,.048,.018,.021,lamp(.066));
    }
    const vent=(advance)=>(x,y,z)=>[sign*.386+x*(1-1.24*y),.234+y,end+advance+z-.15*(sign*.386+x)**2];
    if (ember || rose || manta) {
      body.add(trim,.198,.198,.071,.096,vent(.02));
      body.add(dark,.15,.15,.034,.074,vent(.051));
    } else {
      body.add(trim,.342,.159,.052,.053,vent(.016));
      body.add(dark,.287,.118,.023,.04,vent(.041));
    }
  }
  // Raised team crest and a stripe that follows the sloping deck.
  const crest=(c,x,y,w,h,d)=>body.add(c,w,h,.024,.46*Math.min(w,h),
    (u,v,z)=>[x+u,.475+y+v,end+d+z]);
  crest(dark,0,0,.202,.197,.015);
  crest(trim,0,-.027,.096,.071,.033);
  for(const sign of [-1,1]){
    crest(trim,.026*sign,.037,.038,.052,.033);
    crest(trim,.063*sign,.014,.032,.044,.033);
  }
  if (manta || star) {
    for (const sign of [-1,1]) body.add(band,.061,.019,.642,.009,
      (x,y,z)=>[x+sign*(.19-.33*z),.749+y-.135*z,end-.37+z]);
  } else if (!abyss) {
    body.add(band,ember?.215:.089,.02,.67,.009,(x,y,z)=>[x,.754+y-.145*z,end-.367+z]);
  }
  if (wing) {
    const blade=rose?0x23c9ed:star?trim:ember?dark:paint;
    body.add(blade,1.60,.118,.347,.057,(x,y,z)=>[x,wing+y+.055*x*x+.11*z,end-.17+z-.105*x*x]);
    body.add(band,.143,.017,.276,.008,(x,y,z)=>[x,wing+.059+y+.11*z,end-.17+z]);
    for (const sign of [-1,1]) {
      body.add(star?0xf8f8ff:trim,.112,ember?.25:.198,.383,.05,(x,y,z)=>
        [sign*.77+x+.24*y*sign,wing+.05+y+.20*z,end-.226+z]);
      body.add(band,.103,.412,.199,.047,(x,y,z)=>
        [sign*(.369+.32*y)+x,wing-.213+y,end-.21+z+.20*y]);
    }
  }
  body.mount(car.chassis,'Moulded deck');
  const light=lamps.mount(car.chassis,'Inset light bars');
  const original=car.setBrakeLights;
  let braking;
  car.setBrakeLights=on=>{
    original?.(on);
    if (braking===on) return;
    braking=on;
    light.emissive.setHex(on?0xff902b:0x980402);
  };
  car.setBrakeLights(false);
}

export function sculptVehicle(car) {
  const style=styles[car.kind];
  if (!car.chassis) return;
  // Copy only positions. All original normals, indices and UVs stay
  // attached to their authored vertices. Keep the original position data
  // for the player so first person still sees the fitted instrument rig.
  const views=[];
  function install(mesh,position) {
    const source=mesh.geometry;
    const skin=new BufferGeometry();
    skin.index=source.index;
    skin.attributes={...source.attributes,position};
    skin.groups=source.groups;
    skin.drawRange=source.drawRange;
    mesh.geometry=skin;
    if (car.group.userData.player) {
      const original=source.attributes.position;
      const outside=position.array;
      const inside=original.isInterleavedBufferAttribute ? original.clone().array : original.array;
      skin.computeBoundingSphere();
      if (!source.boundingSphere) source.computeBoundingSphere();
      skin.boundingSphere.union(source.boundingSphere);
      views.push(on=>{
        position.array=on ? inside : outside;
        position.needsUpdate=true;
      });
    }
  }
  if (car.kind==='polo2009' || car.kind==='mazda6') roadBody(car,install);
  else if (style) racerBody(car,style,install);
  return on=>{for(const update of views) update(on);};
}

function racerBody(car,style,install) {
  const body=car.chassis.getObjectByName('Export_Body');
  if (!body) return;
  shapeBody(body,car.v.wheelRZ,style[0],style[3],install);
  for (const w of car.spinners) {
    const half = Math.min(car.v.width/2-Math.abs(w.parent.position.x),w.userData.front?.154:.211);
    tireSkin(w,half,car.group.userData.lod==='rival');
    const pad=car.pads.find(p=>p.parent===w.parent);
    if(pad){
      pad.position.y=.017-w.parent.position.y;
      pad.scale.set(1.64,1.50,1);
      pad.material.polygonOffset=true;
      pad.material.polygonOffsetFactor=-2;
    }
  }
  rearBody(car,style);
}
// Keep the sedan boot and hatch distinct. Work in chassis space so the
// reversed Polo shell and the separate Mazda badges follow the same bend.
function roadBody(car,install) {
  const polo=car.kind==='polo2009';
  const shell=car.chassis;
  const v=new Vector3();
  shell.updateWorldMatrix(true,true);
  const local=shell.matrixWorld.clone().invert();
  const interior=new Set();
  for(const part of car.interior) part.traverse(n=>interior.add(n));
  shell.traverse(m=>{
    if (interior.has(m)) return;
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const toBody=new Matrix4().multiplyMatrices(local,m.matrixWorld);
    const fromBody=toBody.clone().invert();
    const g=m.geometry;
    const p=g.attributes.position;
    let out;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(toBody);
      const {x,y,z}=v;
      const side=Math.abs(x);
      if (side<.50 && Math.abs(z)<1.46 && y<1.33) continue;
      // Round the roof corners, draw in the waist and give each wheel
      // its own full, raised shoulder. Stay inside the mirror envelope.
      const roof=ease((y-.91)/.45);
      const corner=ease((side-.34)/.46);
      const shoulder=ease((side-.56)/.22)*(1-ease((side-.82)/.14));
      const wheelZ=z>0?car.v.wheelRZ:car.v.wheelFZ;
      const arch=ease(1-Math.abs(z-wheelZ)/.70);
      const waist=ease((y-.25)/.41)*(1-ease((y-.69)/.38));
      v.x=x*(1+shoulder*waist*(.105*arch-.043)-roof*corner*.115);
      v.y=y+.012*arch*waist*corner-.082*roof*corner;
      v.z=z*(1-.027*corner*ease((Math.abs(z)-1.36)/.68));
      v.applyMatrix4(fromBody);
      out ??= p.clone();
      out.setXYZ(i,v.x,v.y,v.z);
    }
    if(out) install(m,out);
  });

  const kit=new Mould();
  const silver=0xc5cfeb, slate=0x22203d, blue=polo?0x266bdd:0x16afcc;
  const end=polo?1.89:2.26;
  const lip=polo?1.59:2.12;
  const height=polo?1.39:1.16;
  const w=polo?1.235:1.49;
  const blade=(x,y,z)=>[x,height+y-.10*x*x+.115*z,lip+z-.18*x*x];
  kit.add(silver,w,.102,.29,.05,blade);
  kit.add(slate,w-.035,.048,.218,.022,(x,y,z)=>blade(x,y-.054,z+.022));
  for(const side of [-1,1]){
    kit.add(blue,.067,.118,.30,.032,(x,y,z)=>blade(x+side*(w/2-.048),y,z));
    if(!polo)kit.add(slate,.08,.147,.14,.037,(x,y,z)=>blade(x+side*.46,y-.087,z));
    kit.add(slate,.09,.128,polo?1.66:1.79,.042,(x,y,z)=>
      [x+side*(polo?.779:.824),y+.211+.04*z*z,z-.045]);
    kit.add(blue,.045,.055,polo?1.62:1.74,.021,(x,y,z)=>
      [x+side*(polo?.81:.856),y+.207+.044*z*z,z-.05]);
  }
  // One continuous curved chin, tucked into the bumper at both ends.
  const nose=polo ? -1.907 : -2.241;
  kit.add(slate,1.484,.094,.245,.046,(x,y,z)=>
    [x,y+.23+.045*x*x,nose+z+.46*x*x]);
  kit.add(blue,1.466,.039,.255,.019,(x,y,z)=>
    [x,y+.198+.045*x*x,nose+z+.46*x*x]);
  kit.add(slate,1.33,.17,.18,.071,(x,y,z)=>[x,y+.263+.12*x*x,end-.035+z-.30*x*x]);
  kit.add(blue,1.23,.046,.13,.021,(x,y,z)=>[x,y+.231+.06*x*x,end-.004+z-.22*x*x]);
  kit.mount(shell,'Road trim');

  // Recessed coloured rim bead. Follow the existing wheel through every
  // steering angle and LOD without replacing the manufacturer's spokes.
  for(const wheel of car.spinners){
    const r=wheel.userData.radius;
    const edge=polo?.098:.105;
    const profile=[[.65,edge-.013],[.65,edge+.006],[.68,edge+.013],
      [.73,edge+.009],[.75,edge-.003],[.75,edge-.014]];
    const points=profile.map(([scale,x])=>new Vector2(scale*r,x));
    const geometry=new LatheGeometry(points,36).rotateZ(-Math.sign(wheel.parent.position.x)*Math.PI/2);
    const bead=new Mesh(geometry,new MeshStandardMaterial({name:'Road trim',color:blue,side:DoubleSide}));
    bead.name='Rim bead';
    wheel.add(bead);
  }
}
