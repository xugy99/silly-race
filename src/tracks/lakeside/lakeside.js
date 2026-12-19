import {rockyIslands,lakeBirds} from './lake-shore.js';
import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { pineTexture } from '../track-detail.js';
import {lakeReflection} from '../../render/race-views.js';
import {buildCircuit} from './lake-circuit.js';

const {smoothstep,lerp}=T.MathUtils;
const loader=new T.TextureLoader();
function texture(name,linear=false){
  const map=loader.load('./assets/'+name);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=8;
  if(!linear)map.colorSpace=T.SRGBColorSpace;
  return map;
}

// Align the photographed clouds, the light, the sun on the water and the
// car reflections. Only the sky pass draws the bright centre of the sun.
function dusk(scene,light,sun){
  const old=scene.getObjectByName('sky');
  if(old)scene.remove(old);
  sun.set(.47,.132,.88).normalize();
  light.color.set(0xffac67);
  light.intensity=3.85;
  light.shadow.normalBias=.011;
  light.shadow.bias=-.00007;
  Object.assign(light.shadow.camera,{near:250,far:490,left:-76,right:76,bottom:-76,top:76});
  light.shadow.camera.updateProjectionMatrix();
  const fill=scene.children.find(o=>o.isHemisphereLight);
  fill.color.set(0xaec4fa);fill.groundColor.set(0x936559);fill.intensity=1.08;
  scene.fog=new T.FogExp2(0x927f83,.00152);
  scene.background=new T.Color(0xf6b381);
  if(!scene.environment?.isDataTexture)return;
  const sky=new T.Mesh(new T.SphereGeometry(3500,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{hdr:{value:scene.environment},sun:{value:sun},disc:{value:1}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D hdr;
      uniform vec3 sun;
      uniform float disc;
      void main(){
        vec3 d=normalize(ray);
        float bearing=atan(d.z,d.x)-atan(sun.z,sun.x);
        float altitude=asin(clamp(d.y,-1.,1.))-asin(sun.y);
        vec2 uv=vec2(fract(.601+bearing*.159155),clamp(.523+altitude*.31831,0.,1.));
        vec3 cloud=texture2D(hdr,uv).rgb;
        float glow=max(0.,dot(d,sun));
        float west=pow(glow,5.);
        float horizon=1.-smoothstep(.02,.39,d.y);
        vec3 zenith=mix(vec3(.13,.255,.52),vec3(.019,.045,.123),smoothstep(.22,.75,d.y));
        vec3 peach=mix(vec3(.58,.308,.255),vec3(1.55,.423,.092),west);
        vec3 sky=mix(zenith,peach,horizon);
        // Keep the blue gaps between layers of rose and copper cloud.
        float density=smoothstep(.37,.92,cloud.r/(1.+west*.83));
        vec3 edge=mix(vec3(.63,.47,.53),vec3(1.37,.515,.19),max(west,horizon));
        vec3 clouds=min(cloud,vec3(1.85))*edge;
        vec3 c=mix(sky,clouds,.24+.65*density);
        c+=vec3(1.,.322,.055)*(.31*west+1.33*pow(glow,105.)+2.6*pow(glow,1700.));
        c+=disc*vec3(24.,14.,6.)*smoothstep(.99987,.99994,glow);
        c=mix(vec3(.092,.088,.113),c,smoothstep(-.15,.025,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.name='sky';
  sky.frustumCulled=false;sky.renderOrder=10;
  scene.add(sky);
  // Filter the same sky once for indirect lighting. This leaves the garage
  // and other tracks on their own environment maps.
  return renderer=>{
    const generator=new T.PMREMGenerator(renderer);
    const skyOnly=new T.Scene();
    skyOnly.add(sky);
    sky.material.uniforms.disc.value=0;
    try{
      scene.environment=generator.fromScene(skyOnly,0,.1,4500).texture;
    }finally{
      sky.material.uniforms.disc.value=1;
      scene.add(sky);generator.dispose();
    }
  };
}

// Seeded, continuous elevation noise. Both the rock cuttings and the far
// ridges use world coordinates, so the view also works in the rear mirror.
const noiseGrid=Float32Array.from({length:65536},seeded(714));
function noise(x,z){
  const a=Math.floor(x),b=Math.floor(z);
  const u=smoothstep(x-a,0,1),v=smoothstep(z-b,0,1);
  const i=(a+256*b)&65535;
  return lerp(lerp(noiseGrid[i],noiseGrid[(i+1)&65535],u),
    lerp(noiseGrid[(i+256)&65535],noiseGrid[(i+257)&65535],u),v);
}

function ridges(scene,rock,low,sun,sunset){
  // Curved mountain ranges with several octaves of erosion. Use a separate
  // depth tint here so the skyline isn't lost to the near-track fog.
  const around=low?384:896,rows=low?40:84;
  const geometry=new T.PlaneGeometry(1,1,around,rows);
  const {position,uv}=geometry.attributes;
  const colors=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=around;i++){
    const a=i/around*Math.PI*2,r=944+(j/rows)*1210;
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    let height=0;
    for(let f=0;f<7;f++){
      const scale=490*Math.pow(.49,f);
      height+=scale*(1-Math.abs(2*noise(x/scale+83,z/scale)-1))**1.35*.41;
    }
    const valley=smoothstep((x*sun.x+z*sun.z)/r,.68,.96);
    const y=-12+smoothstep(r,944,1260)*(1.-.53*valley)*(16+height*(.36+.44*noise(x/650,z/650))+.051*(r-944));
    const k=j*(around+1)+i;
    position.setXYZ(k,x+140,y,z-190);uv.setXY(k,i*86,(y+j*7)/94);
    const rockShade=.22+.5*noise(x/50,z/50)+.36*smoothstep(y,100,370);
    colors.push(.75*rockShade,.86*rockShade,rockShade);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material=new T.MeshLambertMaterial({map:rock,vertexColors:true,side:T.DoubleSide,fog:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.settingSun={value:sun};
    shader.uniforms.mistColor={value:scene.fog.color};
    shader.uniforms.warm={value:Number(sunset)};
    shader.fragmentShader='uniform vec3 settingSun,mistColor;uniform float warm;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewRay=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
      float mist=smoothstep(330.,2250.,length(vViewPosition));
      float sunward=pow(max(0.,dot(viewRay,settingSun)),6.);
      float base=1.-smoothstep(.015,.26,viewRay.y);
      vec3 tint=mix(vec3(.235,.216,.265),vec3(.74,.22,.082),sunward);
      tint=mix(mistColor,tint,warm);
      if(warm<.5)outgoingLight=mix(mistColor,outgoingLight,smoothstep(.04,.29,viewRay.y));
      outgoingLight=mix(outgoingLight,tint,(.19+.37*mist+.26*base));
      outgoingLight+=vec3(.38,.13,.026)*pow(sunward,8.)*base*warm;
      #include <opaque_fragment>`);
  };
  scene.add(new T.Mesh(geometry,material));
}

function reservoir(scene,sun,sunset){
  const time={value:0};
  // Two layers of moving, filtered noise break up the reflected sun.
  const random=seeded(371);
  const normals=new T.DataTexture(Uint8Array.from({length:256*256*4},()=>random()*256),256,256);
  normals.wrapS=normals.wrapT=T.RepeatWrapping;
  normals.magFilter=T.LinearFilter;
  normals.minFilter=T.LinearMipmapLinearFilter;
  normals.generateMipmaps=true;normals.needsUpdate=true;
  const water=new T.Mesh(new T.PlaneGeometry(3300,3300).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{
      time,sun:{value:sun},mistColor:{value:scene.fog.color},warm:{value:Number(sunset)},ripples:{value:normals},
      reflection:{value:null},reflectionVP:{value:new T.Matrix4()},amount:{value:0},visibleFrom:{value:new T.Vector3()}
    },
    vertexShader:`
      varying vec3 p;
      void main(){ p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader:`
      varying vec3 p;
      uniform sampler2D ripples,reflection;
      uniform mat4 reflectionVP;
      uniform vec3 visibleFrom;
      uniform float amount,warm;
      uniform vec3 mistColor;
      uniform float time;
      uniform vec3 sun;
      void main(){
        vec3 v=normalize(cameraPosition-p);
        vec2 uv=p.xz*vec2(.0038,.013);
        vec2 swell=texture2D(ripples,uv*.44+time*vec2(.004,.006)).rg-.5;
        vec2 ripple=texture2D(ripples,uv+time*vec2(.0015,-.006)+swell*.002).ba-.5;
        vec2 slope=swell*.195+ripple*.155;
        vec3 n=normalize(vec3(slope.x*.58,1.,slope.y*.83));
        vec3 r=reflect(-v,n);
        float f=pow(1.-max(0.,dot(v,n)),4.);
        vec3 c=mix(vec3(.014,.085,.112),vec3(.17,.215,.32),f);
        c=mix(c*.31+mistColor*.32,c,warm);
        if(amount>0. && distance(cameraPosition,visibleFrom)<.01){
          vec4 clip=reflectionVP*vec4(p,1.);
          vec2 st=clip.xy/clip.w*.5+.5;
          vec2 fade=smoothstep(vec2(0.),vec2(.05),min(st,1.-st));
          vec2 offset=vec2(.019,.125)*slope;
          vec3 reflected=texture2D(reflection,st+offset).rgb;
          c=mix(c,reflected*vec3(.78,.93,.96),(.57+.4*f)*fade.x*fade.y*amount);
        }
        float light=max(0.,dot(sun,r));
        c+=warm*vec3(1.,.36,.072)*(pow(light,75.)*.35+pow(light,830.)*8.4);
        c=mix(c,mix(mistColor,vec3(.37,.25,.232),warm),smoothstep(95.,880.,distance(p,cameraPosition)));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.position.set(140,-1.1,-180);scene.add(water);
  return water;
}

// Stamp the road profile into a regular height field. The viaduct bypasses
// the stamp, leaving water under the span and solid ground at both ends.
function landscape(scene,track,low,sun,sunset){
  const random=seeded(1128);
  const rock=texture('lakeside/rock.jpg');
  ridges(scene,rock,low,sun,sunset);
  const spacing=low?6:4,n=1680/spacing,half=n/2;
  const geo=new T.PlaneGeometry(1680,1680,n,n).rotateX(-Math.PI/2).translate(140,0,-190);
  const {position,uv}=geo.attributes;
  const distance=new Float32Array(position.count).fill(125);
  const road=new Float32Array(position.count);
  const ceiling=new Float32Array(position.count).fill(Infinity);
  for(const [i,p] of track.pos.entries()){
    const bridge=i>175&&i<386;
    const cx=Math.round((p.x-140)/spacing)+half,cz=Math.round((p.z+190)/spacing)+half;
    const radius=Math.ceil((bridge?32:125)/spacing);
    for(let z=cz-radius;z<=cz+radius;z++)for(let x=cx-radius;x<=cx+radius;x++){
      const k=x+z*(n+1);
      const dx=position.getX(k)-p.x,dz=position.getZ(k)-p.z;
      const d=Math.sqrt(dx*dx+dz*dz);
      if(bridge){
        ceiling[k]=Math.min(ceiling[k],p.y-2.5+Math.max(0,d-18));
        continue;
      }
      if(d<distance[k]){distance[k]=d;road[k]=p.y;}
    }
  }
  // Level two small clearings, away from the racing surface.
  const clearings=[[150,1,2.55],[557,-1,4.12]].map(([i,side,y])=>{
    const p=track.pos[i].clone().addScaledVector(track.right[i],side*25);
    return {x:p.x,z:p.z,y,heading:track.yaw[i]-side*1.13};
  });
  const inClearing=(x,z,r)=>clearings.some(c=>Math.hypot(x-c.x,z-c.z)<r);
  const colors=[];
  for(let k=0;k<position.count;k++){
    const x=position.getX(k),z=position.getZ(k);
    const apron=Math.max(Math.abs(x+125)-38,Math.abs(z+352)-127);
    const d=Math.min(distance[k],Math.max(10,apron+10));
    const coast=Math.min(168-z-43*noise(x/61,z/52),488-x-Math.min(140,Math.max(0,z+98))*.93+45*noise(x/36,z/28));
    const strata=1.-Math.abs(2*noise(x/16,z/21)-1.);
    const hills=6+noise(x/112,z/150)**2*76+16*noise(x/39,z/33)+5*strata+3*noise(x/7,z/6);
    // Broken islands frame the open water below the high crossing.
    const shore=Math.hypot(x-252,z-142);
    const island=shore-494+(noise(x/96,z/110)-.5)*101;
    const ground=lerp(-13,hills,smoothstep(Math.max(coast,island),-16,88));
    const y=Math.min(ceiling[k],lerp(road[k]-.22,ground,smoothstep(d,12,82)));
    let level=y;
    for(const home of clearings){
      const d2=(x-home.x)**2+(z-home.z)**2;
      // Keep coarse terrain triangles under the shoulder on low graphics.
      if(d2<225){
        const weight=(1-smoothstep(d2,55,225))*smoothstep(distance[k],14,17);
        level=lerp(level,home.y,weight);
      }
    }
    position.setY(k,level);uv.setXY(k,x/26,z/26);
    const shade=(.66+.64*noise(x/9,z/12))*(.7+.3*smoothstep(d,8,21));
    colors.push(1.27*shade,1.05*shade,.86*shade);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mat=new T.MeshStandardMaterial({map:texture('lakeside/mountain.jpg'),vertexColors:true,roughness:1,envMapIntensity:.38});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.stone={value:rock};
    shader.vertexShader='varying vec3 bluff;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbluff=position;');
    shader.fragmentShader='varying vec3 bluff; uniform sampler2D stone;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 ground=texture2D(map,vMapUv).rgb;
      ground*=.72+2.7*texture2D(map,vMapUv*.26).rgb;
      vec3 normalAbs=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
      float steep=1.-normalAbs.y;
      vec3 slope=mix(texture2D(stone,bluff.xy*.08).rgb,texture2D(stone,bluff.zy*.08).rgb,
        smoothstep(-.32,.32,normalAbs.x-normalAbs.z));
      float streak=.75+.37*texture2D(stone,bluff.xz*.032).r;
      diffuseColor.rgb*=mix(ground,slope*streak,smoothstep(.08,.45,steep));`);
  };
  const land=new T.Mesh(geo,mat);
  land.receiveShadow=true;scene.add(land);

  // Sample the two actual triangles in each terrain cell, including on steep banks.
  function sample(x,z){
    const u=(x-140)/spacing+half,v=(z+190)/spacing+half;
    const k=Math.floor(u)+(n+1)*Math.floor(v);
    const a=u%1,b=v%1;
    const y=a+b<1 ?
      position.getY(k)*(1-a-b)+position.getY(k+1)*a+position.getY(k+n+1)*b :
      position.getY(k+n+2)*(a+b-1)+position.getY(k+1)*(1-b)+position.getY(k+n+1)*(1-a);
    return [y,distance[k]];
  }
  // The ground stamp intentionally skips the bridge. Check every span
  // separately for trees and boulders, including each object's full width.
  function clear(x,z,r){
    const safe=(8+r)**2+(track.ds*.5)**2;
    for(const p of track.pos){
      const dx=x-p.x,dz=z-p.z;
      if(dx*dx+dz*dz<safe)return false;
    }
    return true;
  }
  const trees=[[],[],[],[],[],[]],stones=[],tufts=[];
  const growth=seeded(142);
  function pine(x,z,y,h,kind){
    const variety=kind??(growth()<.52?3+Math.floor(growth()*2):Math.floor(growth()*3));
    const batch=trees[variety],a=random()*Math.PI;
    const span=variety===5 ? .31 : variety>=3 ? .58 : .41;
    const w=h*(span+random()*.15),lum=1.05+random()*1.55;
    const tint=new T.Color(lum*1.22,lum*1.32,lum*1.16);
    if(inClearing(x,z,8+.35*w)||!clear(x,z,w*.5))return;
    if(variety===5)tint.multiplyScalar(.46);
    else if(variety>=3)tint.multiply(new T.Color(.29,.195,.28));
    for(const turn of [a,a+Math.PI/2])batch.push([x,y+h*.45,z,w,h,1,turn,tint]);
  }
  for(let i=0;i<(low?5200:11500);i++){
    const x=random()*1410-575,z=random()*1450-932;
    const [y,d]=sample(x,z);
    if(y<-.14||d<16||noise(x/86,z/90)<.32||x>-192&&x<-70&&z>-515&&z<-190)continue;
    pine(x,z,y,9+random()*18);
  }
  // Eroded stone at the waterline, well beyond the driving surface.
  for(let i=0;i<(low?5500:24000);i++){
    const x=random()*1120-250,z=random()*880-245;
    const [y,d]=sample(x,z);
    if(y< -4||y>2.7||d<23)continue;
    const r=1.7+random()*6;
    stones.push([x,y-.25*r,z,r,r*.58,r*.88,random()*6.28,0x968981]);
    if(y>-.2 && random()<.64)pine(x,z,y,10+random()*17);
  }
  for(let i=0;i<track.N;i++){
    if(i>170&&i<390)continue;
    const pos=track.pos[i],right=track.right[i];
    for(const side of [-1,1]){
      if(i<63||i>705)continue;
      const bank=side===1&&i>399&&i<590||side===-1&&i>95&&i<155;
      for(let j=0;j<(low?5:14);j++){
        const offset=side*(8.3+random()**2*24),along=(random()-.5)*track.ds;
        const x=pos.x+offset*right.x+along*right.z,z=pos.z+offset*right.z-along*right.x;
        const [y]=sample(x,z);
        if(y<-.8)continue;
        const yaw=6.28*random();
        if(j===0&&Math.abs(offset)>12&&random()<.8)pine(x,z,y,10+random()*14);
        else if((bank&&j<4)||random()<.16){
          const r=Math.min(Math.abs(offset)-7.6,bank?2+random()*6:.2+random()*1.8);
          stones.push([x,y-.22*r,z,r,(.48+random()*.75)*r,r*.7,yaw,random()>.45?0xe8e4dd:0xb7bdc2]);
        }else{
          const r=.36+random()*.84;
          tufts.push([x,y-.08,z,r,r*.72,r,yaw,random()>.5?0x818039:0xc19b50]);
        }
      }
    }
  }
  // A lower canopy in the openings between mature trees and the road.
  for(let i=74;i<701;i++){
    if(i>156&&i<394)continue;
    for(const side of [-1,1])for(let j=0;j<(low?2:6);j++){
      const offset=side*(9.7+growth()*15.7);
      const p=track.pos[i].clone().addScaledVector(track.right[i],offset)
        .addScaledVector(track.tan[i],(growth()-.5)*track.ds);
      const [y]=sample(p.x,p.z);
      if(y<-.08||noise(p.x/12,p.z/12)<.31)continue;
      const h=1.3+growth()**2*6.2;
      pine(p.x,p.z,y-.08,h,3+j%2);
      if(!low)tufts.push([p.x,y-.22,p.z,2.32,1.44,2.32,growth()*6.28,0x99803a]);
    }
  }
  const cabins=rockyIslands(scene,{low,noise,rock,pine,stones,tufts}).concat(clearings);
  // Clumps of tall conifers break up the horizon behind the first tree line.
  for(let i=0;i<(low?290:710);i++){
    const px=growth()*1320-506,pz=growth()*1170-912;
    if(px>-195&&px<-60&&pz>-515&&pz<-190)continue;
    for(let j=0;j<12;j++){
      const x=px+growth()*54-27,z=pz+growth()*54-27;
      const [y,d]=sample(x,z);
      if(y>2.5&&d>24&&noise(x/83,z/81)>.34)pine(x,z,y,11+growth()*19,d>90?5:3+j%2);
    }
  }
  for(const [i,batch] of trees.entries()){
    const map=i===5?pineTexture(seeded(321)):texture('lakeside/'+(i<3?'pine'+i:'fir'+(i-3))+'.webp');
    const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,
      alphaTest:.31,shadowSide:T.DoubleSide});
    // Diffuse sky light filters through the needles on the backlit side.
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*vec3(.49,.55,.69);
        outgoingLight*=.62+.38*smoothstep(.10,.88,vMapUv.y);
        #include <opaque_fragment>`);
    };
    mat.map.wrapT=mat.map.wrapS=T.ClampToEdgeWrapping;
    mat.map.anisotropy=2;
    scatter(scene,new T.PlaneGeometry(),mat,batch,i!==5);
  }
  const stone=new T.IcosahedronGeometry(1,2),v=stone.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),z=v.getZ(i),y=v.getY(i);
    const k=.9+.29*noise(x*4+y*1.5,z*3-y);
    v.setXYZ(i,k*x+y*.13,Math.sign(y)*Math.pow(Math.abs(y),.68)*k,k*z);
  }
  stone.computeVertexNormals();
  const safeStones=stones.filter(([x,,z,w,h])=>!inClearing(x,z,7+w)&&clear(x,z,1.23*w+.13*h));
  scatter(scene,stone,new T.MeshStandardMaterial({map:rock,normalMap:texture('lakeside/rock-normal.jpg',true),
    normalScale:new T.Vector2(.72,.72),roughness:.91,envMapIntensity:.48}),safeStones);
  const blades=[];
  for(let i=0;i<48;i++){
    const x=random()-.5,z=random()-.5;
    blades.push(x-.024,0,z,x+.024,0,z,x*1.34,.28+random()*.5,z*1.34);
  }
  const grass=new T.BufferGeometry();
  grass.setAttribute('position',new T.Float32BufferAttribute(blades,3));
  grass.computeVertexNormals();
  const safeGrass=tufts.filter(([x,,z,w])=>clear(x,z,w));
  scatter(scene,grass,new T.MeshLambertMaterial({side:T.DoubleSide}),safeGrass,false);
  return cabins;
}

export function buildLakeside(scene,track,light,sun,lights,low,conditions){
  const sunset=conditions.time==='dusk' && conditions.weather==='clear';
  let bake=dusk(scene,light,sun);
  const water=reservoir(scene,sun,sunset);
  const cabins=landscape(scene,track,low,sun,sunset);
  const birds=low?null:lakeBirds(scene);
  const flags=buildCircuit(scene,track,lights,texture,low,cabins);
  let reflect,reflectLake;
  return {
    start(renderer,car){
      if(!low){
        if(renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')){
          if(sunset)bake?.(renderer);
        }
        bake=null;
        reflect=car.trackReflections?.(renderer,scene,sun);
        reflectLake=lakeReflection(renderer,scene,water,car.group);
      }
    },
    frame(player,t,camera){
      flags.value=t;
      birds?.(t);
      water.material.uniforms.time.value=t;
      reflectLake?.(camera,player.idx,t);
      reflect?.(player.pos);
      player.car.updateFinish?.(Math.abs(player.speed),player.motion);
    }
  };
}
