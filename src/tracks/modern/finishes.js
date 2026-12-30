import * as T from 'three';
import {artBatches} from '../cartoon/shapes.js';
import {texture} from './relief.js';

// Stock boxes are shared by the pit, grandstand, service bays and timing
// rooms. Work in metres on each face so trim and large walls have the same
// panel pitch. Keep all finishes in the original instance draw.
function panels(key){
  const wood=key==='forest'||key==='alpine'||key==='blossom';
  const mat=new T.MeshStandardMaterial({roughness:.61,metalness:.18,envMapIntensity:.68});
  mat.map=texture(wood?'alpine/timber.webp':'concrete-diff.jpg');
  mat.customProgramCacheKey=()=>wood?'timber and glass':'panels and glass';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec4 panel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 extent=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec2 faceSize=abs(normal.x)>.5?extent.zy:abs(normal.y)>.5?extent.xz:extent.xy;
      panel=vec4(uv*faceSize,faceSize);
    `);
    shader.fragmentShader='varying vec4 panel;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 metres=panel.xy;
        vec2 dimensions=panel.zw;
        float band=metres.y/dimensions.y;
        float facade=smoothstep(1.65,4.,max(dimensions.x,dimensions.y));
        vec3 paint=diffuseColor.rgb;
        float windowSize=${wood?'smoothstep(.94,1.62,min(dimensions.x,dimensions.y))':'0.'};
        float glass=step(paint.r*1.9,paint.b)*smoothstep(.1,.17,paint.b)*step(paint.b,.39)*max(windowSize,facade);
        float timber=${wood?'step(1.9*paint.b,paint.r)*step(.013,paint.b)':'0.'};
        float pitch=mix(1.22,.23,timber);
        vec2 seam=metres/vec2(2.4,pitch);
        vec2 width=max(fwidth(seam),vec2(.001));
        vec2 lines=1.-smoothstep(vec2(.004),.013+width,abs(fract(seam+.5)-.5));
        lines*=1.-smoothstep(.08,.32,width);
        float grain=texture2D(map,metres*vec2(.156,.32)).r;
        float stain=clamp(.88+.56*grain,.78,1.17);
        float sheet=1.-max(lines.x,lines.y)*.46;
        diffuseColor.rgb*=mix(1.,stain*sheet,facade*(1.-glass));
        diffuseColor.rgb*=.78+.22*smoothstep(0.,.25,band);
        // Glass reflects open sky at the top. The floor slab and
        // interior leave a darker strip just behind each sill.
        vec3 pane=mix(vec3(.012,.03,.052),vec3(.087,.263,.412),smoothstep(.05,.94,band));
        pane*=.75+.22*sin(floor(metres.x*.9)*97.2);
        pane*=1.-.48*lines.x;
        diffuseColor.rgb=mix(diffuseColor.rgb,pane,glass);
        roughnessFactor=mix(.54+grain*.18,.21,glass)+.15*timber;
        vec2 rim=min(metres,dimensions-metres);
        float bevel=1.-smoothstep(0.,.04+fwidth(rim.y),rim.y);
        diffuseColor.rgb*=1.+.28*bevel;
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(.19,.38,glass)*(1.-timber);
        totalEmissiveRadiance+=glass*pane*.22;
      `);
  };
  return mat;
}

// These panels contain interior lighting. Add the sky reflected towards
// the viewer while retaining the drawn window grids and occupied floors.
function glazing(mat,key){
  const dusk=key==='neon'||key==='city';
  mat.customProgramCacheKey=()=> 'glazing-'+key;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 glassNormal,glassEye;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        glassNormal=normalMatrix*mat3(instanceMatrix)*normal;
        glassEye=-mvPosition.xyz;
      `);
    shader.fragmentShader='varying vec3 glassNormal,glassEye;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 N=normalize(glassNormal);
        vec3 V=normalize(glassEye);
        vec3 R=inverseTransformDirection(reflect(-V,N),viewMatrix);
        float fresnel=pow(1.-abs(dot(N,V)),3.);
        float horizon=smoothstep(.0,.53,R.y);
        float skyGap=.5+.5*sin(R.x*7.+R.z*3.);
        float elevation=.42+.58*smoothstep(.01,.8,vMapUv.y);
        vec3 skylight=mix(${dusk?'vec3(.088,.095,.27),vec3(.18,.34,.79)':'vec3(.11,.19,.32),vec3(.41,.65,.97)'},horizon);
        float reflection=(.25+.75*skyGap)*(.05+.32*fresnel+.15*horizon);
        outgoingLight=outgoingLight*(.73+.45*skyGap)+skylight*reflection*elevation;
        #include <opaque_fragment>
      `);
  };
}

export function venueBatches(scene,key,low){
  const stream=artBatches(scene,low);
  const wall=panels(key);
  const metal=new T.MeshStandardMaterial({metalness:.54,roughness:.37,side:T.DoubleSide});
  const wallNames=new Set(['grandstand structure','venue architecture','service buildings','skybridge','pit garage']);
  const metalNames=new Set(['folded portal','portal cladding','steel uprights','cantilever beams','deck braces','observation decks','launch fairings','radomes']);
  const windows=new Set(['glass towers','pit glazing','concourse glass','street galleries']);
  function batch(name,geometry,options={}){
    if(windows.has(name))glazing(options.material,key);
    if(wallNames.has(name))options.material=wall;
    if(metalNames.has(name))options.material=metal;
    if(name==='vaulted hangars'){
      options.material=new T.MeshStandardMaterial({roughness:.51,metalness:.31,side:T.DoubleSide});
      options.shadow=true;
    }
    return stream.batch(name,geometry,options);
  }
  return {batch,build:stream.build};
}
