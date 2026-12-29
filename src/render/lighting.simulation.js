import * as THREE from 'three';
import { RGBELoader } from '../../assets/RGBELoader.js';
import { canvasTexture, makeSunTex } from '../shared/textures.js';
import { trackBounds } from '../tracks/track-data.js';

export async function createLighting({ renderer, scene, camera, track, solo, LOWFX, livePreview=false }) {
  let dirLight, sunSprite;
  function makeSkyTex() {
    return canvasTexture(32, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.00, '#0d1c4a');
      gr.addColorStop(0.26, '#2a4c82');
      gr.addColorStop(0.38, '#5f7fa8');
      gr.addColorStop(0.46, '#d98d63');
      gr.addColorStop(0.52, '#ff8a4a');
      gr.addColorStop(0.62, '#e06a30');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  function buildEnvMap() {
    // tiny gradient-sky scene, prefiltered into a PBR environment so car
    // paint, rims and glass pick up real reflections
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 24, 16),
      new THREE.MeshBasicMaterial({ map: makeSkyTex(), side: THREE.BackSide, fog: false })
    );
    envScene.add(sky);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x6a5a40, fog: false })
    );
    ground.position.y = -3;
    envScene.add(ground);
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(7, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff2cc, fog: false })
    );
    sun.position.copy(SUN_DIR).multiplyScalar(40);
    envScene.add(sun);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const tex = pmrem.fromScene(envScene, 0.05).texture;
    pmrem.dispose();
    return tex;
  }

  function buildSky() {
    const skyGeo = new THREE.SphereGeometry(4200, 32, 18);
    const skyMat = new THREE.MeshBasicMaterial({
      map: makeSkyTex(), side: THREE.BackSide, fog: false, depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.name = 'sky';
    scene.add(sky);

    const sunMat = new THREE.SpriteMaterial({
      map: makeSunTex(), fog: false, depthWrite: false,
      transparent: true, blending: THREE.AdditiveBlending,
    });
    sunSprite = new THREE.Sprite(sunMat);
    sunSprite.scale.set(1350, 1350, 1);
    scene.add(sunSprite);

    // stars in the upper sky for the dusk mood
    const starPos = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.55 + Math.random() * 0.42;
      const r = 4100;
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      starPos[i * 3 + 1] = Math.sin(e) * r;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xdfe8ff, size: 2.6, sizeAttenuation: false,
      transparent: true, opacity: 0.75, fog: false, depthWrite: false,
    });
    scene.add(new THREE.Points(starGeo, starMat));
  }

  const SUN_DIR = new THREE.Vector3(.68,.255,.735).normalize();

  function buildLights() {
    const hemi = new THREE.HemisphereLight(0xb3bcfa, 0x4c3543, 0.76);
    scene.add(hemi);
    dirLight = new THREE.DirectionalLight(0xffb780, 2.68);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(LOWFX?1024:4096, LOWFX?1024:4096);
    const sc = dirLight.shadow.camera;
    sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48;
    sc.near = 40; sc.far = 900;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);
    scene.add(dirLight.target);

  }

  function buildClouds() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe6c4, transparent: true, opacity: 0.9, fog: true });
    const geo = new THREE.SphereGeometry(1, 7, 6);
    const box = trackBounds(track);
    const center = box.getCenter(new THREE.Vector2());
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const parts = 3 + (Math.random() * 3 | 0);
      for (let k = 0; k < parts; k++) {
        const m = new THREE.Mesh(geo, mat);
        const s = 40 + Math.random() * 70;
        m.scale.set(s, s * 0.38, s * 0.8);
        m.position.set((Math.random() - 0.5) * 160, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 90);
        g.add(m);
      }
      const ang = Math.random() * Math.PI * 2;
      const rad = 700 + Math.random() * 1800;
      g.position.set(center.x + Math.cos(ang) * rad, 330 + Math.random() * 260, center.y + Math.sin(ang) * rad);
      scene.add(g);
    }
  }

  let photoSky=false;
  try {
    const hdr=await new RGBELoader().loadAsync('./assets/sunset.hdr');
    hdr.mapping=THREE.EquirectangularReflectionMapping;
    scene.environment=hdr;
    if(!solo){
      const coast=await new THREE.TextureLoader().loadAsync('./assets/coast.jpg');
      coast.colorSpace=THREE.SRGBColorSpace;
      coast.mapping=THREE.EquirectangularReflectionMapping;
      // Use the open-water part of the panorama at the horizon. Nearby
      // buildings in the photo would otherwise appear to float over the track.
      const sky=new THREE.Mesh(new THREE.SphereGeometry(3400,96,48),new THREE.ShaderMaterial({
        uniforms:{coast:{value:coast},morning:{value:0}},side:THREE.BackSide,depthWrite:false,
        vertexShader:`varying vec3 ray;
        void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`uniform sampler2D coast;uniform float morning;
        varying vec3 ray;
        void main(){
          vec3 d=normalize(ray);
          float u=.613+.138*sin(atan(d.z,d.x)-.84);
          float v=.512+asin(d.y)/3.141593;
          vec3 c=texture2D(coast,vec2(u,v)).rgb;
          float haze=1.-smoothstep(.0,.105,d.y);
          vec3 blue=mix(vec3(.78,.87,.89),vec3(.14,.38,.75),smoothstep(0.,.66,d.y));
          vec3 day=mix(blue,vec3(1.),smoothstep(.2,.9,c.r)*.55);
          gl_FragColor=vec4(mix(mix(c*1.15,vec3(.68,.39,.276),haze*.47),day,morning),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      }));
      sky.name='sky';sky.renderOrder=-10;sky.frustumCulled=false;
      sky.onBeforeRender=()=>{sky.position.copy(camera.position);sky.updateMatrixWorld();};
      scene.add(sky);
    }
    photoSky=true;
  } catch (e) {
    buildSky();scene.environment=buildEnvMap();
  }
  if(livePreview&&photoSky)buildSky();
  buildLights();
  if(!photoSky&&!solo)buildClouds();
  return { dirLight, sunSprite, sun: SUN_DIR };
}
