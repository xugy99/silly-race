import * as THREE from 'three';
import { canvasTexture } from '../shared/textures.js';

// One soft sun, generous sky fill and inexpensive procedural reflection
// colors. No panoramic image, HDR fetch or moving per-car reflection probe.
export async function createLighting({ renderer, scene, LOWFX }) {
  const sun=new THREE.Vector3(-.43,.84,.36).normalize();
  const skyMap=canvasTexture(32,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#4b9be9');g.addColorStop(.48,'#a8dff5');
    g.addColorStop(.52,'#bfd7e5');g.addColorStop(1,'#9ec96f');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  skyMap.colorSpace=THREE.SRGBColorSpace;
  const envScene=new THREE.Scene();
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(24,16,10),
    new THREE.MeshBasicMaterial({map:skyMap,side:THREE.BackSide}));
  envScene.add(sphere);
  const softbox=new THREE.Mesh(new THREE.SphereGeometry(5,12,8),
    new THREE.MeshBasicMaterial({color:0xfff9df}));
  softbox.position.copy(sun).multiplyScalar(15);envScene.add(softbox);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const target=pmrem.fromScene(envScene,.12);
  scene.environment=target.texture;pmrem.dispose();
  sphere.geometry.dispose();sphere.material.dispose();softbox.geometry.dispose();softbox.material.dispose();skyMap.dispose();
  return createSunRig(scene,sun,LOWFX);
}

export function createSunRig(scene,sun,LOWFX){
  const hemi=new THREE.HemisphereLight(0xe0f5ff,0x9fbb77,1.65);
  scene.add(hemi);
  const dirLight=new THREE.DirectionalLight(0xfff5dc,2.2);
  dirLight.position.copy(sun).multiplyScalar(120);
  dirLight.castShadow=!LOWFX;
  const sc=dirLight.shadow.camera;
  sc.left=-38;sc.right=38;sc.top=38;sc.bottom=-38;sc.near=300;sc.far=460;
  dirLight.shadow.mapSize.set(LOWFX?512:2048,LOWFX?512:2048);
  dirLight.shadow.bias=-.0003;dirLight.shadow.normalBias=.02;
  scene.add(dirLight,dirLight.target);
  scene.background=new THREE.Color(0x73c7f1);
  return {dirLight,sunSprite:undefined,sun};
}
