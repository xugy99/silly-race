import * as T from 'three';
import { scatter, seeded } from '../../shared/art.js';
import { noise } from '../../shared/terrain-noise.js';

// Distant wooded slopes surround the lake. Anchor them to the world so
// the far shore moves in perspective on the bridge and in its reflection.
export function woodedHills(scene,texture,conditions){
  const rain=conditions.weather==='rain',night=conditions.time==='night';
  const hills=texture('lakeside/woodland.webp');
  hills.wrapS=T.MirroredRepeatWrapping;
  hills.wrapT=T.ClampToEdgeWrapping;
  const geo=new T.CylinderGeometry(2380,1870,610,192,1,true);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const a=u*2*Math.PI;
    const height=635+126*Math.sin(a*5+2.)+76*Math.cos(a*9)-210*Math.cos(a-.48);
    position.setY(i,-9+v*height);
    uv.setXY(i,6*u,.068+.889*v);
  }
  const mat=new T.ShaderMaterial({
    side:T.BackSide,
    uniforms:{
      hills:{value:hills},mist:{value:scene.fog.color},
      light:{value:new T.Color().setRGB(...(night?[.034,.067,.13]:rain?[.51,.61,.68]:[1.04,.97,.92]))},
      haze:{value:night?.68:rain?.88:.12}
    },
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D hills;
      uniform vec3 light,mist;
      uniform float haze;
      void main(){
        vec3 forest=texture2D(hills,st).rgb;
        if(st.y>.53 && forest.b>.62)discard;
        float luma=dot(forest,vec3(.25,.64,.11));
        vec3 c=mix(forest,vec3(luma),.32)*light;
        float veil=haze+(1.-haze)*(.1+.18*(1.-smoothstep(.08,.42,st.y)));
        gl_FragColor=vec4(mix(c,mist*.64,veil),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const hillsMesh=new T.Mesh(geo,mat);
  hillsMesh.position.set(140,0,-190);
  scene.add(hillsMesh);
}

// Broken, sloping faces cut into the hillside. Their feet sit behind
// the guardrail. Each section tapers back into the existing terrain.
export function cuttings(scene,track,sample,stone,low){
  const pos=[],uv=[],colors=[],indices=[],plants=[];
  const random=seeded(850);
  const ledges=[[69,91,1,5],[96,136,-1,8],[138,158,-1,4],
    [396,433,1,7],[445,486,1,11],[490,532,1,6],[540,581,1,8],
    [586,620,-1,5],[623,646,1,6],[666,694,-1,4]];
  const profile=[[0,-1.1],[.028,-.1],[.14,.27],[.47,.61],[.53,1.38],[.87,1.79],[1,2.8],[.68,5.6],[0,8.2]];
  const rows=profile.length;
  for(const [start,end,side,rise] of ledges){
    const count=low?2:5;
    for(let j=0;j<=(end-start)*count;j++){
      const i=start+j/count,k=Math.floor(i),a=i-k;
      const at=track.pos[k].clone().lerp(track.pos[k+1],a);
      const right=track.right[k].clone().lerp(track.right[k+1],a).normalize().multiplyScalar(side);
      const height=rise*(.36+.88*noise(i*.23,side*17)+.16*random())*
        T.MathUtils.smoothstep(Math.min(i-start,end-i),0,4);
      const base=8.84+1.71*noise(i*.33,3)+random()*.49;
      const shade=.65+.48*random();
      for(const [row,[f,off]] of profile.entries()){
        const p=at.clone().addScaledVector(right,base+off+.21*random()+height*.16*f);
        const ground=sample(p.x,p.z)[0];
        const h=height*f+(row===0?-1.15:(random()-.5)*.38);
        p.y=row===rows-1?ground-.8:Math.max(ground-.9,at.y+h-.23);
        const n=pos.length/3;
        pos.push(p.x,p.y,p.z);
        uv.push(i*track.ds/9,(h+at.y+Math.max(0,off-1.8))/9);
        const ao=shade*(row<2?.44:row===3?.72:1.);
        colors.push(ao,ao*.99,ao*.93);
        if(j&&row)indices.push(n-rows-1,n-rows,n,n-rows-1,n,n-1);
        if((row===4||row===6)&&random()<.32&&height>1)plants.push([p.x,p.y-.13,p.z]);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const rock=new T.Mesh(geo,new T.MeshStandardMaterial({
    side:T.DoubleSide,map:stone,vertexColors:true,roughness:.91,envMapIntensity:.34,
    bumpMap:stone,bumpScale:.18
  }));
  rock.castShadow=rock.receiveShadow=true;
  scene.add(rock);
  return plants;
}

export function undergrowth(scene,texture,tufts,ledges,low){
  const random=seeded(411);
  const map=texture('lakeside/verge.webp');
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
  const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.36});
  const groups=[[],[],[],[]];
  function plant(x,y,z,size,yaw,kind){
    const batch=groups[kind],h=size*(kind===2?1.18:.89);
    const c=.53+random()*.47;
    const color=new T.Color(c*.85,c*.87,c*.81);
    for(const angle of [yaw,yaw+1.57])batch.push([x,y+h*.43,z,size,h,1,angle,color]);
  }
  for(const [x,y,z,w,h,d,yaw] of tufts){
    plant(x,y,z,w*(.91+.48*random()),yaw,Math.floor(random()*4));
    if(!low&&random()<.55)plant(x+random()-.5,y,z+random()-.5,w*.69,yaw*.5,2);
  }
  for(const [x,y,z] of ledges)plant(x,y,z,.43+random(),random()*6.28,random()<.5?0:2);
  for(const [i,instances] of groups.entries()){
    const geo=new T.PlaneGeometry();
    const uv=geo.attributes.uv;
    const bounds=[0,.27,.505,.758,1];
    for(let j=0;j<4;j++)uv.setX(j,T.MathUtils.lerp(bounds[i]+.004,bounds[i+1]-.004,uv.getX(j)));
    scatter(scene,geo,material,instances,!low);
  }
}
