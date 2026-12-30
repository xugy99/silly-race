import * as T from 'three';
import {seeded} from '../../shared/art.js';

// One tile shared by the distant ranges and close rocks. The channels
// hold cut depth, two directions of slope and a broken vegetation mask.
// Derive the normals before mipmapping to keep thin ribs stable at speed.
let tile;
function erosion(){
  const n=512;
  if(!tile){
    const rand=seeded(3815),field=Float32Array.from({length:n*n},rand);
    const curve=x=>x*x*(3-2*x);
    const at=(x,y)=>((y&511)<<9)+(x&511);
    function noise(x,y,cols,rows){
      const u=x*cols,v=y*rows,i=Math.floor(u),j=Math.floor(v);
      const a=curve(u-i),b=curve(v-j);
      const p=i&(cols-1),q=(i+1)&(cols-1),s=j&(rows-1),t=(j+1)&(rows-1);
      return (field[at(p,s)]*(1-a)+field[at(q,s)]*a)*(1-b)
        +(field[at(p,t)]*(1-a)+field[at(q,t)]*a)*b;
    }
    const height=new Float32Array(n*n);
    tile=new Uint8ClampedArray(n*n*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i/n,v=j/n,k=at(i,j);
      const a=noise(u,v,8,8),b=noise(u,v,32,32),c=noise(u,v,128,128);
      const x=u+.043*a+.009*b+.002*c;
      const ridge=noise(x,v,16,4)*.47+noise(x,v,32,8)*.31+noise(x,v,128,32)*.14+c*.08;
      height[k]=ridge-.24*Math.max(0,1-Math.abs(ridge-.36)*23);
      tile[k*4]=255*height[k];
      tile[k*4+3]=255*(.42*a+.24*b+.14*c+.2*noise(u,v,64,64));
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=at(x,y);
      tile[4*k+1]=128+490*(height[at(x-1,y)]-height[at(x+1,y)]);
      tile[4*k+2]=128+620*(height[at(x,y-1)]-height[at(x,y+1)]);
    }
  }
  const map=new T.DataTexture(new Uint8Array(tile.buffer),n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

export function geology({key,snow},grain){
  const mesa=key==='mesa',cape=key==='cape',forest=key==='forest'||key==='blossom';
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:erosion()});
  material.grain=grain;
  material.customProgramCacheKey=()=> 'geology-'+key;
  material.onBeforeCompile=shader=>{
    shader.uniforms.granules={value:grain};
    // UV follows each rock face. The same strata cross neighbouring faces
    // in world height. A fine second sample roughens the silhouette of snow
    // and scrub without making horizontal stripes along a contour.
    shader.vertexShader='varying vec3 stonePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stonePosition=position;
      #ifdef USE_INSTANCING
        stonePosition=(instanceMatrix*vec4(stonePosition,1.)).xyz;
      #endif
    `);
    shader.fragmentShader='uniform sampler2D granules; varying vec3 stonePosition;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <normal_fragment_maps>',`
      vec2 coord=vMapUv+vec2(stonePosition.y*${snow?'.009':'.0019'},0.);
      vec4 cuts=texture2D(map,coord);
      vec4 detail=texture2D(map,coord*3.71+vec2(.2,.37));
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 across=normalize(vec3(worldN.z+.0001,0.,-worldN.x));
      float ledge=abs(worldN.y)+.39*(cuts.a-.5)+.31*(detail.a-.5)+.22*(.5-cuts.r);
      float sunward=cuts.g-.5;
      float grit=texture2D(granules,coord*vec2(3.2,2.3)).g;
      float relief=.32+cuts.r*.92+detail.r*.26+clamp((grit-${mesa?'.32':'.14'})*.82,-.23,.33);
      relief*=.9+.16*smoothstep(.39,.52,cuts.r);
      ledge+=.24*(grit-.16);
      vec3 rock;
      #ifdef SANDSTONE
        float y=stonePosition.y+4.1*cuts.a+1.64*detail.r+.88*grit;
        y+=.025*stonePosition.x+.06*stonePosition.z;
        float bedding=smoothstep(.07,.14,fract(y*.27))*(1.-smoothstep(.77,.93,fract(y*.27)));
        rock=mix(vec3(.37,.101,.066),vec3(.79,.286,.141),.48+.24*sin(.52*y)+.19*bedding);
        rock=mix(rock,vec3(.86,.427,.213),smoothstep(.57,.91,ledge));
        relief*=.74+.14*bedding+.24*detail.a;
        rock*=vec3(1.,.94,.85)*(.76+.34*smoothstep(7.,65.,stonePosition.y));
      #elif defined(GLACIER)
        float ice=smoothstep(.32,.58,ledge+.54*(cuts.r-.48));
        rock=mix(vec3(.117,.176,.32),vec3(.93,.964,1.),ice);
        relief=mix(relief,1.,ice*.63);
      #else
        float growth=smoothstep(${forest?'.22,.45':cape?'.26,.5':'.28,.49'},ledge);
        vec3 leaves=mix(vec3(.011,.043,.029),vec3(.166,.271,.047),
          smoothstep(.18,.79,cuts.a+.8*(detail.a-.5)+.52*(detail.r-.5)));
        rock=mix(${cape?'vec3(.58,.445,.344)':'vec3(.56,.47,.39)'},leaves,growth);
        relief*=mix(.65,1.18,smoothstep(.29,.59,cuts.r));
        relief+=growth*.34*(detail.g-.5);
        #ifdef LIMESTONE
          // Soften the white face below the lookout. Cool, broken bands
          // of shadow run beneath shelves even beyond the shadow map.
          float bedding=stonePosition.y+.105*stonePosition.x-.07*stonePosition.z;
          float lip=fract(bedding*.097+.39*cuts.a+.14*detail.a);
          float recess=(1.-smoothstep(.12,.31,lip))*smoothstep(.0,.08,lip);
          float erosionShade=.7*(1.-smoothstep(.28,.51,cuts.r+.3*(detail.r-.5)))+.39*recess;
          rock=mix(rock,rock*vec3(.35,.44,.63),erosionShade*(1.-growth*.71));
          rock+=vec3(.027,.048,.074)*erosionShade;
        #endif
        // A cooler tree line behind the warm, exposed face. The unplanted
        // mountains beyond the spaceport pick up more of the blue sky.
        float cool=smoothstep(64.,435.,length(vViewPosition));
        rock=mix(rock,rock*vec3(.58,.82,1.12)+vec3(.018,.052,.091),cool*growth);
        ${key==='orbit'?'rock=mix(rock,vec3(.12,.21,.31),.77);':''}
      #endif
      worldN=normalize(worldN+across*(sunward*1.64+.38*(detail.g-.5))+vec3(0.,.52*(cuts.b-.5),0.));
      normal=normalize(mat3(viewMatrix)*worldN);
      diffuseColor.rgb*=rock*relief*(.66+.34*smoothstep(.0,27.,stonePosition.y));
      totalEmissiveRadiance=vec3(.019,.042,.077)*(.38+.68*relief);
    `);
  };
  if(snow)material.defines={GLACIER:1};
  if(mesa)material.defines={SANDSTONE:1};
  if(cape)material.defines={LIMESTONE:1};
  return material;
}
