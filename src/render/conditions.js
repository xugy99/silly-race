import { mesaSky } from '../tracks/mesa/sky.js';
import * as T from 'three';
import { scatter, seeded, paintTexture } from '../shared/art.js';

// The course's native night flag selects its buildings and props. The
// driver's time selection controls the sky, light and road independently.
export function setConditions({scene,track,renderer,conditions,courseKey,night:cityCourse,LOWFX,dirLight,sun,sunSprite,CFG}){
  const {time,weather}=conditions;
  const rain=weather==='rain',snow=weather==='snow',night=time==='night';
  const originalTime=courseKey==='lake'||courseKey==='mesa'?'dusk':'day';
  if(courseKey==='mesa'&&!night&&!rain){
    if(sunSprite)sunSprite.visible=false;
    mesaSky(scene,dirLight,sun,time==='dusk',LOWFX);
  }else if(rain||snow||night||cityCourse||courseKey==='alpine'||time!==originalTime){
    if(sunSprite)sunSprite.visible=false;
    replaceSky(scene,renderer,dirLight,sun,time,weather,LOWFX,courseKey);
  }
  const spacing=6; // Both route sample counts are multiples of twelve for alternating masts.
  const lamps=night?floodlights(scene,track,CFG.trackHalfWidth,spacing,LOWFX):null;
  const drops=rain?rainfall(scene,LOWFX,night):null;
  if(night||rain)lightSurface(scene.getObjectByName('racing-surface'),track,spacing,night,rain);
  return (subject,clock,covered)=>{
    lamps?.(subject.s/track.ds);
    drops?.(clock,subject.speed,subject.yaw,covered);
  };
}

