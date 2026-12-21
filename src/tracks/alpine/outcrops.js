import * as T from 'three';
import { noise } from '../../shared/terrain-noise.js';

// Project cliff strata in metres. The small ledges, the valley mesh and
// the largest crags then share a scale, even across differently sized rocks.
export function snowAndStone(texture,vertexColors=false){
  const powder=texture('alpine/powder.webp');
  const material=new T.MeshStandardMaterial({
    map:texture('alpine/slate.webp'),vertexColors,envMapIntensity:.22,roughness:.91
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.powder={value:powder};
    shader.vertexShader='varying vec3 alpinePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        alpinePos=(instanceMatrix*vec4(position,1.)).xyz;
      #else
        alpinePos=position;
      #endif`);
    shader.fragmentShader='varying vec3 alpinePos; uniform sampler2D powder;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec3 n=inverseTransformDirection(normalize(vNormal),viewMatrix);
      vec3 p=alpinePos*.13;
      vec3 snow=texture2D(powder,p.xz*1.7).rgb;
      float shelf=texture2D(powder,p.xz*.32+p.y*.27).r;
      p.y+=.085*(shelf-.5)+.19*sin(p.x*.74+p.z*.38);
      vec3 faceX=texture2D(map,p.zy).rgb;
      vec3 faceZ=texture2D(map,p.xy).rgb;
      vec3 stone=mix(faceX,faceZ,smoothstep(-.2,.2,abs(n.z)-abs(n.x)));
      float deposit=smoothstep(.57,.85,n.y+.66*(shelf-.59)+.43*(snow.r-.54));
      diffuseColor.rgb*=mix(stone*.78,snow*1.17,deposit);
    `);
  };
  return material;
}

// Broad fractured slabs with uneven shelves. Deforming from local position
// keeps both sides of a shared edge together, including the ends of a slab.
export function outcrop(low){
  const cuts=low?3:5;
  const geo=new T.BoxGeometry(2,2,2,cuts,cuts+2,cuts);
  const v=geo.attributes.position;
  for(let k=0;k<v.count;k++){
    const x=v.getX(k),y=v.getY(k),z=v.getZ(k);
    const radius=(x**4+y**4+z**4)**(-.25);
    const r=radius*(.75+.27*noise(x*2.1+y*.78,z*2.2)-.19*y);
    const ledge=.31*noise(x*1.15,z*1.44)+.12*noise(x*5,z*4);
    v.setXYZ(k,x*r+.14*y,y*radius*.93+ledge-.21+.15*x-.08*z,z*r);
  }
  geo.computeVertexNormals();
  return geo;
}
