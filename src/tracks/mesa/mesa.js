import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { bank, buildSurface, contactMap, stoneMaterial, texture } from './surface.js';
import { buildCliffs } from './cliffs.js';

// One irregular slab, turned and stretched differently in each rockfall.
function slab(){
  const geo=new T.IcosahedronGeometry(1,1);
  const p=geo.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.14*Math.sin(7*x+4*y)+.086*Math.cos(8*z-3*y);
    const h=Math.min(.63+x*.21,y*r);
    p.setXYZ(i,x*r+.19*y,h,z*r);
    const shade=T.MathUtils.clamp(.89+h*.72,.26,1.4);
    colors.push(shade,shade,shade);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

// Curved, fluted arms grow at staggered heights from the central stem.
function saguaro(){
  const p=[],index=[],colors=[];
  const ring=18;
  function stem(x,y,z,length,radius){
    const path=new T.CatmullRomCurve3([
      new T.Vector3(0,y,0),new T.Vector3(.76*x,y+.033,.76*z),
      new T.Vector3(x,y+.104,z),new T.Vector3(x,y+length,z)
    ]);
    const base=p.length/3;
    for(let j=0;j<=12;j++){
      const t=j===12 ? 1 : j===11 ? .986 : j*.095;
      const v=path.getPoint(t),axis=path.getTangent(t);
      const side=new T.Vector3(z,0,-x).normalize();
      const across=new T.Vector3().crossVectors(axis,side);
      const r=radius*.8*(.92+.13*Math.sin(t*Math.PI))*(j===12 ? 0 : j===11 ? .82 : 1);
      for(let i=0;i<ring;i++){
        const a=i/ring*2*Math.PI,rr=i%2?r:r*.88;
        const pt=v.clone().addScaledVector(side,Math.cos(a)*rr).addScaledVector(across,Math.sin(a)*rr);
        p.push(pt.x,pt.y,pt.z);
        const c=i%2 ? .97 : .48;
        colors.push(c,c,c*.86);
        if(j<12){
          const k=base+j*ring+i,b=base+j*ring+(i+1)%ring;
          index.push(k,b,k+ring,b,b+ring,k+ring);
        }
      }
    }
  }
  stem(.004,-.10,0,1.1,.049);
  stem(.14,.49,.06,.33,.031);
  stem(-.15,.29,-.05,.41,.035);
  stem(-.04,.38,.14,.21,.026);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(index);geo.computeVertexNormals();
  return geo;
}

function brushGeometry(slot){
  const p=[],uv=[],colors=[],index=[];
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,base=i*4;
    for(const h of [0,1])for(const side of [-1,1]){
      const x=side*.5;
      p.push(x*Math.cos(a)+.08*h*Math.sin(a),h-.16,x*Math.sin(a)-.08*h*Math.cos(a));
      uv.push((slot%2+.5+x*.99)*.5,(1-Math.floor(slot/2)+.01+h*.98)*.5);
      const c=h?2.5:.36;
      colors.push(c,c,c);
    }
    index.push(base,base+1,base+2,base+2,base+1,base+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  return geo;
}

// Cull whole instance batches. Small plants disappear first. Keep the
// large talus blocks visible in the middle distance and in aerial shots.
function batches(scene,geo,material,items,distance,shadow){
  const group=new T.Group();
  scatter(group,geo,material,items,shadow);
  for(const mesh of [...group.children]){
    mesh.computeBoundingSphere();
    const {center,radius}=mesh.boundingSphere;
    const lod=new T.LOD();
    lod.position.copy(center);
    mesh.position.copy(center).negate();
    lod.addLevel(mesh,0);
    lod.addLevel(new T.Group(),distance+radius,.08);
    scene.add(lod);
  }
}

function roadside(scene,track,width,low,rocks,shade,ground){
  const random=seeded(735);
  const plants=[[],[],[],[]],cacti=[];
  const palette=[0xd1bc8b,0xeac68c,0xb1b588,0x92934e,0xffdc98];
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    const next=(i+1)%track.N;
    function site(d,radius){
      const t=random(),offset=side*(width+d*16);
      const p=track.pos[i].clone().lerp(track.pos[next],t);
      p.addScaledVector(track.right[i],offset*(1-t)).addScaledVector(track.right[next],offset*t);
      p.y+=T.MathUtils.lerp(bank(track,i,d,side),bank(track,next,d,side),t);
      shade(offset,i+t,radius);
      return [p.x,p.y,p.z];
    }
    const patch=.5+.5*Math.sin(.31*i+side*7)*Math.sin(i*.078);
    for(let j=0;j<(low?6:17)+patch*(low?5:21);j++){
      const d=.029+.93*random()**1.62;
      const grass=random()<.54;
      const tall=d>.29&&random()<.09;
      const h=tall ? 1.2+random()*1.8 : grass ? .2+random()*.56 : .31+random()*.69;
      const type=grass&&!tall?3:Math.floor(random()*3);
      const color=tall?palette[3]:grass?palette[4]:palette[Math.floor(random()*3)];
      const w=h*(1.18+.79*random());
      plants[type].push([...site(d,w*.6),w,h,w,random()*6,color]);
    }
    if(random()<.077){
      const h=2.4+random()*3;
      cacti.push([...site(.27+.42*random(),.52),h,h,h,random()*6,random()>.5?0x647136:0x68774d]);
    }
    for(let j=0;j<(low?3:7);j++){
      const d=.05+random()*.84;
      const w=.12+random()**4*(d<.18 ? .55 : 1.84);
      rocks.push([...site(d,w*1.32),w,w*(.38+.63*random()),w*.86,random()*6,random()<.45?0xe9ad89:0xd8b69b]);
    }
  }
  // Broad, irregular patches across the flats beyond the ribbon.
  for(let i=0;i<track.N;i+=low?2:1){
    const p=track.pos[i].clone().addScaledVector(track.right[i],(i%4<2?-1:1)*(32+random()*58));
    for(let j=0;j<(low?6:18);j++){
      const x=p.x+random()*30-15,z=p.z+random()*30-15,h=.5+random()**2*2.3;
      if(track.farFromTrack(x,z,23))plants[1].push([x,ground(x,z),z,h*1.72,h,h*1.72,random()*6,palette[j%4]]);
    }
  }
  const brush=new T.MeshLambertMaterial({
    map:texture('brush'),alphaTest:.32,vertexColors:true,side:T.DoubleSide
  });
  // Treat both sides as a sunlit crown. The shadow map still shades
  // the lower leaves under the rocks and on the dark side of a canyon.
  brush.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(normal*.24+mat3(viewMatrix)*vec3(0.,1.,0.));
    `);
  };
  plants.forEach((items,i)=>batches(scene,brushGeometry(i),brush,items,i===3?75:180,!low&&i!==3));
  // The cactus has far more vertices than the crossed brush. Split the
  // route into short sections so a single plant cannot draw all of them.
  const cactus=saguaro(),skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
  for(let i=0;i<cacti.length;i+=8)batches(scene,cactus,skin,cacti.slice(i,i+8),205,!low);
  const stone=stoneMaterial('stone',0xffffff),geo=slab();
  batches(scene,geo,stone,rocks.filter(r=>r[3]<1),96,!low);
  batches(scene,geo,stone,rocks.filter(r=>r[3]>=1),380,!low);
}

export function buildMesa(scene,track,width,low){
  const rocks=[];
  const contact=contactMap(track,width);
  const ground=buildSurface(scene,track,width,contact.map);
  buildCliffs(scene,track,low,rocks);
  roadside(scene,track,width,low,rocks,contact.shade,ground);
}
