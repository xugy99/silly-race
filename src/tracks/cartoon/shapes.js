import * as T from 'three';
import { scatter } from '../../shared/art.js';

export const tau=2*Math.PI;
export const shift=(p,x,y,z)=>new T.Vector3(p.x+x,p.y+y,p.z+z);
export const tint=(color,f)=>new T.Color(color).multiplyScalar(f);
export const solid=(color=0xffffff)=>new T.MeshLambertMaterial({color,side:T.DoubleSide});

// A narrow band of sky bounce on curved silhouettes, warmer on the
// sunward edge. Leave road paint, signs and the cars on their own shaders.
function painted(){
  const material=solid();
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float lit=smoothstep(-.18,.76,dot(normal,directionalLights[0].direction));
        vec3 rim=mix(vec3(.045,.055,.095),vec3(.29,.218,.096),lit);
        outgoingLight+=rim*edge*edge*edge;
        outgoingLight+=vec3(.012,.011,.026)*(1.-lit);
      #endif
      #include <opaque_fragment>
    `);
  };
  return material;
}

// Sweep a painted cross section around the vertical axis. Shared vertices
// across the seam keep the highlights continuous, even on twisted profiles.
export function sculpt(steps,profile,shape=()=>{}){
  const positions=[],colors=[],indices=[];
  for(const [row,[y,radius,color]] of profile.entries()){
    for(let j=0;j<steps;j++){
      const a=tau*j/steps;
      const v={a,y,r:radius,c:new T.Color(color),x:0,z:0};
      shape(v,row);
      positions.push(v.x+v.r*Math.sin(a),v.y,v.z+v.r*Math.cos(a));
      colors.push(v.c.r,v.c.g,v.c.b);
      if(row){
        const l=(row-1)*steps+j,r=(row-1)*steps+(j+1)%steps;
        indices.push(l,r,l+steps,r,r+steps,l+steps);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// One instance stream per reusable shape. Only small props use distance
// culling. The skyline, tree line and buildings stay visible on long straights.
export function artBatches(scene,low){
  const groups=[],near=[];
  function batch(name,geometry,{shadow=false,material,range=0,distant=null}={}){
    const rows=[];
    const paint=material??(geometry.attributes.color?painted():solid());
    paint.vertexColors=!!geometry.attributes.color;
    groups.push({name,geometry,paint,shadow,range,distant,rows});
    return (p,x,y,z,yaw=0,color=0xffffff)=>rows.push([p.x,p.y,p.z,x,y,z,yaw,color]);
  }
  function build(){
    for(const {name,geometry,paint,shadow,range,distant,rows} of groups){
      if(!rows.length)continue;
      const cells=new Map();
      const size=range?130:360;
      const split=range||rows.length*geometry.attributes.position.count>14000;
      for(const r of rows){
        const cell=split?Math.floor(r[0]/size)+','+Math.floor(r[2]/size):'all';
        if(!cells.has(cell))cells.set(cell,[]);
        cells.get(cell).push(r);
      }
      for(const items of cells.values()){
        const first=scene.children.length;
        scatter(scene,geometry,paint,items,shadow&&!low);
        for(const mesh of scene.children.slice(first)){
          mesh.name=name;
          if(range||distant){
            mesh.computeBoundingSphere();
            const {center,radius}=mesh.boundingSphere;
            near.push({mesh,center,geometry,distant,limit:(radius+range*(low?.7:1))**2});
          }
        }
      }
    }
    return p=>{
      for(const {mesh,center,limit,geometry,distant} of near){
        const close=center.distanceToSquared(p)<limit;
        if(distant)mesh.geometry=close?geometry:distant;
        else mesh.visible=close;
      }
    };
  }
  return {batch,build};
}