function replaceSky(scene,renderer,key,sun,time,weather,low,courseKey){
  const snow=weather==='snow',overcast=weather!=='clear',rain=weather==='rain';
  const night=time==='night',dusk=time==='dusk';
  const fill=scene.children.find(o=>o.isHemisphereLight);
  const old=scene.getObjectByName('sky');
  if(old)scene.remove(old);
  sun.set(.47,night?.52:dusk?.115:1.25,.88).normalize();
  key.color.set(night?0xafcaff:overcast?0xd4e2ff:dusk?0xffa366:0xfff2df);
  key.intensity=night?.84:snow?1.8:rain?.96:dusk?3.1:3.55;
  key.castShadow=!low&&!overcast&&!night;
  fill.color.set(night?0x98baff:overcast?0xc9d7ef:0xc8e1ff);
  fill.groundColor.set(night?0x574d69:dusk?0x99695c:0x858b97);
  fill.intensity=night?.63:snow?1.6:rain?1.44:1.16;
  scene.fog.color.set(night?0x17243c:snow?0x8999ad:rain?(dusk?0x89808c:0x8899ac):dusk?0xd79274:0xaacbe1);
  scene.fog.density=snow?(night?.0045:.0033):rain?.0058:night?.0039:.0019;
  // Retain contrast in the in-world hills in front of the distant ridge.
  if(courseKey==='lake'&&!night)scene.fog.density=rain?.00115:.00072;
  if(courseKey==='alpine'&&time==='day'&&!overcast){
    scene.fog.color.set(0x879ab6);
    scene.fog.density=.00125;
    sun.set(.72,.89,.84).normalize();
    key.color.set(0xfff8ef);
    key.intensity=4.1;
  }
  scene.background=scene.fog.color;
  const sky=new T.Mesh(new T.SphereGeometry(3600,56,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      sun:{value:sun},clouds:{value:scene.environment?.isDataTexture?scene.environment:null},
      horizon:{value:scene.fog.color},overcast:{value:overcast},snow:{value:snow},night:{value:night},dusk:{value:dusk}
    },
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D clouds;
      uniform vec3 sun,horizon;
      uniform bool overcast,snow,night,dusk;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(fract(.46+atan(d.z,d.x)*.159155),.49+asin(d.y)*.31831);
        float mask=smoothstep(.09,.89,texture2D(clouds,uv).r);
        bool clearDay=!night&&!overcast&&!dusk;
        float h=smoothstep(.0,clearDay?.38:.72,d.y);
        float s=max(0.,dot(d,sun));
        vec3 high=night?vec3(.002,.005,.026):snow?vec3(.19,.24,.31):overcast?vec3(.069,.093,.13):
                  dusk?vec3(.033,.065,.19):vec3(.026,.179,.54);
        vec3 cloud=night?vec3(.025,.04,.076):snow?vec3(.60,.66,.73):overcast?vec3(.34,.395,.47):
                   dusk?vec3(.84,.33,.18):vec3(1.28,1.41,1.56);
        vec3 c=mix(clearDay?vec3(.26,.57,1.05):horizon,high,h);
        c=mix(c,cloud,mask*(overcast?.94:clearDay?.35:.78)*smoothstep(.0,.18,d.y));
        if(!overcast){
          vec3 light=night?vec3(.16,.24,.48):dusk?vec3(1.,.32,.09):vec3(.9,.94,1.);
          c+=light*((clearDay?.08:.26)*pow(s,8.)+.46*pow(s,130.)+8.*smoothstep(.99978,.99994,s));
          if(night){
            vec2 cell=uv*vec2(1300.,650.);
            float seed=fract(52.982*fract(dot(floor(cell),vec2(.06711,.00584))));
            float star=step(.993,seed)*(1.-smoothstep(.0,.36,length(fract(cell)-.5)));
            c+=star*h*(1.-mask);
          }
        }else if(dusk){
          c+=vec3(.56,.144,.043)*pow(s,6.)*(1.-mask*.64);
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.name='sky';sky.frustumCulled=false;sky.renderOrder=10;
  // The sunset environment would otherwise leave orange reflections at noon.
  if(!low && renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')){
    const generator=new T.PMREMGenerator(renderer);
    const dome=new T.Scene();
    dome.add(sky);
    scene.environment=generator.fromScene(dome,0,.1,4400).texture;
    generator.dispose();
  }else{
    scene.environment=null;
  }
  scene.add(sky);
}

// Give every bend a lit road without adding a light per pole to every draw.
// Two nearby lamps cast real light on the cars, walls and trees. Fade them
// out before reusing either light at the next mast.
function floodlights(scene,track,width,spacing,low){
  const posts=[],lamps=[],bulbs=[],positions=[];
  for(let i=0;i<track.N;i+=spacing){
    const side=(i/spacing)%2?1:-1;
    const at=(x,h,w,t,l)=>{
      const p=track.pos[i].clone().addScaledVector(track.right[i],side*x);
      return [p.x,p.y+h,p.z,w,t,l,track.yaw[i]];
    };
    posts.push(at(width+1.1,4,.19,10,.19),at(width-.35,9,3.1,.15,.19),
      at(width-1.84,8.91,.85,.28,2.58));
    const head=track.pos[i].clone().addScaledVector(track.right[i],side*(width-1.84));
    head.y+=8.78;
    positions.push(head);
    for(const offset of [-.19,0,.19])lamps.push(at(width-1.84,8.71+offset,.88,.115,2.37));
    bulbs.push(head.x,head.y,head.z);
  }
  const block=new T.BoxGeometry();
  scatter(scene,block,new T.MeshStandardMaterial({color:0x49536a}),posts,false);
  scatter(scene,block,new T.MeshBasicMaterial({color:new T.Color(6.1,7.3,8.1)}),lamps,false);
  const halo=paintTexture(64,(ctx,n)=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#d9f4ffde');g.addColorStop(.24,'#94bfff54');g.addColorStop(1,'#73aaff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,n,n);
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(bulbs,3));
  scene.add(new T.Points(geometry,new T.PointsMaterial({
    map:halo,size:9,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.68
  })));
  if(low)return null;
  const lights=[0,1].map(()=>{
    const lamp=new T.PointLight(0xd6eaff,0,34,2);
    scene.add(lamp);return lamp;
  });
  return idx=>{
    const u=idx/spacing;
    for(let j=0;j<2;j++){
      const k=Math.floor(u)+j;
      lights[j].position.copy(positions[k%positions.length]);
      lights[j].intensity=420*(1-T.MathUtils.smoothstep(Math.abs(u-k),.54,1));
    }
  };
}

function lightSurface(road,track,spacing,night,rain){
  const {geometry,material}=road;
  const count=geometry.attributes.position.count;
  const columns=count/(track.N+1);
  const coords=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    coords[i*2]=(i%columns)/(columns-1)*2-1;
    coords[i*2+1]=Math.floor(i/columns)/spacing;
  }
  geometry.setAttribute('laneCoord',new T.BufferAttribute(coords,2));
  // Compose with the existing rubber marks and the city reflection shader.
  if(rain)material.envMapIntensity=1.1;
  const base=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);
    shader.vertexShader='attribute vec2 laneCoord; varying vec2 roadUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nroadUV=laneCoord;');
    shader.fragmentShader='varying vec2 roadUV;\n'+shader.fragmentShader;
    if(rain){
      shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        vec2 wetUV=roadUV*vec2(12.,32.);
        float wetness=texture2D(map,wetUV*.14).r;
        wetness=.54+.4*smoothstep(.01,.29,wetness);
        roughnessFactor=mix(roughnessFactor,.105,wetness);
        diffuseColor.rgb*=1.-wetness*.48;
        #include <metalnessmap_fragment>`);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      ${night?`
        float pole=floor(roadUV.y+.5);
        float lateral=roadUV.x-(mod(pole,2.)-.5)*.73;
        float pool=exp(-lateral*lateral*.88-7.4*pow(abs(roadUV.y-pole),2.));
        outgoingLight+=vec3(.73,.85,1.)*(diffuseColor.rgb+.012)*(.29+pool*1.5);
      `:''}
      ${rain?`
        float fresnel=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        outgoingLight+=vec3(.55,.69,.88)*wetness*fresnel*${night?'.075':'.19'};
      `:''}
      #include <opaque_fragment>`);
  };
}

