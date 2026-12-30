import {exposeCircuit} from './exposure.js';
import * as T from 'three';
import {createSunRig} from '../../render/lighting.js';

// The environment and the shadow caster share one direction. Rebuild the
// reflection map only when a course is picked after the initial selection.
function direction(track,key,preview){
  const side=preview?-.98:key==='forest'?-1:1;
  const up=preview?1.39:key==='mesa'?.47:key==='city'?.83:key==='forest'?.73:key==='neon'?1.36:key==='cape'?.78:.94;
  const sun=track.right[0].clone().multiplyScalar(side)
    .addScaledVector(track.tan[0],preview?.61:key==='forest'?.38:key==='mesa'?.28:-.46);
  sun.y=up;
  return sun.normalize();
}

// Linear HDR radiance. Three prefilters this once on first use. A cool sky,
// broken horizon and dark ground give glass, exhausts and painted panels
// different reflection shapes without changing any imported material.
export function reflectionSky(key,sun,low){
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
    const roof=(neon||city?.29:.107)+.066*Math.sin(plot*13.64)+.03*Math.sin(phi*41);
    const facade=(.56+.44*Math.cos(phi*5))**4;
    const cloudHeight=.34+.14*Math.cos(phi*5)+.035*Math.sin(phi*21);
    accent.setHex(neon?(plot%2?0x1eeaff:0xff36ac):city?0xffecd2:0xc0dcff);
    for(let j=0;j<height;j++){
      const theta=((j+.5)/height-.5)*Math.PI,c=Math.cos(theta),y=Math.sin(theta);
      v.set(c*Math.cos(phi),y,c*Math.sin(phi));
      sky.copy(horizon).lerp(zenith,Math.min(1,y*1.45)).multiplyScalar(neon?.48:.67);
      if(y<-.055)value.copy(lower).multiplyScalar(.24+.28*(-y));
      else if(y<roof){
        value.copy(silhouette).multiplyScalar(.55+facade*.84);
        if(y>0&&Math.cos((y-roof)*(neon?42:80))>.88)
          addLight(accent,facade*(neon?3.2:.85));
      }else{
        const facing=Math.max(0,v.dot(sun));
        value.copy(sky);
        // Soft cloud reflections and small direct sun highlights have
        // different widths, especially on a curved visor or exhaust lip.
        addLight(warm,.53*facing**8+17*facing**312);
        if(!city&&!neon){
          const edge=Math.max(0,1-Math.abs(y-cloudHeight)*8);
          addLight(warm,edge*edge*(.45+2.9*facade));
        }
        if(y<roof+.042)addLight(accent,1.92*facade);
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
  scene.environment=reflectionSky(courseKey,sun,LOWFX);
  return {...createSunRig(scene,sun,LOWFX),reflectionCourse:courseKey};
}

export function lightSet({scene,track,key,snow,urban,LOWFX,livePreview,sun,dirLight,reflectionCourse},light){
  sun.copy(direction(track,key,livePreview));
  if(reflectionCourse&&key!==reflectionCourse){
    scene.environment.dispose();
    scene.environment=reflectionSky(key,sun,LOWFX);
  }
  // A single warm key, cool open sky and a weaker bounce off the circuit.
  // Keep exposure below the white bodywork's clipping point in daylight.
  dirLight.color.setHex(key==='neon'?0xffe8ff:light);
  dirLight.intensity=livePreview?4.2:key==='neon'?3.09:key==='mesa'?4.51:urban?3.62:snow?2.91:key==='cape'?4.73:4.13;
  dirLight.shadow.normalBias=.013;
  dirLight.shadow.bias=-.00008;
  const hemi=scene.children.find(o=>o.isHemisphereLight);
  hemi.color.setHex(urban?0xbdcdff:snow?0xd8e5ff:0xc3d8ff);
  hemi.groundColor.setHex(urban?0x66568d:snow?0x9aa6cb:key==='mesa'?0xb87868:0x867e87);
  hemi.intensity=urban?1.28:snow?1.01:.96;
  if(!urban){
    const bounce=new T.DirectionalLight(0xfff7f4,livePreview?1.19:.89);
    bounce.position.copy(track.tan[0]).multiplyScalar(livePreview?-.32:.41)
      .addScaledVector(track.right[0],livePreview?1:key==='forest'?1:-1);
    bounce.position.y=.48;
    scene.add(bounce);
  }else{
    // Stands on the unlit side of the avenue reflect the floodlights.
    const fill=new T.DirectionalLight(key==='neon'?0x8acaff:0xa9caff,1.36);
    fill.position.copy(sun).multiplyScalar(-1);fill.position.y=.24;
    scene.add(fill);
  }
}
