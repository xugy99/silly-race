import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { noise } from '../../shared/terrain-noise.js';
import { timberCabins } from '../structures.js';
import { bridge, liftSites, at } from './sites.js';

const {lerp,smoothstep}=T.MathUtils;
const powder=new T.Color(0xe2edf4);
const ice=new T.Color(0x80adbd);

// Two ridgelines outside the racing valley. The snow settles on shelves,
// leaving the steepest faces bare. Distant peaks need less haze than trees.
function peaks(scene,low,conditions,rock){
  const night=conditions.time==='night',rain=conditions.weather==='rain';
  for(const layer of [0,1]){
    const slices=low?440:896,rows=low?28:62;
    const geo=new T.PlaneGeometry(1,1,slices,rows);
    const {position,uv}=geo.attributes;
    for(let u=0;u<=slices;u++)for(let v=0;v<=rows;v++){
      const angle=u/slices*2*Math.PI,r=1060+layer*588+v/rows*1230;
      const x=Math.sin(angle)*r,z=Math.cos(angle)*r;
      let ridge=0;
      for(let s=593;s>6;s*=.49){
        const q=2*noise(33+x/s,70+z/s)-1;
        ridge+=s*(1-Math.abs(q))**1.8;
      }
      const jag=1-Math.abs(Math.sin(angle*7+layer+noise(x/310,z/310)*1.6));
      const size=layer?1.04:.53;
      const height=(165+165*jag+ridge*.65)*size;
      const k=v*(slices+1)+u;
      position.setXYZ(k,x+220,-48+height*smoothstep(v/rows,0,.79),z-470);
      uv.setXY(k,(x+z)/121,height/80+v*.04);
    }
    geo.computeVertexNormals();
    const colors=[],normal=geo.attributes.normal;
    for(let k=0;k<position.count;k++){
      const y=position.getY(k);
      const n=noise(position.getX(k)/38,position.getZ(k)/38);
      const white=smoothstep(Math.abs(normal.getY(k))*.63+y*.00026+n*.19,.52,.84);
      const tint=new T.Color(0x384967).lerp(powder,white).multiplyScalar(.68+.46*n);
      colors.push(...tint);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const mat=new T.MeshLambertMaterial({map:rock,side:T.DoubleSide,vertexColors:true,fog:false});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.mist={value:scene.fog.color};
      shader.uniforms.air={value:rain?.84:night?.58:layer?.41:.24};
      shader.fragmentShader='uniform vec3 mist;uniform float air;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>', 'diffuseColor.rgb*=.69+texture2D(map,vMapUv).rgb*1.52;'
      ).replace('#include <opaque_fragment>',`
        float fog=1.-(1.-air)*smoothstep(16.,460.,vWorldY);
        outgoingLight=mix(outgoingLight,mist,fog);
        #include <opaque_fragment>`);
      shader.vertexShader='varying float vWorldY;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vWorldY=position.y;');
      shader.fragmentShader='varying float vWorldY;\n'+shader.fragmentShader;
    };
    scene.add(new T.Mesh(geo,mat));
  }
}

function alpineHomes(track){
  const homes=[];
  for(const [start,count,side] of [[1886,14,1],[1892,12,-1],[26,4,-1],[1722,4,1],[1784,3,-1],[707,3,1],[1195,3,-1]]){
    for(let j=0;j<count;j++){
      const i=(start+j*4)%track.N;
      const p=at(track,i,side*(17+2*Math.sin(i*26)),.3);
      homes.push({x:p.x,y:p.y,z:p.z,heading:track.yaw[i]-side*Math.PI/2+.12*Math.cos(j)});
    }
  }
  return homes;
}

