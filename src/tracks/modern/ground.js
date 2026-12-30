import * as T from 'three';

// Bake slow changes in ground light from the instance footprints. This
// survives beyond the small moving shadow map. Work only on the land,
// runoff and water. The road and vehicles keep their own moving shadows.
export function groundField({mid,span,sun,key}){
  const n=1024,size=Math.max(span.x,span.y)+310,scale=n/size;
  const data=new Uint8Array(n*n*2);
  const origin=new T.Vector2(mid.x-size*.5,mid.y-size*.5);
  const map=new T.DataTexture(data,n,n,T.RGFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  const placement=new T.Vector3(origin.x,origin.y,1/size);
  function stamp(x,z,rx,rz,opacity,channel){
    const u=(x-origin.x)*scale,v=(z-origin.y)*scale;
    const w=rx*scale,h=rz*scale;
    const x0=Math.max(0,Math.floor(u-w)),x1=Math.min(n,Math.ceil(u+w));
    const z0=Math.max(0,Math.floor(v-h)),z1=Math.min(n,Math.ceil(v+h));
    for(let j=z0;j<z1;j++){
      const y=((j+.5-v)/h)**2;
      for(let i=x0;i<x1;i++){
        const k=2*(j*n+i)+channel;
        const falloff=1-y-((i+.5-u)/w)**2;
        if(falloff>0)data[k]=Math.max(data[k],opacity*falloff*falloff);
      }
    }
  }
  const footprints=new Set(['grandstand structure','venue architecture','service buildings','pit garage',
    'glass towers','street galleries','trunks','ground cover','rock cut','valley forest','talus','eroded shelves']);
  function bake(scene){
    const matrix=new T.Matrix4(),p=new T.Vector3(),extent=new T.Vector3();
    for(const mesh of scene.children){
      const name=mesh.name;
      if(!mesh.isInstancedMesh||!footprints.has(name))continue;
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        p.setFromMatrixPosition(matrix);extent.setFromMatrixScale(matrix);
        if(name==='trunks'||name==='valley forest'||name==='ground cover'){
          const r=extent.y*(name==='ground cover'?1.41:.63);
          stamp(p.x,p.z,r,r,162,0);
          if(name==='trunks'&&sun.y>.1){
            // Carry a broad penumbra beyond the moving shadow camera.
            // The foliage inside its range casts the detailed shadow.
            const radius=extent.x*(key==='forest'||key==='alpine'?.33:.59);
            for(const t of [.44,.68,.82]){
              const d=extent.y*t/sun.y;
              stamp(p.x-d*sun.x,p.z-d*sun.z,radius,radius,172,0);
            }
          }
        }else if(name==='rock cut'||name==='talus'||name==='eroded shelves'){
          const r=extent.x*(name==='eroded shelves'?1.31:2.24);
          stamp(p.x,p.z,r,r,216,0);
          if(name==='rock cut'&&p.y<0)stamp(p.x,p.z,extent.x*1.92,extent.z*1.92,255,1);
        }else if(extent.y>1.6&&extent.x*extent.z>15){
          const a=Math.abs(matrix.elements[0])/extent.x,b=Math.abs(matrix.elements[2])/extent.x;
          const w=a*extent.x+b*extent.z,h=b*extent.x+a*extent.z;
          stamp(p.x,p.z,4+.92*w,4+.92*h,209,0);
          if(key==='orbit'&&extent.y>6){
            // The service apron extends well past the moving sun map.
            // Project the building footprint across it towards the shade.
            const reach=extent.y*.81/sun.y;
            stamp(p.x-sun.x*reach,p.z-sun.z*reach,.86*w,.86*h,208,0);
          }
        }
      }
    }
    map.needsUpdate=true;
  }
  function attach(material,apply){
    material.field=map;
    material.onBeforeCompile=shader=>{
      shader.uniforms.footprints={value:map};
      shader.uniforms.groundPlacement={value:placement};
      shader.vertexShader='varying vec2 groundXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ngroundXZ=(modelMatrix*vec4(position,1.)).xz;');
      shader.fragmentShader='varying vec2 groundXZ;uniform sampler2D footprints;uniform vec3 groundPlacement;\n'+shader.fragmentShader;
      apply(shader);
    };
  }
  return {attach,bake};
}

export function groundDetail(mesh,map,{field,key,snow,urban},verge=false){
  const {uv,position}=mesh.geometry.attributes;
  // Keep distance from the track edge before switching to world UVs.
  // The forest gravel and the grass share this strip under the rail.
  if(verge){
    const width=new Float32Array(uv.count);
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i);
      width[i]=key==='lake'||key==='cape'?u*18:u<=.25?6*u:1.5+(u-.25)*22;
    }
    mesh.geometry.setAttribute('vergeWidth',new T.BufferAttribute(width,1));
  }
  for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)/9,position.getZ(i)/9);
  mesh.material.map=map;
  const apron=urban||key==='orbit';
  const centre=snow?.555:key==='mesa'?.068:apron?.546:.22;
  mesh.material.customProgramCacheKey=()=> 'runoff-'+key+verge;
  field.attach(mesh.material,shader=>{
    if(verge){
      shader.vertexShader='attribute float vergeWidth;varying float toRoad;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n toRoad=vergeWidth;');
      shader.fragmentShader='varying float toRoad;\n'+shader.fragmentShader;
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float grain=texture2D(map,vMapUv).g;
      float patches=texture2D(map,vMapUv*.149).g;
      float occlusion=texture2D(footprints,(groundXZ-groundPlacement.xy)*groundPlacement.z).r;
      float change=(grain-${centre})*${snow?'.64':apron?'.5':'1.75'}+(patches-${centre})*${snow?'.58':apron?'.4':'1.42'};
      diffuseColor.rgb*=clamp(.94+change,.39,1.66)*mix(vec3(1.),vec3(.15,.24,.39),occlusion);
      ${verge?`
        // Diffuse contact with the steel follows the shoulder in metres.
        // Wind and runoff leave a broken bank of fine stone under it.
        float bank=abs(toRoad-1.66);
        float depression=1.-smoothstep(.02,.59,bank);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.49,.61),depression);
        ${key==='forest'||key==='mesa'||key==='blossom'?`
          float scatter=texture2D(map,vMapUv*3.84).r;
          float edge=toRoad-.71*(patches-${centre})-.68*(scatter-.16);
          float gravel=1.-smoothstep(.21,.85,edge);
          vec3 dirt=vec3(${key==='mesa'?'.44,.178,.072':'.37,.244,.155'});
          diffuseColor.rgb=mix(diffuseColor.rgb,dirt*clamp(.65+change+scatter*2.6,.21,1.91),gravel*.87);
        `:''}
      `:''}
      ${key==='orbit'&&verge?`
        // A worn shoulder separates the circuit from the trolley lane.
        float concrete=smoothstep(4.2,5.1,toRoad);
        float lane=1.-smoothstep(.05,.12+fwidth(toRoad),abs(toRoad-5.53));
        diffuseColor.rgb*=mix(vec3(.56,.62,.69),vec3(1.14,1.1,1.04),concrete);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.5,.125),lane*.74);
      `:''}
      ${apron?`
        vec2 joint=groundXZ/6.;
        vec2 line=1.-smoothstep(vec2(0.),.003+fwidth(joint),abs(fract(joint+.5)-.5));
        diffuseColor.rgb*=1.-max(line.x,line.y)*.39*(1.-smoothstep(.12,.34,length(fwidth(joint))));
      `:snow?'':'diffuseColor.g*=1.+.26*change;'}
    `);
  });
}
