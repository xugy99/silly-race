import * as T from 'three';
import { seeded } from '../../shared/art.js';

const {smoothstep,lerp}=T.MathUtils;

// Centres, radii, elevation and (where present) the heading of a lakeside
// cabin. The gaps preserve a view of the sun from the first two spans.
const islands=[
  [-28,285,38,33,10],[62,347,19,17,5],[30,402,44,42,21],
  [143,217,31,29,9,-.98],[222,201,24,20,6],[298,231,51,42,15],
  [375,202,29,30,10,-.26],[404,92,14,18,5],
  [257,417,42,38,13],[360,379,27,23,7],[430,445,54,62,24],
  [491,324,43,29,10],[516,227,32,32,10],[567,162,20,24,6],
  [534,53,30,27,10,-1.06],[562,-13,18,19,5],[653,195,44,78,29]
];

export function rockyIslands(scene,{low,noise,rock,pine,stones,tufts}){
  const random=seeded(2910),cabins=[];
  const material=new T.MeshStandardMaterial({map:rock,vertexColors:true,roughness:.9,envMapIntensity:.55});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 shore;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      shore=position;`);
    shader.fragmentShader='varying vec3 shore;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      // Project onto all three axes so the exposed cliffs keep their grain.
      vec3 weights=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
      weights*=weights;weights/=max(.001,weights.x+weights.y+weights.z);
      vec3 p=shore*.115;
      vec3 stone=weights.x*texture2D(map,p.zy).rgb+weights.y*texture2D(map,p.xz).rgb+
        weights.z*texture2D(map,p.xy).rgb;
      float seam=sin(p.y*35.+5.*stone.r+sin(p.z)*2.4+p.x);
      diffuseColor.rgb*=stone*(.87+.13*seam)*mix(.39,1.,smoothstep(-1.1,.16,shore.y));`);
  };
  for(const [cx,cz,rx,rz,h,heading] of islands){
    const sx=Math.ceil(rx*(low?.73:1.6)),sz=Math.ceil(rz*(low?.73:1.6));
    const geo=new T.PlaneGeometry(rx*2.56,rz*2.56,sx,sz).rotateX(-Math.PI/2).translate(cx,0,cz);
    const pos=geo.attributes.position,colors=[];
    const home=heading!==undefined;
    const ax=cx+rx*.52*Math.sin(heading||0),az=cz+rz*.52*Math.cos(heading||0);
    function height(x,z){
      const radius=Math.hypot((x-cx)/rx,(z-cz)/rz);
      const broad=noise(x*.073,z*.073)-.5,fine=noise(x*.31,z*.31)-.5;
      const distance=radius+broad*.34+fine*.093;
      const ridge=smoothstep(1-distance,0,.83)*(.67+noise(x/19,z/16)*.53);
      const y=h*(ridge-.28*smoothstep(distance,.94,1.2))-.34+
        Math.sin(7.5*ridge)*.34+fine*1.8+1.15*broad;
      return home?lerp(h*.54,y,smoothstep(Math.hypot(x-ax,z-az),7,13)):y;
    }
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),z=pos.getZ(j),y=height(x,z);
      pos.setY(j,y);
      const moss=smoothstep(y,1,h*.58)*noise(x/4,z/5);
      const shade=.74+.69*noise(x*.23,z*.23);
      colors.push((1.12-.76*moss)*shade,(1.01-.33*moss)*shade,(.99-.82*moss)*shade);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const cliff=new T.Mesh(geo,material);
    cliff.receiveShadow=true;cliff.castShadow=true;
    scene.add(cliff);
    if(home)cabins.push({x:ax,y:h*.54,z:az,heading});
    for(let j=0;j<rx*rz*(low?.15:.36);j++){
      const angle=random()*Math.PI*2,r=Math.sqrt(random())*1.16;
      const x=cx+rx*Math.cos(angle)*r,z=cz+rz*Math.sin(angle)*r;
      const y=height(x,z);
      if(home&&Math.hypot(x-ax,z-az)<9)continue;
      if(y<1.5 || random()<.18){
        const b=.84+random()**2*4.6;
        stones.push([x,y-.33*b,z,b,b*(.51+random()*.35),b*.73,angle,random()>.48?0xa6a4a4:0x74716b]);
      }else if(random()<.42 && noise(x/11,z/11)>.27){
        const size=(4+random()**1.5*17)*(.59+.55*smoothstep(y,1,h*.74));
        pine(x,z,y-.32,size);
      }else if(!low){
        tufts.push([x,y-.2,z,1.8,1.26,1.8,angle,random()>.47?0xa89a57:0x656a32]);
      }
    }
  }
  return cabins;
}

// A small flock circles the bay. The body follows the tangent of the
// flight path, the wing tips trail the shoulders, and the birds glide
// between short bursts of flapping.
export function lakeBirds(scene){
  const geometry=new T.BufferGeometry(),vertices=[];
  const random=seeded(612);
  const birds=Array.from({length:11},(_,i)=>({
    phase:random()*6.28,distance:(i-5)*4.5,side:random()*15-7,
    height:26+random()*9,span:1.3+random()*.66
  }));
  for(const side of [-1,1]){
    const tip=[side,0,.2],front=[.5*side,.15,-.128],back=[.51*side,.14,.075];
    vertices.push(0,0,-.035,...front,...back, 0,0,-.035,...back,0,0,.21,...front,...tip,...back);
  }
  vertices.push(-.065,0,.14,0,0,-.28,.065,0,.14, -.065,0,.14,.065,0,.14,0,.01,.42);
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const flock=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({color:0x241e22,side:T.DoubleSide}),birds.length);
  const clock={value:0};
  flock.material.onBeforeCompile=shader=>{
    shader.uniforms.time=clock;
    shader.vertexShader='uniform float time;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float id=instanceMatrix[1].y*33.;
      float wing=abs(position.x);
      float beat=sin(time*13.+id-wing*.92)*smoothstep(.1,.74,sin(time*1.4+id));
      transformed.y+=wing*(.048+.46*beat);
      transformed.x*=1.-.115*beat*beat;`);
  };
  const pose=new T.Object3D();
  flock.boundingSphere=new T.Sphere(new T.Vector3(151,29,333),176);
  scene.add(flock);
  return time=>{
    clock.value=time;
    for(const [i,b] of birds.entries()){
      const a=time*.085+b.distance/100-.67;
      pose.position.set(151+(119+b.side)*Math.sin(a),b.height+2.4*Math.sin(time*.47+b.phase),333+(94+b.side)*Math.cos(a));
      pose.rotation.set(.025*Math.sin(b.phase+time),Math.atan2(-119*Math.cos(a),94*Math.sin(a)),.19+.12*Math.sin(time+b.phase),'YXZ');
      pose.scale.setScalar(b.span*.5);
      pose.updateMatrix();flock.setMatrixAt(i,pose.matrix);
    }
    flock.instanceMatrix.needsUpdate=true;
  };
}
