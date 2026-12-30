import * as T from 'three';

// Three r160 exposes the custom display curve in this shader chunk. Only
// a renderer using CustomToneMapping calls it. The car shaders, textures,
// linear light accumulation and the other editions use their own defaults.
const identity='vec3 CustomToneMapping( vec3 color ) { return color; }';
const film=`
vec3 CustomToneMapping(vec3 color) {
  // Hold colour in the paint, leave room for highlights on white panels
  // and compress the top of the range smoothly, before sRGB encoding.
  float neutral=min(color.r,min(color.g,color.b));
  vec3 c=max(vec3(0.),color-min(.009,.18*neutral));
  c*=.87+.20*smoothstep(.0,.24,max(c.r,max(c.g,c.b)));
  c+=.19*(color-neutral);
  float peak=max(c.r,max(c.g,c.b));
  if(peak<.68)return c;
  float rolloff=.32/(.32+peak-.68);
  return mix(vec3(1.),c*((1.-.32*rolloff)/peak),.95+.05*rolloff);
}
`;

export function exposeCircuit(renderer,low){
  if(!renderer?.isWebGLRenderer||low||!renderer.capabilities.isWebGL2||
     !renderer.extensions.has('EXT_color_buffer_float'))return;
  // The speed pass needs a resolved depth buffer and two colour samples.
  // Some WebGL2 devices can render half float only without multisampling.
  const gl=renderer.getContext();
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
  if(!samples?.some(n=>n>=2))return;
  const chunks=T.ShaderChunk;
  if(chunks.tonemapping_pars_fragment.includes(identity)){
    chunks.tonemapping_pars_fragment=chunks.tonemapping_pars_fragment.replace(identity,film);
  }
  if(chunks.tonemapping_pars_fragment.includes(film))renderer.toneMapping=T.CustomToneMapping;
}