// Stamp the route into the valley. Sample this same mesh for tree roots,
// boulders, the bases of the lift towers and the timber houses.
export function valley(scene,track,low,conditions,parts,texture){
  const rock=texture('lakeside/rock.jpg');
  peaks(scene,low,conditions,rock);
  const homes=alpineHomes(track);
  const span=2400,step=low?8:5,N=span/step;
  const geo=new T.PlaneGeometry(span,span,N,N).rotateX(-Math.PI/2).translate(220,0,-470);
  const {position,uv}=geo.attributes;
  const distance=new Float32Array(position.count).fill(120);
  const pavement=new Float32Array(position.count),roadIndex=new Uint16Array(position.count);
  const radius=Math.ceil(120/step);
  for(const [i,p] of track.pos.entries()){
    const a=Math.round((p.x+980)/step),b=Math.round((p.z+1670)/step);
    for(let v=b-radius;v<=b+radius;v++)for(let u=a-radius;u<=a+radius;u++){
      const j=u+(N+1)*v,x=position.getX(j)-p.x,z=position.getZ(j)-p.z;
      const d=Math.sqrt(x*x+z*z);
      if(d<distance[j]){
        distance[j]=d;
        pavement[j]=p.y;
        roadIndex[j]=i;
      }
    }
  }
  const colors=[];
  for(let j=0;j<position.count;j++){
    const x=position.getX(j),z=position.getZ(j),d=distance[j],i=roadIndex[j];
    const base=6+142*smoothstep(-z,90,1240);
    const rockiness=Math.abs(2*noise(x/39,z/35)-1);
    const hills=96*noise(x/220,z/270)**2+12*rockiness+5*noise(x/18,z/15);
    const cove=Math.hypot((x-557)/282,(z+93)/222)+.14*noise(x/41,z/35);
    let y=lerp(-14,base+hills-22,smoothstep(cove,.89,1.25));
    if(d<120){
      const overpass=i>=bridge[0] && i<=bridge[1];
      const pad=i<63||i>1860?32:14;
      const bench=pavement[j];
      // Cut a steep rock face on the uphill side of the high road.
      const cliff=i>365&&i<622 || i>880&&i<1235;
      const cut=cliff&&track.pos[i].z>z;
      const slope=cut?smoothstep(d,10,40)*(24+10*rockiness):0;
      const bridgeFade=Math.min(i-bridge[0],bridge[1]-i);
      const bank=bench-(low?.96:.58)+slope;
      y=lerp(bank,y,Math.max(smoothstep(d,pad,cut?70:86),overpass?smoothstep(bridgeFade,0,9):0));
      if(d<12)y=Math.min(y,bench-(low?.92:.55));
    }
    for(const home of homes){
      const r=(x-home.x)**2+(z-home.z)**2;
      if(r<196 && d>10)y=lerp(y,home.y-.13,1-smoothstep(r,55,196));
    }
    position.setY(j,y);uv.setXY(j,x/24,z/24);
    const shade=.8+noise(x/13,z/18)*.21;
    colors.push(shade*.86,shade*.96,shade);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const material=new T.MeshStandardMaterial({map:rock,vertexColors:true,envMapIntensity:.28,roughness:.92});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 alpinePos;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nalpinePos=position;');
    shader.fragmentShader='varying vec3 alpinePos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 n=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
      vec3 p=alpinePos*.087;
      vec3 stone=texture2D(map,vec2(p.x+p.z,p.y)).rgb;
      float ridge=texture2D(map,p.xz*.19).r;
      float snow=smoothstep(.61,.83,n.y+.27*ridge);
      diffuseColor.rgb*=mix(stone*vec3(.68,.74,.82),vec3(.69+ridge*.72),snow);`);
  };
  const land=new T.Mesh(geo,material);land.receiveShadow=true;scene.add(land);
  const iceMap=texture('concrete-diff.jpg');iceMap.repeat.set(9,7);
  const lake=new T.Mesh(new T.PlaneGeometry(640,520).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({map:iceMap,color:ice,roughness:.22,envMapIntensity:.86}));
  lake.position.set(557,.9,-93);scene.add(lake);
  function sample(x,z){
    const u=(x+980)/step,v=(z+1670)/step;
    const k=Math.floor(u)+(N+1)*Math.floor(v),a=u%1,b=v%1;
    const y=a+b<1?position.getY(k)*(1-a-b)+position.getY(k+1)*a+position.getY(k+N+1)*b:
      position.getY(k+N+2)*(a+b-1)+position.getY(k+1)*(1-b)+position.getY(k+N+1)*(1-a);
    return {y,d:distance[k],i:roadIndex[k]};
  }
  timberCabins(homes,parts,true);
  winterForest(scene,track,low,sample,homes,rock,texture);
  return { sample, terrainGrid:{ positions:position.array, columns:N+1, rows:N+1, spacing:step, minX:-980, minZ:-1670 } };
}

function winterForest(scene,track,low,sample,homes,rock,texture){
  const rng=seeded(3754),trees=[[],[],[]],stones=[],brush=[];
  const clearings=liftSites.map(i=>track.pos[i]);
  const canPlant=(x,z,r)=>!homes.some(h=>(x-h.x)**2+(z-h.z)**2<(8+r)**2)
    && !clearings.some(p=>(x-p.x)**2+(z-p.z)**2<(25+r)**2);
  function pine(x,z,y,h,kind){
    const w=h*(kind===2?.39:.56)*(.82+rng()*.32);
    if(!canPlant(x,z,w*.43))return;
    const angle=rng()*Math.PI,shade=.65+.48*rng();
    for(const a of [angle,angle+Math.PI/2])trees[kind].push([x,y+h*.455,z,w,h,1,a,new T.Color(shade,shade,shade)]);
  }
  for(let j=0;j<(low?14200:31600);j++){
    const x=rng()*1890-735,z=rng()*2000-1470;
    const {y,d}=sample(x,z);
    if(y<2||d<24||y>172||noise(x/78,z/86)<.38||Math.abs(x)<21&&Math.abs(z)<204)continue;
    pine(x,z,y,8+17*rng(),j%3);
  }
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    if(i>bridge[0]-3&&i<bridge[1]+3 || i<48||i>1873)continue;
    const high=i>630&&i<893;
    const woods=i<240||i>1540||i>1195&&i<1357;
    const outside=side===Math.sign(track.kSmooth[i]);
    for(let j=0;j<(low?3:7);j++){
      const off=j===0?8.4+rng()*4:10+rng()*41;
      const p=at(track,i,off*side,0,(rng()-.5)*track.ds);
      const {x,z}=p,{y,d}=sample(x,z);
      if(y<1.1||d<6||!canPlant(x,z,1))continue;
      if(j===0||!woods&&rng()>.42){
        const size=j===0?.28+rng()*.98:1.25+rng()**2*5;
        if(!track.farFromTrack(x,z,6.6+size*1.36))continue;
        if(j===0 && rng()<.55)brush.push([x,y-.05,z,1,.45+rng(),1,rng()*6.28,0x7d6c59]);
        else stones.push([x,y-.34*size,z,size,size*(.56+rng()*.72),size*.87,rng()*6.28]);
      }else if((woods||!outside)&&(!high||rng()<.085)){
        const h=off<14?2+6*rng():6+15*rng();
        if(track.farFromTrack(x,z,6.6+.35*h))pine(x,z,y,h,j%3);
      }
    }
  }
  for(const [j,batch] of trees.entries()){
    const map=texture('lakeside/'+(j===2?'pine2':'fir'+j)+'.webp');
    map.wrapS=map.wrapT=T.ClampToEdgeWrapping;map.anisotropy=2;
    const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.34,shadowSide:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float cover=texture2D(map,vMapUv+vec2(0.,.012)).a;
        float tip=smoothstep(.09,.42,vMapUv.y);
        float frost=smoothstep(.024,.134,diffuseColor.g+.072*tip-.072*cover);
        outgoingLight+=vec3(.29,.46,.63)*diffuseColor.rgb;
        vec3 light=outgoingLight/max(vec3(.016),diffuseColor.rgb);
        outgoingLight=mix(outgoingLight,vec3(.46,.59,.68)*light,frost*.86*tip);
        #include <opaque_fragment>`);
    };
    scatter(scene,new T.PlaneGeometry(),mat,batch,!low);
  }
  const stone=new T.IcosahedronGeometry(1,low?2:3);
  const v=stone.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),z=v.getZ(i),y=v.getY(i),s=.82+.32*noise(x*3+y,z*3);
    v.setXYZ(i,x*s,y*s+.16*x,z*s);
  }
  // Soften the seams of the cut stone while keeping the fractured sides.
  stone.computeVertexNormals();
  const normals=stone.attributes.normal;
  for(let i=0;i<v.count;i++){
    const n=new T.Vector3().fromBufferAttribute(normals,i);
    n.lerp(new T.Vector3().fromBufferAttribute(v,i).normalize(),.64).normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  const stoneMat=new T.MeshStandardMaterial({map:rock,roughness:.92,envMapIntensity:.33});
  stoneMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float up=inverseTransformDirection(normalize(vNormal),viewMatrix).y;
      vec3 shale=texture2D(map,vMapUv*2.7).rgb;
      diffuseColor.rgb*=mix(shale*.73,vec3(.67,.78,.89)+.42*shale,smoothstep(.32,.65,up+shale.r*.42));`);
  };
  scatter(scene,stone,stoneMat,stones,!low);
  const twigs=[];
  for(let i=0;i<13;i++){
    const x=rng()-.5,z=rng()-.5;
    twigs.push(x-.018,0,z,x+.018,0,z,x*1.45,.43+rng()*.62,z*1.45);
  }
  const shrub=new T.BufferGeometry();
  shrub.setAttribute('position',new T.Float32BufferAttribute(twigs,3));shrub.computeVertexNormals();
  scatter(scene,shrub,new T.MeshLambertMaterial({side:T.DoubleSide}),brush,false);
}
