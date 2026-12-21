import * as T from 'three';
import {carbonWeave,suede} from './fabric.js';
import {canvas,surface} from './cockpit-parts.js';

// The exterior probe sees open sky in every direction. Inside, only rays
// through the windscreen and side glass should give a bright reflection.
// Work in car space so these highlights follow the wheel as it turns.
function windowLight(chassis,probe){
  const viewToCar={value:new T.Matrix4()};
  function align(renderer,scene,camera){
    viewToCar.value.copy(chassis.matrixWorld).invert().multiply(camera.matrixWorld);
  }
  function compile(shader){
    shader.uniforms.viewToCar=viewToCar;
    shader.uniforms.cabinEnv=probe;
    shader.fragmentShader=`
      uniform mat4 viewToCar;
      uniform samplerCube cabinEnv;
    `+shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      vec3 p=(viewToCar*vec4(-vViewPosition,1.)).xyz;
      vec3 n=mat3(viewToCar)*normal;
      vec3 ray=reflect(-geometryViewDir,normal);
      vec3 r=mat3(viewToCar)*ray;
      float blur=.025+.28*material.roughness;
      float roof=smoothstep(1.17,1.29,p.y);
      float frontY=p.y+(p.z+.87)*r.y/max(.08,-r.z);
      float sideY=p.y+(.72-sign(r.x)*p.x)*r.y/max(.08,abs(r.x));
      float front=smoothstep(.2,.55,-r.z)*smoothstep(.89-blur,.9+blur,frontY)
        *(1.-smoothstep(1.42-blur,1.42+blur,frontY));
      float side=smoothstep(.28,.64,abs(r.x))*smoothstep(.86-blur,.86+blur,sideY)
        *(1.-smoothstep(1.27-blur,1.27+blur,sideY));
      float glass=max(front,side)*(1.-roof);
      float sky=.6;
      #if NUM_HEMI_LIGHTS > 0
        sky=hemisphereLights[0].skyColor.g;
      #endif
      vec3 daylight=vec3(1.,.97,.94)*sky;
      vec3 scenery=textureCube(cabinEnv,inverseTransformDirection(ray,viewMatrix),
        4.*material.roughness).rgb;
      vec3 light=daylight*.76+min(scenery,vec3(2.))*1.45;
      float exposure=smoothstep(.44,.96,p.y);
      float wrap=.35+.46*max(n.y,0.)+.3*abs(n.x)+.25*max(-n.z,0.);
      reflectedLight.indirectDiffuse*=.23*exposure;
      reflectedLight.indirectDiffuse+=material.diffuseColor*daylight*wrap*(.28+.68*exposure);
      reflectedLight.indirectSpecular*=.09+.22*glass;
      vec3 spec=EnvironmentBRDF(normal,geometryViewDir,material.specularColor,
        material.specularF90,material.roughness);
      reflectedLight.indirectSpecular+=spec*light*glass*(.15+.85*exposure);
      // Broad highlights from the side glass and the bright horizon.
      float nv=clamp(dot(normal,geometryViewDir),0.,1.);
      float rim=pow(1.-nv,3.);
      float soft=pow(max(0.,dot(n,normalize(vec3(-.75,.84,.32)))),5.)
        +pow(max(0.,dot(n,normalize(vec3(.62,.78,.38)))),7.);
      reflectedLight.indirectSpecular+=daylight*(.005+.055*rim+.028*soft)
        *(.25+.75*exposure);
      // Keep the carbon twill visible under a grazing reflection.
      #ifdef USE_MAP
        float fibre=sampledDiffuseColor.g;
        float grain=mix(.62,1.24,fibre);
        reflectedLight.indirectSpecular*=grain;
        reflectedLight.directSpecular*=grain;
      #endif
      reflectedLight.directDiffuse*=.58;
      reflectedLight.directSpecular*=.55;
    `);
  }
  return material=>{
    material.onBeforeCompile=compile;
    material.onBeforeRender=align;
    return material;
  };
}

export function cockpitMaterials(chassis,probe){
  const finish=windowLight(chassis,probe);
  const weave=carbonWeave(),nap=suede();
  function paint(color,roughness=.45,metalness=.1,texture,strength=1){
    const m=finish(surface(color,roughness,metalness));
    if(texture){
      Object.assign(m,texture);
      m.normalScale.setScalar(strength);
    }
    return m;
  }
  const carbon=paint(0x706d70,.37,.25,weave,.65);
  const suedeRim=paint(0x403d3d,.91,0,nap,.47);
  const cloth=paint(0x3a5194,.8,0,nap,.52);
  const trim=paint(0x252329,.74,.03,nap,.47);
  const graphite=paint(0x29272a,.37,.42);
  const black=paint(0x111115,.54,.04);
  const alloy=paint(0xaaa6a4,.29,.76);
  const red=paint(0xb13227,.3,.41);
  const gold=paint(0xf7bf44,.59,.06,nap,.22);
  const blue=paint(0x2976b4,.29,.31);
  return {paint,finish,carbon,suedeRim,cloth,trim,graphite,black,alloy,red,gold,blue,nap,weave};
}

// Artwork is printed on the model. Keep the blue oval sharp at both
// dashboard and steering-wheel scale without another asset download.
export function insignia(materials){
  function print(w,h,draw){
    const {ctx,map}=canvas(w,h);
    draw(ctx);
    const m=materials.paint(0xffffff,.42,.13);
    m.map=map;m.alphaTest=.38;
    return m;
  }
  const ford=print(512,204,c=>{
    c.translate(256,102);
    for(const [w,h,color] of [[255,101,'#aaa9ad'],[249,96,'#0e1e36'],[239,88,'#ece7df'],[235,84,'#122d59']]){
      c.fillStyle=color;c.beginPath();c.ellipse(0,0,w,h,0,0,7);c.fill();
    }
    c.strokeStyle='#f6f5ed';c.lineWidth=8;c.lineCap='round';c.lineJoin='round';
    c.stroke(new Path2D('M-108 -12 C-158 -9 -133 -60 -78 -61 C-34 -63 0 -33 61 -50 C44 -30 5 -39 -15 -42 C-64 -27 -72 51 -125 56 C-163 61 -163 22 -132 22 M-96 6 Q-56 0 -34 -5 Q-16 -20 -29 -18 Q-42 -13 -29 0 M-83 18 Q-46 23 -16 -5 C-54 31 -28 56 -4 25 C15 1 -4 -19 -20 4 C-18 17 7 13 26 -7 L5 36 Q42 -18 50 -7 Q38 18 71 1 C45 27 55 51 81 26 C109 -4 100 -19 71 1 M138 -48 L88 28 Q85 48 119 18'));
  });
  const puma=print(512,200,c=>{
    c.translate(250,54);c.transform(1.5,0,-.26,1,0,0);
    c.fillStyle='#edeae5';c.font='900 106px Arial';c.fillText('PUMA',0,0);
    c.scale(.84,1);c.font='bold 95px Arial';
    c.fillText('Rally',-15,99);c.fillStyle='#e9362b';c.fillText('1',122,99);
  });
  return {ford,puma};
}
