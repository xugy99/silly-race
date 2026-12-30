import * as THREE from 'three';
import { canvasTexture } from '../shared/textures.js';

export function createParticles(scene, camera, gravel, sparkSize=.18) {
  let fx = null;
  function buildParticles() {
    const N = 300;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    pos.fill(-9999);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size:sparkSize,map:makeSmokeTex(),vertexColors:true,transparent:true,opacity:.96,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const trail=new THREE.BufferGeometry();
    trail.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*6),3));
    trail.setAttribute('color',new THREE.BufferAttribute(new Float32Array(N*6),3));
    const streaks=new THREE.LineSegments(trail,new THREE.LineBasicMaterial({
      vertexColors:true,toneMapped:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    }));
    streaks.frustumCulled=false;scene.add(streaks);
    fx={N,next:0,pos,col,vel:new Float32Array(N*3),life:new Float32Array(N),floor:new Float32Array(N),geo,trail};
  }

  function spawnFx(x, y, z, vx, vy, vz, r, g, b, life) {
    if (!fx) return;
    const k = fx.next;
    fx.next = (fx.next + 1) % fx.N;
    fx.pos[k * 3] = x; fx.pos[k * 3 + 1] = y; fx.pos[k * 3 + 2] = z;
    fx.vel[k * 3] = vx; fx.vel[k * 3 + 1] = vy; fx.vel[k * 3 + 2] = vz;
    fx.col[k * 3] = r; fx.col[k * 3 + 1] = g; fx.col[k * 3 + 2] = b;
    fx.life[k]=life;fx.floor[k]=y-.33;
  }

  function updateParticles(dt) {
    if (!fx) return;
    for (let k = 0; k < fx.N; k++) {
      if (fx.life[k] <= 0) continue;
      fx.life[k] -= dt;
      if(fx.life[k]<=0){
        fx.pos[k*3+1]=-9999;
        fx.trail.attributes.color.array.fill(0,k*6,k*6+6);
        continue;
      }
      fx.vel[k * 3 + 1] -= 9.81 * dt;
      fx.pos[k * 3] += fx.vel[k * 3] * dt;
      fx.pos[k * 3 + 1] += fx.vel[k * 3 + 1] * dt;
      fx.pos[k * 3 + 2] += fx.vel[k * 3 + 2] * dt;
      if(fx.pos[k*3+1]<fx.floor[k]){fx.pos[k*3+1]=fx.floor[k];fx.vel[k*3+1]*=-.36;}
      const fade=Math.min(1,fx.life[k]*6);
      for(let j=0;j<3;j++){
        const a=k*3+j,b=k*6+j;
        fx.trail.attributes.position.array[b]=fx.pos[a];
        fx.trail.attributes.position.array[b+3]=fx.pos[a]-fx.vel[a]*.035;
        fx.trail.attributes.color.array[b]=fx.col[a]*fade*1.9;
        fx.trail.attributes.color.array[b+3]=fx.col[a]*fade*.04;
      }
    }
    fx.trail.attributes.position.needsUpdate=fx.trail.attributes.color.needsUpdate=true;
    fx.geo.attributes.position.needsUpdate = true;
    fx.geo.attributes.color.needsUpdate = true;
  }

  /* ================= Exhaust smoke ================= */
  let fx2 = null;
  function makeSmokeTex() {
    return canvasTexture(64, 64, (g, w, h) => {
      const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.5)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    });
  }
  function buildSmoke() {
    const N = 260;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    pos.fill(-9999);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: gravel?2.4:1.55, map: makeSmokeTex(), vertexColors: true, transparent: true,
      opacity: gravel?.44:.24, depthWrite: false, fog: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    // Keep our own exhaust from filling the small rear-view camera.
    pts.layers.set(1);
    camera.layers.enable(1);
    fx2 = { N, next: 0, pos, col, vel: new Float32Array(N * 3), life: new Float32Array(N), geo };
  }

  function spawnSmoke(x, y, z, vx, vy, vz, r, g, b, life) {
    if (!fx2) return;
    const k = fx2.next;
    fx2.next = (fx2.next + 1) % fx2.N;
    fx2.pos[k * 3] = x; fx2.pos[k * 3 + 1] = y; fx2.pos[k * 3 + 2] = z;
    fx2.vel[k * 3] = vx; fx2.vel[k * 3 + 1] = vy; fx2.vel[k * 3 + 2] = vz;
    fx2.col[k * 3] = r; fx2.col[k * 3 + 1] = g; fx2.col[k * 3 + 2] = b;
    fx2.life[k] = life;
  }

  function updateSmoke(dt) {
    if (!fx2) return;
    for (let k = 0; k < fx2.N; k++) {
      if (fx2.life[k] <= 0) continue;
      fx2.life[k] -= dt;
      if (fx2.life[k] <= 0) { fx2.pos[k * 3 + 1] = -9999; continue; }
      fx2.vel[k * 3 + 1] += 2.2 * dt;                       // buoyant rise
      const drag = 1 - Math.min(0.9, 1.4 * dt);
      fx2.vel[k * 3] *= drag; fx2.vel[k * 3 + 2] *= drag;
      fx2.pos[k * 3] += fx2.vel[k * 3] * dt;
      fx2.pos[k * 3 + 1] += fx2.vel[k * 3 + 1] * dt;
      fx2.pos[k * 3 + 2] += fx2.vel[k * 3 + 2] * dt;
    }
    fx2.geo.attributes.position.needsUpdate = true;
    fx2.geo.attributes.color.needsUpdate = true;
  }

  const _smokeV = new THREE.Vector3();
  function emitSmokeFor(car, frac, dt) {
    if(car.kind==='mclaren')return;
    const V = car.v;
    car.smokeAcc += (gravel?.25:1)*(1.5 + 22 * frac) * (V.smoke / 10) * dt;
    while (car.smokeAcc >= 1) {
      car.smokeAcc -= 1;
      _smokeV.copy(car.exhaustV3);
      car.group.localToWorld(_smokeV);
      const yaw = car.group.rotation.y;
      const bfx = -Math.sin(yaw), bfz = -Math.cos(yaw);
      spawnSmoke(
        _smokeV.x, _smokeV.y, _smokeV.z,
        bfx * -2.5 + (Math.random() - 0.5) * 0.8,
        1.2 + Math.random() * 0.8,
        bfz * -2.5 + (Math.random() - 0.5) * 0.8,
        V.smokeCol[0], V.smokeCol[1], V.smokeCol[2],
        0.9 + Math.random() * 0.6);
    }
  }

  buildParticles();
  buildSmoke();
  function clear() {
  fx.life.fill(0);fx.pos.fill(-9999);fx.trail.attributes.color.array.fill(0);
    fx2.life.fill(0);fx2.pos.fill(-9999);
  }
  return { spawnFx, updateParticles, updateSmoke, emitSmokeFor, clear };
}
