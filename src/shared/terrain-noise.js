import { MathUtils } from 'three';
import { seeded } from './art.js';
const {lerp,smoothstep}=MathUtils;

// Seeded, continuous elevation noise. Both the rock cuttings and the far
// ridges use world coordinates, so the view also works in the rear mirror.
const noiseGrid=Float32Array.from({length:65536},seeded(714));
export function noise(x,z){
  const a=Math.floor(x),b=Math.floor(z);
  const u=smoothstep(x-a,0,1),v=smoothstep(z-b,0,1);
  const i=(a+256*b)&65535;
  return lerp(lerp(noiseGrid[i],noiseGrid[(i+1)&65535],u),
    lerp(noiseGrid[(i+256)&65535],noiseGrid[(i+257)&65535],u),v);
}
