import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { noise } from '../../shared/terrain-noise.js';
import { chalets } from './resort.js';
import { bridge, liftSites, at } from './sites.js';
import { ridge } from './ridge.js';
import { outcrop, snowAndStone } from './outcrops.js';

const {lerp,smoothstep}=T.MathUtils;
const ice=new T.Color(0x80adbd);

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
export function valley(scene,track,low,conditions,texture){
  ridge(scene,texture,conditions);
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
  const material=snowAndStone(texture,true);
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
  chalets(scene,homes,texture,conditions);
  winterForest(scene,track,low,sample,homes,texture);
  return { sample, terrainGrid:{ positions:position.array, columns:N+1, rows:N+1, spacing:step, minX:-980, minZ:-1670 } };
}

function winterForest(scene,track,low,sample,homes,texture){
  const rng=seeded(3754),trees=[[],[],[]],stones=[];
  const clearings=liftSites.map(i=>track.pos[i]);
  const canPlant=(x,z,r)=>!homes.some(h=>(x-h.x)**2+(z-h.z)**2<(8+r)**2)
    && !clearings.some(p=>(x-p.x)**2+(z-p.z)**2<(25+r)**2);
  // Horizontal pixel bounds of each spruce on the 1536 x 1024 atlas.
  const bounds=[[15,428],[439,1016],[1025,1536]];
  function pine(x,z,y,h,kind){
    const [a,b]=bounds[kind],w=h*(b-a)/1024*(.83+rng()*.31);
    if(!canPlant(x,z,w*.41))return;
    const angle=rng()*Math.PI,shade=.57+.56*rng();
    const tint=new T.Color(shade,shade,shade);
    for(const yaw of [angle,angle+Math.PI/2])trees[kind].push([x,y+h*.465,z,w,h,1,yaw,tint]);
  }
  for(let j=0;j<(low?16500:35800);j++){
    const x=rng()*1890-735,z=rng()*2000-1470;
    const {y,d}=sample(x,z);
    if(y<2||d<24||y>191||noise(x/78,z/86)<.33||Math.abs(x)<21&&Math.abs(z)<204)continue;
    pine(x,z,y,8+18*rng(),j%3);
  }
  for(let i=0;i<track.N;i++)for(const side of [-1,1]){
    if(i>bridge[0]-3&&i<bridge[1]+3 || i<48||i>1873)continue;
    const slope=track.right[i].z*side<0;
    const pass=i>365&&i<1235;
    const cut=pass&&slope&&(i<622||i>880);
    const grove=noise(i*.056,side*14);
    if(cut&&grove>.32){
      // Sink overlapping crags into the hill, with smaller pieces at its foot.
      for(let j=0;j<3;j++){
        const depth=[3.8,6.4,9][j]*(.72+.36*rng());
        const h=depth*(.4+grove*.95)*(.67+rng()*.74);
        const p=at(track,i,side*([7.6,9.7,15][j]+depth),0,(rng()-.5)*5);
        if(!canPlant(p.x,p.z,depth)||!track.farFromTrack(p.x,p.z,6.6+depth*1.25))continue;
        const ground=sample(p.x,p.z);
        stones.push([p.x,ground.y-h*.18,p.z,depth,h,depth*(.94+.48*rng()),track.yaw[i]+1.35*(rng()-.5)]);
      }
    }
    for(let j=0;j<(low?3:6);j++){
      const off=j===0?8+rng()*4:10+rng()*38;
      const p=at(track,i,off*side,0,(rng()-.5)*track.ds);
      const {x,z}=p,{y,d}=sample(x,z);
      if(y<1.1||d<6||!canPlant(x,z,1))continue;
      if(j===0||cut&&off<27&&rng()<.74){
        const size=j===0?.38+rng()**2*1.65:1.25+rng()**2*4.4;
        if(!track.farFromTrack(x,z,6.9+size*1.48))continue;
        stones.push([x,y-.22*size,z,size,size*(.52+rng()*.71),size*1.16,rng()*6.28]);
      }else{
        // Leave long breaks on the valley side for views of the glaciers.
        if(pass&&!slope&&grove<.63||pass&&slope&&!cut&&grove<.33)continue;
        const h=(off<15?7:10)+rng()*(off<15?10:15);
        if(track.farFromTrack(x,z,6.8+.29*h))pine(x,z,y,h,j%3);
      }
    }
  }
  const fir=texture('alpine/fir.webp');
  fir.wrapS=fir.wrapT=T.ClampToEdgeWrapping;
  fir.anisotropy=2;
  const leaves=new T.MeshLambertMaterial({map:fir,side:T.DoubleSide,alphaTest:.38,shadowSide:T.DoubleSide});
  // Give the two planes one canopy normal so they light as a single tree.
  leaves.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.)+normal*.19);
    `);
  };
  for(const [j,batch] of trees.entries()){
    const tree=new T.PlaneGeometry(),uv=tree.attributes.uv;
    const [a,b]=bounds[j];
    for(let k=0;k<uv.count;k++)uv.setX(k,lerp(a,b,uv.getX(k))/1536);
    scatter(scene,tree,leaves,batch,!low);
  }
  scatter(scene,outcrop(low),snowAndStone(texture),stones,!low);
}
