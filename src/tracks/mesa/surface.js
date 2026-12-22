import * as T from 'three';
import { ribbon } from '../road-geometry.js';
import { bankHeight } from '../event-detail.js';

export function texture(name,normal=false){
  const map=new T.TextureLoader().load('./assets/mesa/'+name+'.webp');
  map.wrapS=map.wrapT=T.RepeatWrapping;
  if(!normal)map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=normal?2:4;
  return map;
}

export function stoneMaterial(name,color){
  return new T.MeshStandardMaterial({
    color,vertexColors:true,map:texture(name),normalMap:texture(name+'-normal',true),
    normalScale:new T.Vector2(.85,.85),roughness:.93,envMapIntensity:.34
  });
}

// Match the sampled road at the inner edge and the valley floor at the toe.
export function bank(track,i,d,side){
  return bankHeight(track,i,d,side)+.018*(1-d);
}

// Bake short contact shadows into road coordinates. Keep the long
// direction periodic so shrubs at the finish cast across the start.
export function contactMap(track,width){
  const cols=128,rows=4096;
  const data=new Uint8Array(cols*rows).fill(255);
  const map=new T.DataTexture(data,cols,rows,T.RedFormat);
  map.wrapT=T.RepeatWrapping;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  function shade(x,s,r){
    const u=cols*(.5+x/(2*(width+16)))-.5,v=rows*s/track.N-.5;
    const rx=Math.max(1,r*cols/(2*(width+16))),ry=Math.max(.95,r*rows/track.length);
    for(let y=Math.floor(v-ry);y<=v+ry;y++)for(let i=Math.max(0,Math.floor(u-rx));i<=Math.min(cols-1,u+rx);i++){
      const weight=Math.max(0,1-((i-u)/rx)**2-((y-v)/ry)**2);
      const k=((y+rows)%rows)*cols+i;
      data[k]=Math.max(68,data[k]*(1-.59*weight));
    }
  }
  return {map,shade};
}

export function buildSurface(scene,track,width,contact){
  const loose=texture('loose'),normals=texture('loose-normal',true);
  const road=stoneMaterial('road',0xfff4ed);
  // The ribbon closes after an integer number of five-metre tiles.
  // Make every additional texture frequency close there as well.
  const repeats=Math.round(track.length/5);
  const frequency=scale=>(Math.round(repeats*scale)/repeats).toFixed(9);
  road.onBeforeCompile=shader=>{
    shader.uniforms.contacts={value:contact};
    shader.uniforms.loose={value:loose};
    shader.uniforms.stones={value:normals};
    shader.vertexShader='attribute vec2 path; varying vec2 line;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nline=path;');
    shader.fragmentShader='uniform sampler2D loose,stones,contacts; varying vec2 line;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 uv=vMapUv;
        vec3 sand=texture2D(map,uv).rgb;
        vec2 stonesUV=uv*vec2(1.26,${frequency(1.26)});
        vec3 gravel=texture2D(loose,stonesUV).rgb*vec3(1.19,1.53,1.84);
        float grain=texture2D(loose,uv*vec2(.18,${frequency(.18)})).g;
        float drift=texture2D(loose,uv*vec2(1.16,${frequency(.083)})).r;
        float verge=smoothstep(3.8,7.3,abs(line.x)+2.6*(grain-.1));
        float x=line.x-line.y+.30*(drift-.2);
        float rut=abs(abs(x)-.84);
        float wear=1.-smoothstep(.05,.32,rut);
        float groove=1.-smoothstep(.01,.065,abs(rut-.11));
        float trail=1.-smoothstep(.05,.29,abs(abs(x+2.54)-.84));
        float mixAmount=clamp(.35+.38*verge+.60*grain-.19*wear-.1*trail,.08,.96);
        vec3 dirt=mix(sand,gravel,mixAmount);
        float rut2=abs(abs(x-2.25+.28*sin(uv.y*${frequency(.33/(2*Math.PI))}*6.2831853))-.84);
        float secondary=1.-smoothstep(.04,.4,rut2);
        dirt*=.74+.74*grain+.59*drift-.18*wear-.11*groove-.13*trail-.1*secondary;
        vec2 groundUV=vec2(.5+line.x/${(2*(width+16)).toFixed(2)},uv.y/${repeats}.0);
        diffuseColor.rgb*=dirt*texture2D(contacts,groundUV).r;
      `)
      .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll(
        'texture2D( normalMap, vNormalMapUv )',
        'mix(texture2D(normalMap,vNormalMapUv),texture2D(stones,stonesUV),mixAmount)'));
  };
  // A single mesh keeps UVs and normals continuous across both shoulders.
  const path=[];
  const surface=ribbon(scene,track,80,(i,u)=>{
    const col=u*80-40,side=Math.sign(col);
    const d=Math.max(0,Math.abs(col)-22)/18;
    const x=d?side*(width+16*d):width*col/22;
    const racingLine=.52*Math.sin(12*Math.PI*i/track.N)+1.9*Math.tanh(track.kSmooth[i]*75);
    path.push(x,racingLine);
    return [x,d?bank(track,i,d,side):0,x/5,1-.21*d];
  },road);
  surface.name='racing-surface';
  surface.geometry.setAttribute('path',new T.Float32BufferAttribute(path,2));

  return valley(scene,track,loose);
}

// Wind-scoured flats between the buttes. Leave the full road and banks
// plus one grid diagonal clear, including where the route doubles back.
function valley(scene,track,loose){
  const cells=240,stride=cells+1,step=9,size=cells*step;
  const x0=370-size/2,z0=-120-size/2;
  const base=new T.PlaneGeometry(size,size,cells,cells).rotateX(-Math.PI/2);
  base.translate(370,0,-120);
  const {position,uv}=base.attributes;
  const clearance=new Float32Array(position.count).fill(84);
  for(const point of track.pos){
    const u=Math.round((point.x-x0)/step),v=Math.round((point.z-z0)/step);
    for(let j=v-10;j<=v+10;j++)for(let i=u-10;i<=u+10;i++){
      const k=j*stride+i;
      const d=Math.hypot(position.getX(k)-point.x,position.getZ(k)-point.z);
      clearance[k]=Math.min(clearance[k],d);
    }
  }
  const colors=[];
  for(let k=0;k<position.count;k++){
    const x=position.getX(k),z=position.getZ(k);
    const rise=T.MathUtils.smoothstep(clearance[k],36,84);
    const ridge=1.9*Math.sin(x*.069+z*.017)+1.5*Math.cos(z*.097)+.69*Math.sin(x*.24-z*.16);
    position.setY(k,-.13+rise*(4.1+ridge));
    uv.setXY(k,x/7,z/7);
    const tint=1+.22*Math.sin(x*.21+z*.3)+.11*ridge;
    colors.push(tint,tint*1.31,tint*1.57);
  }
  base.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  base.computeVertexNormals();
  const floor=new T.Mesh(base,new T.MeshStandardMaterial({map:loose,roughness:1,vertexColors:true}));
  floor.receiveShadow=true;scene.add(floor);

  // Interpolate the same pair of triangles for the roots of distant scrub.
  return (x,z)=>{
    const u=(x-x0)/step,v=(z-z0)/step;
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,k=j*stride+i;
    const a=position.getY(k),b=position.getY(k+1),c=position.getY(k+stride),d=position.getY(k+stride+1);
    return s+t<=1?a*(1-s-t)+b*s+c*t:d*(s+t-1)+b*(1-t)+c*(1-s);
  };
}
