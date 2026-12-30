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
    // A valley filled with air still has a clear summit. Use optical
    // depth along the view ray with a shorter path through dense air at
    // altitude. Distant stone keeps the contrast of the lit upper faces.
    shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float high=smoothstep(${snow?'110.,390.':mesa?'15.,132.':'21.,163.'},stonePosition.y);
        float path=length(vViewPosition)*fogDensity;
        float depth=path*(1.13-.64*high);
        float air=1.-exp(-depth*(.58+.24*depth));
        vec3 mist=mix(fogColor,vec3(${mesa?'1.,.67,.52':snow?'.71,.82,1.':'.49,.69,.97'}),high*.64);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,air);
      #endif
    `);
    shader.fragmentShader='uniform sampler2D granules; varying vec3 stonePosition;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <normal_fragment_maps>',`
      vec2 coord=vMapUv+vec2(stonePosition.y*${snow?'.0013':'.0019'},0.);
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
        float seam=.5+.5*sin(.255*y+1.3*cuts.a);
        float cap=smoothstep(.68,.94,seam);
        rock=mix(rock,vec3(.245,.084,.074),.52*cap);
        rock*=vec3(.85,.85,.92)+vec3(.48,.33,.19)*smoothstep(.39,.74,cuts.r);
        relief*=.64+.24*bedding+.32*detail.a;
        rock*=vec3(1.,.94,.85)*(.76+.34*smoothstep(7.,65.,stonePosition.y));
      #elif defined(GLACIER)
        // Snow accumulates in the channels between outcrops. Broad
        // diagonal veins remain visible even at the last bend.
        vec2 valley=vec2(dot(stonePosition.xz,vec2(.008,-.011)),stonePosition.y*.006);
        vec4 stone=texture2D(map,valley+cuts.ar*.09);
        float deposit=ledge+.82*(stone.a-.48)+.57*(cuts.r-.5);
        float ice=smoothstep(.42,.57,deposit);
        rock=mix(vec3(.071,.112,.217),vec3(1.08,1.16,1.32),ice);
        rock+=vec3(.19,.23,.31)*smoothstep(.52,.84,deposit);
        relief=mix(relief,1.,ice*.64);
        sunward+=.69*(stone.g-.5);
      #else
        float growth=smoothstep(${forest?'.22,.45':cape?'.42,.70':'.28,.49'},ledge);
        vec3 leaves=mix(vec3(.011,.043,.029),vec3(.166,.271,.047),
          smoothstep(.18,.79,cuts.a+.8*(detail.a-.5)+.52*(detail.r-.5)));
        rock=mix(${cape?'vec3(.58,.445,.344)':'vec3(.56,.47,.39)'},leaves,growth);
        relief*=mix(.65,1.18,smoothstep(.29,.59,cuts.r));
        relief+=growth*.34*(detail.g-.5);
        #ifndef LIMESTONE
          float breakLine=.5+.5*cos(stonePosition.y*.2+2.4*cuts.a+.031*stonePosition.z+.021*stonePosition.x);
          float pocket=smoothstep(.48,.78,detail.a+.43*cuts.r+.21*breakLine);
          float cover=(1.-growth)*pocket*smoothstep(.06,.46,ledge+.12*breakLine);
          rock=mix(rock,leaves,cover);
          relief*=.78+.45*smoothstep(.12,.77,breakLine+.22*(cuts.r-.5));
        #endif
        ${key==='lake'?`
          // Lake limestone is exposed in broad cuts beneath the trees.
          // Follow the tilted beds through the whole bluff, rather than
          // shrinking the pattern on each smaller foothill.
          vec2 seam=vec2(dot(stonePosition.xz,vec2(.009,-.012)),stonePosition.y*.011);
          vec4 bed=texture2D(map,seam+detail.aa*.047);
          float height=stonePosition.y+.044*stonePosition.x-.032*stonePosition.z;
          float face=1.-smoothstep(.51,.88,abs(worldN.y)+.32*(bed.a-.5));
          float shelf=.5+.5*sin(height*.24+bed.r*2.8+cuts.a+4.7*bed.a);
          float bare=smoothstep(.41,.68,face*.57+.4*shelf+.69*(bed.a-.5));
          bare*=smoothstep(8.,24.,stonePosition.y);
          vec3 limestone=vec3(.72,.56,.47)*(.61+.77*bed.r);
          rock=mix(leaves*(.73+bed.a*.71),limestone,bare);
          growth=1.-bare;
          relief*=mix(.71,1.36,smoothstep(.34,.64,bed.r+.13*(shelf-.5)));
          sunward+=.86*(bed.g-.5);
        `:''}
        #ifdef LIMESTONE
          // Near the water a bed is a few metres thick. Use the same
          // scale on the spurs and the taller faces above them. The
          // soil collects in the creases, leaving the ledges exposed.
          vec2 bedUV=vec2(dot(stonePosition.xz,vec2(.052,.043)),stonePosition.y*.037);
          vec4 bed=texture2D(map,bedUV+vec2(.08*cuts.r,.052*detail.a));
          float nearFace=1.-smoothstep(260.,540.,length(vViewPosition));
          float crack=(1.-smoothstep(.29,.48,bed.r))*nearFace;
          // Scrub takes hold just above a recessed seam. Break the
          // bright face into larger bare slabs and deep green pockets.
          float roots=nearFace*smoothstep(.19,.5,ledge)*smoothstep(.53,.7,bed.a+.38*(cuts.a-.5));
          rock=mix(rock,leaves,roots*.86);
          relief*=1.+nearFace*(.49*(bed.r-.5)+.34*(bed.a-.5));
          sunward+=nearFace*.48*(bed.g-.5);
          rock*=1.-vec3(.48,.36,.24)*crack;
          // Cool, broken bands run beneath shelves beyond the shadow map.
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
        rock=mix(rock,rock*vec3(.68,.82,1.02)+vec3(.013,.026,.051),cool*growth);
        ${key==='orbit'?'rock=mix(rock,vec3(.12,.21,.31),.77);':''}
      #endif
      worldN=normalize(worldN+across*(sunward*1.64+.38*(detail.g-.5))+vec3(0.,.52*(cuts.b-.5),0.));
      normal=normalize(mat3(viewMatrix)*worldN);
      diffuseColor.rgb*=rock*relief*(.66+.34*smoothstep(.0,27.,stonePosition.y));
      // Deep creases receive much less skylight than open slopes.
      float openSky=smoothstep(.0,.62,ledge+.38*(cuts.r-.5));
      totalEmissiveRadiance=vec3(.014,.031,.051)*(.18+.87*openSky)*relief;
    `);
  };
  if(snow)material.defines={GLACIER:1};
  if(mesa)material.defines={SANDSTONE:1};
  if(cape)material.defines={LIMESTONE:1};
  return material;
}
