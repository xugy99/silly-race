import {exposeCircuit} from './exposure.js';
import * as T from 'three';
import {createSunRig} from '../../render/lighting.js';

// The environment and the shadow caster share one direction. Rebuild the
// reflection map only when a course is picked after the initial selection.
function direction(track,key,preview){
  // Grazing light across the circuit models the shoulders of a car and
  // throws nearby tree shadows into the racing line. Stay in world space.
  const side=preview||key==='forest'||key==='blossom'?-1:1;
  const up=preview?.83:key==='mesa'?.45:key==='city'?.65:key==='forest'?.57:key==='neon'?1.24:key==='cape'?.72:.81;
  const sun=track.right[0].clone().multiplyScalar(side)
    .addScaledVector(track.tan[0],preview?-.14:key==='mesa'?.29:key==='cape'?.27:.48);
  sun.y=up;
  return sun.normalize();
}

// Linear HDR radiance. Three prefilters this once on first use. A cool sky,
// broken horizon and dark ground give glass, exhausts and painted panels
// different reflection shapes without changing any imported material.
export function reflectionSky(key,sun,low,pitSide){
  const width=low?256:512,height=width/2;
  const pixels=new Uint16Array(width*height*4),half=T.DataUtils.toHalfFloat;
  const neon=key==='neon',city=key==='city',evening=key==='mesa';
  const zenith=new T.Color(neon?0x37316a:city?0x355495:0x537ec1);
  const horizon=new T.Color(neon?0xab99f7:city?0xffd1ba:evening?0xffd397:0xe6f5ff);
  const lower=new T.Color(key==='alpine'?0x677ca6:evening?0x5b372a:0x242c3d);
  const silhouette=new T.Color(neon?0x19133a:evening?0x67423a:0x1e3046);
  const sky=new T.Color(),value=new T.Color(),accent=new T.Color(),v=new T.Vector3();
  const contribution=new T.Color();
  const addLight=(color,power)=>value.add(contribution.copy(color).multiplyScalar(power));
  const warm=new T.Color(neon?0xa8d6ff:evening?0xffb670:0xfff4de);
  for(let i=0;i<width;i++){
    const phi=((i+.5)/width-.5)*2*Math.PI;
    const plot=Math.floor(phi*6);
    const roof=(neon||city?.38:key==='orbit'?.21:.27)+.09*Math.sin(plot*13.64)+.035*Math.sin(phi*41);
    const facade=(.56+.44*Math.cos(phi*5))**4;
    const cloudHeight=.56+.087*Math.cos(phi*5)+.035*Math.sin(phi*21);
    accent.setHex(neon?(plot%2?0x1eeaff:0xff36ac):city?0xffecd2:0xc0dcff);
    for(let j=0;j<height;j++){
      const theta=((j+.5)/height-.5)*Math.PI,c=Math.cos(theta),y=Math.sin(theta);
      v.set(c*Math.cos(phi),y,c*Math.sin(phi));
      sky.copy(horizon).lerp(zenith,Math.min(1,y*1.45)).multiplyScalar(neon?.32:.40);
      if(y<-.055)value.copy(lower).multiplyScalar(.14+.42*(-y));
      else if(y<roof){
        value.copy(silhouette).multiplyScalar(.55+facade*.84);
        if(y>0&&Math.cos((y-roof)*(neon?42:80))>.88)
          addLight(accent,facade*(neon?3.2:.32));
      }else{
        const facing=Math.max(0,v.dot(sun));
        value.copy(sky);
        // Soft cloud reflections and small direct sun highlights have
        // different widths, especially on a curved visor or exhaust lip.
        // Separate the hot disc and the broad sunlit part of the sky.
        // Keep the horizon dark so carbon at grazing angles stays dark.
        addLight(warm,.38*facing**11+56*facing**1250);
        if(!city&&!neon){
          const edge=Math.max(0,1-Math.abs(y-cloudHeight)*8);
          addLight(warm,edge*edge*(.26+2.68*facade));
        }
        if(neon&&y<roof+.021)addLight(accent,facade*4.8);
        // Long overhead gaps between roofs and trees catch on the
        // curved parts of the canopy and along the top of the wing.
        if(y>.49&&y<.84&&Math.abs(v.x+.32*v.z)<.052)addLight(accent,2.7);
      }
      // Down at axle level, the body and the crash barriers mask the
      // bottom of the sky. Avoid a continuous white strip in the
      // reflection off horizontal carbon and the glass canopy.
      if(y>0&&!neon)value.multiplyScalar(.16+.84*T.MathUtils.smoothstep(y,.29,.56));
      // The pit canopy runs along the grid. A dark fascia separates
      // its two rows of lights. Use a narrow, hot source for the
      // canopy and a softer one for the broad painted shoulder.
      if(pitSide&&y>.1){
        const side=v.dot(pitSide);
        if(side>.31){
          const slope=y/side;
          if(slope<.71)value.multiplyScalar(.32);
          const key=Math.max(0,1-Math.abs(slope-.76)*13);
          const returnStrip=Math.max(0,1-Math.abs(slope-1.13)*5);
          addLight(accent,10*key*key+2.1*returnStrip);
        }
      }
      const k=4*(j*width+i);
      pixels[k]=half(value.r);pixels[k+1]=half(value.g);pixels[k+2]=half(value.b);pixels[k+3]=half(1);
    }
  }
  const map=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;map.magFilter=map.minFilter=T.LinearFilter;
  map.name='Circuit sky '+key;map.needsUpdate=true;
  return map;
}

export function createLighting({scene,track,courseKey='lake',LOWFX,livePreview,renderer}){
  exposeCircuit(renderer,LOWFX);
  const sun=direction(track,courseKey,livePreview);
  scene.environment=reflectionSky(courseKey,sun,LOWFX,livePreview&&track.right[0]);
  return {...createSunRig(scene,sun,LOWFX),reflectionCourse:courseKey};
}

export function lightSet({scene,track,key,snow,urban,LOWFX,livePreview,sun,dirLight,reflectionCourse},light){
  sun.copy(direction(track,key,livePreview));
  if(reflectionCourse&&key!==reflectionCourse){
    scene.environment.dispose();
    scene.environment=reflectionSky(key,sun,LOWFX,livePreview&&track.right[0]);
  }
  // A single warm key, cool open sky and a weaker bounce off the circuit.
  // Keep exposure below the white bodywork's clipping point in daylight.
  dirLight.color.setHex(key==='neon'?0xffe8ff:light);
  dirLight.intensity=livePreview?5.36:key==='neon'?3.53:key==='mesa'?5.41:urban?4.02:snow?3.54:key==='forest'?5.94:5.19;
  dirLight.shadow.normalBias=.013;
  dirLight.shadow.bias=-.00008;
  const hemi=scene.children.find(o=>o.isHemisphereLight);
  hemi.color.setHex(urban?0xbdcdff:snow?0xd8e5ff:0xc1d6ff);
  hemi.groundColor.setHex(urban?0x66568d:snow?0x9aa6cb:key==='mesa'?0xb87868:0x665e68);
  hemi.intensity=urban?1.02:snow?.95:.83;
  // A narrow lateral return from the sky and stands. The reflection
  // map supplies the diffuse fill without a second overhead key.
  const fill=new T.DirectionalLight(key==='neon'?0xf4cdff:urban?0xb1ceff:0xfff2e6,
    urban?1.26:livePreview?1.1:key==='cape'?1.31:1.06);
  fill.position.copy(sun).multiplyScalar(-1);
  fill.position.y=livePreview?.51:.32;
  scene.add(fill);
}