// One draw call. Each pair of vertices shares a drop and wraps around the
// camera in world space. Relative speed tilts the streaks as the car moves.
function rainfall(scene,low,night){
  const random=seeded(213),count=low?3600:8400;
  const data=new Float32Array(count*6),tails=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=random(),y=random(),z=random();
    data.set([x,y,z,x,y,z],i*6);tails[2*i+1]=1;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(data,3));
  geometry.setAttribute('tail',new T.BufferAttribute(tails,1));
  const uniforms={clock:{value:0},velocity:{value:new T.Vector3()},alpha:{value:night?.34:.42}};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute float tail;
      uniform float clock,alpha;
      uniform vec3 velocity;
      varying float opacity;
      void main(){
        vec3 span=vec3(46.,18.,46.);
        vec3 wind=vec3(2.5,-17.-6.*position.x,1.);
        vec3 p=mod(position*span+wind*clock-cameraPosition,span)-span*.5;
        vec3 streak=(wind-velocity)*(.009+.005*position.z);
        vec4 view=viewMatrix*vec4(p+cameraPosition-tail*streak,1.);
        opacity=alpha*(1.-.86*tail)*smoothstep(1.4,4.,-view.z)*(1.-smoothstep(13.,23.,length(p)));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.66,.81,1.,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const drops=new T.LineSegments(geometry,material);
  drops.name='rainfall';drops.frustumCulled=false;drops.layers.set(1);drops.renderOrder=6;scene.add(drops);
  return (clock,speed,yaw,covered)=>{
    drops.visible=!covered;
    uniforms.clock.value=clock;
    uniforms.velocity.value.set(-Math.sin(yaw)*speed,0,-Math.cos(yaw)*speed);
  };
}
