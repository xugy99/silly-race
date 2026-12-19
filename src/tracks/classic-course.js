import * as THREE from 'three';
import { clamp, lerp } from '../shared/math.js';
import { canvasTexture, noiseFill } from '../shared/textures.js';
import { COURSES } from './courses.mjs';
import { buildRoadGeometry, buildWallGeometry } from './road-geometry.js';
import { surfaceMaps, buildWoodland } from './track-detail.js';
import { buildGravel, buildMidnight, addRoadFurniture } from './landscapes.js';
import { raceCrews, rallyEdges, nightDetails } from './event-detail.js';
import { attractions } from './attractions.js';
import { gravelMarks } from '../render/gravel-marks.js';
import { wetAsphalt } from '../render/race-views.js';
import { trackBounds } from './track-data.js';

export function buildClassicCourse({
  scene, renderer, track, courseKey, CFG, LOWFX, gravel, night, conditions,
  dirLight, sunSprite, sun: SUN_DIR, gridSlot, GRID_SIZE, startLights
}) {
  const { farFromTrack, sToIdx } = track;
  const rain=conditions.weather==='rain';
  let tireMarks, cityRoad, lifts, headlights;
  function makeGrassTex() {
    return canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#4d7c40'; g.fillRect(0, 0, w, h);
      noiseFill(g, w, h, 6500, ['#55884a', '#446e38', '#5d9150', '#3d6432', '#679a58'], 0.2, 0.7);
    }, 260, 260);
  }

  function makeBarrierTex() {
    // Keep the upload dimensions fixed when the concrete photo finishes loading.
    return canvasTexture(1536, 256, (g, w, h) => {
      g.scale(6,4);
      w=256;h=64;
      g.fillStyle = '#d9d9de'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b9bcc4';
      for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 3, h);
      g.fillStyle = '#c7c7cc'; g.fillRect(0, h - 10, w, 10);
      g.fillStyle = '#d21e1e'; g.fillRect(0, 0, w, 9);
      noiseFill(g, w, h, 500, ['#c9c9ce', '#e4e4e8'], 0.15, 0.5);
    });
  }

  function makeCheckerTex() {
    return canvasTexture(256, 64, (g, w, h) => {
      const cw = w / 16, ch = h / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
        g.fillStyle = (x + y) % 2 === 0 ? '#f2f2f2' : '#141414';
        g.fillRect(x * cw, y * ch, cw, ch);
      }
    });
  }

  function makeBannerTex(main, sub) {
    return canvasTexture(1024, 128, (g, w, h) => {
      g.fillStyle = '#12142a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e10600'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
      g.fillStyle = '#fff';
      g.font = 'italic 900 64px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(main, w / 2, h / 2 - (sub ? 14 : 0));
      if (sub) {
        g.font = '700 26px system-ui, sans-serif';
        g.fillStyle = '#ffd166';
        g.fillText(sub, w / 2, h / 2 + 34);
      }
    });
  }

  function makeBillboardTex(text, bg, fg) {
    return canvasTexture(512, 256, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 10;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = fg;
      g.font = 'italic 900 64px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2);
    });
  }

  function buildTerrain() {
    const grass = makeGrassTex();
    const geo = new THREE.PlaneGeometry(9000, 9000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: grass, color: 0xa9a894,roughness:1 });
    const desert=courseKey==='mesa',alpine=courseKey==='alpine';
    if(courseKey==='orbit')mat.color.set(0x151834);
    if(desert)mat.color.set(0xd69972);
    if(alpine)mat.color.setRGB(1.8,2.25,2.7);
    const terrain=desert||alpine?'gravel':'grass';
    const groundLoader=new THREE.TextureLoader();
    for(const [property,asset] of [['map','diff'],['normalMap','normal']])groundLoader.load('./assets/'+(alpine&&property==='map'?'concrete':terrain)+'-'+asset+'.jpg',tex=>{tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(2400,2400);tex.anisotropy=8;if(property==='map')tex.colorSpace=THREE.SRGBColorSpace;mat[property]=tex;mat.needsUpdate=true;});
    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    scene.add(ground);

    if(gravel)return;
    // dirt apron ring just outside the barriers (visual runoff)
    const apron = new THREE.Mesh(
      buildRoadGeometry(track, CFG.trackHalfWidth * 2 + 26, -0.12, 16),
      new THREE.MeshLambertMaterial({ color: 0x7d6a4e })
    );
    apron.receiveShadow = true;
    scene.add(apron);
  }

  function buildMountains() {
    const center=trackBounds(track).getCenter(new THREE.Vector2());
    const alpine=courseKey==='alpine',desert=courseKey==='mesa';
    const n=LOWFX?768:1536,rows=LOWFX?16:32;
    // Periodic value noise keeps the join behind the starting grid seamless.
    function noise(x,y,period){
      const cell=(a,b)=>{
        let h=Math.imul((a+period)%period,374761393)+Math.imul(b,668265263);
        h=Math.imul(h^(h>>>13),1274126177);
        return ((h^(h>>>16))>>>0)/2147483648-1;
      };
      const ix=Math.floor(x),iy=Math.floor(y);
      let u=x-ix,v=y-iy;
      u*=u*(3-2*u);v*=v*(3-2*v);
      return lerp(lerp(cell(ix,iy),cell(ix+1,iy),u),lerp(cell(ix,iy+1),cell(ix+1,iy+1),u),v);
    }
    for(let ridge=0;ridge<2;ridge++){
      const vertices=[],indices=[],colors=[];
      const stone=new THREE.Color(alpine?0x697889:desert?0x9c5137:0x444456);
      const haze=new THREE.Color(alpine?0xc8d5df:desert?0xffbe9d:0xaf8792);
      const snow=new THREE.Color(0xf2f9ff);
      for(let i=0;i<=n;i++){
        const a=i/n*2*Math.PI;
        for(let j=0;j<=rows;j++){
          const t=j/rows;
          const sample=(freq,depth,seed)=>noise(i/n*freq,depth*t+ridge*57+seed,freq);
          let ridgeLine=0;
          for(let k=0;k<6;k++){
            const scale=2**k;
            ridgeLine+=(.53-Math.abs(sample(11*scale,scale*.86,9+k*6)))/scale**.78;
          }
          const rock=sample(165,9,37)*.55+sample(420,26,20)*.32+sample(738,38,41)*.13;
          const rise=(ridge?110:48)+ridgeLine*77+(alpine?9:3)*rock;
          const dist=745+ridge*418+292*t+sample(16,1.4,3)*55;
          const y=-10+t*Math.max(21,rise)*(alpine?2.45:1);
          vertices.push(center.x+dist*Math.cos(a),y,center.y+dist*Math.sin(a));
          if(j<rows&&i<n){
            const k=i*(rows+1)+j;
            indices.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);
          }
        }
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setIndex(indices);geo.computeVertexNormals();
      const normal=new THREE.Vector3(),col=new THREE.Color();
      for(let k=0;k<vertices.length/3;k++){
        normal.fromBufferAttribute(geo.attributes.normal,k);
        if(normal.y<0)normal.negate();
        const y=vertices[k*3+1];
        const sun=Math.max(0,normal.dot(SUN_DIR));
        col.copy(stone);
        if(alpine)col.lerp(snow,THREE.MathUtils.smoothstep(y+normal.y*139,175,229));
        col.multiplyScalar(.42+.75*sun+.12*normal.y);
        col.lerp(haze,clamp(.08+.28*ridge+.23*Math.exp(-Math.max(0,y)/56),0,.72));
        colors.push(col.r,col.g,col.b);
      }
      geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      scene.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,color:conditions.time==='night'?0x373e56:0xffffff,fog:rain,side:THREE.DoubleSide})));
    }
  }

  function buildPillars() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x9a9a94 });
    const geo = new THREE.BoxGeometry(2.4, 1, 2.4);
    geo.translate(0, 0.5, 0);
    const list = [];
    for (let i = 0; i < track.N; i += 9) {
      const y = track.pos[i].y;
      if (y > 2.2) list.push(i);
    }
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const dummy = new THREE.Object3D();
    list.forEach((i, k) => {
      const p = track.pos[i];
      const h = p.y - 0.55;
      dummy.position.set(p.x, 0, p.z);
      dummy.scale.set(1, h, 1);
      dummy.rotation.y = track.yaw[i];
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    });
    mesh.castShadow = true;
    scene.add(mesh);
  }

  function buildRoadAndWalls() {
    const surf = surfaceMaps();
    const loader=new THREE.TextureLoader();
    const material=new THREE.MeshStandardMaterial({ ...surf, color:new THREE.Color().setRGB(1.34,1.29,1.28),roughness: .83, metalness: .035, envMapIntensity: .46, normalScale:new THREE.Vector2(.59,.59) });
    const maps=[['map','diff'],['normalMap','nor_gl'],['roughnessMap','rough']];
    for(const [prop,name] of maps)loader.load('./assets/asphalt-'+name+'.jpg',tex=>{tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(3.5,1);tex.anisotropy=renderer.capabilities.getMaxAnisotropy();if(prop==='map')tex.colorSpace=THREE.SRGBColorSpace;material[prop]=tex;material.needsUpdate=true;});
    const road = new THREE.Mesh(
      buildRoadGeometry(track, CFG.trackHalfWidth * 2, 0, 4),
      material
    );
    road.name='racing-surface';
    road.receiveShadow = true;
    scene.add(road);

    // Crisp edge paint follows the banked ribbon at the correct scale.
    const edgeMat=new THREE.MeshStandardMaterial({color:0xd8d5c9,roughness:.78,side:THREE.DoubleSide});
    for (const side of [-1,1]) {
      const edge=new THREE.Mesh(buildRoadGeometry(track, .14,.014,2,side*(CFG.trackHalfWidth-.22)),edgeMat);
      edge.receiveShadow=true;scene.add(edge);
      const cap=new THREE.Mesh(buildRoadGeometry(track, .24,1.35,8,side*(CFG.trackHalfWidth+.45)),new THREE.MeshStandardMaterial({color:0x777e83,roughness:.53,metalness:.30,side:THREE.DoubleSide}));scene.add(cap);
      const curb=new THREE.Mesh(buildRoadGeometry(track, .55,-.04,2,side*(CFG.trackHalfWidth+.34)),new THREE.MeshStandardMaterial({color:0x77736c,roughness:.92,side:THREE.DoubleSide}));scene.add(curb);
    }
    const barrierTex = makeBarrierTex();
    barrierTex.wrapS=THREE.RepeatWrapping;
    barrierTex.anisotropy=12;
    new THREE.ImageLoader().load('./assets/concrete-diff.jpg',photo=>{
      const canvas=barrierTex.image;
      const c=canvas.getContext('2d');
      c.resetTransform();
      for(let i=0;i<4;i++)c.drawImage(photo,i*384,0,384,256);
      c.fillStyle='rgba(33,39,49,.77)';c.fillRect(0,0,1536,256);
      const shade=c.createLinearGradient(0,0,0,256);
      shade.addColorStop(0,'#e4d3ba42');shade.addColorStop(.25,'#00000000');shade.addColorStop(1,'#01030b9a');
      c.fillStyle=shade;c.fillRect(0,0,1536,256);
      for(let x=0;x<1536;x+=384){
        c.fillStyle='#15191e';c.fillRect(x,0,5,256);
        c.fillStyle='#9d978c';c.fillRect(x+5,0,2,256);
        for(const y of [46,196])for(const xx of [x+27,x+359]){
          c.fillStyle='#202328';c.beginPath();c.arc(xx,y,6,0,2*Math.PI);c.fill();
          c.fillStyle='#8f8e88';c.beginPath();c.arc(xx,y-1,3.5,0,2*Math.PI);c.fill();
        }
      }
      c.fillStyle='#cc4525';c.fillRect(0,12,1536,13);
      c.fillStyle='#f6eedb';c.fillRect(0,29,1536,4);
      c.fillStyle='#ddc7a4';c.fillRect(22,118,58,13);
      barrierTex.needsUpdate=true;
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: barrierTex, color:night?0x454c60:0xffffff,roughness:.92, side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(
        buildWallGeometry(track, side, CFG.trackHalfWidth + 0.45, 1.35),
        wallMat
      );
      wall.receiveShadow=true;wall.castShadow = true;
      scene.add(wall);
    }

    // start/finish checkered line
    const i0 = 0;
    const checker = new THREE.Mesh(
      new THREE.PlaneGeometry(CFG.trackHalfWidth * 2, 3),
      new THREE.MeshBasicMaterial({ map: makeCheckerTex() })
    );
    checker.rotation.x = -Math.PI / 2;
    const p0 = track.pos[i0];
    checker.position.set(p0.x, p0.y + 0.03, p0.z);
    checker.rotation.z = -track.yaw[i0];
    scene.add(checker);

    // grid slots (painted)
    const slotMat = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.55 });
    for (let i = 0; i < GRID_SIZE; i++) {
      const {s,lat}=gridSlot(i);
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.35), slotMat);
      const idx = sToIdx(s);
      slot.position.copy(track.pos[idx]).addScaledVector(track.right[idx], lat);
      slot.position.y += 0.04;
      slot.rotation.x = -Math.PI / 2;
      slot.rotation.z = -track.yaw[idx];
      scene.add(slot);
    }
    return material;
  }

  function buildKerbs() {
    const list = [];
    for (let i = 0; i < track.N; i++) {
      if (Math.abs(track.kSmooth[i]) > CFG.kerbK) list.push(i);
    }
    const geo = new THREE.BoxGeometry(1.5, 0.13, track.ds * 1.25);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    const dummy = new THREE.Object3D();
    const red = new THREE.Color(0xd40000), white = new THREE.Color(0xf2f2f2);
    list.forEach((i, k) => {
      const latIn = -Math.sign(track.kSmooth[i]) * (CFG.trackHalfWidth - 0.75);
      dummy.position.copy(track.pos[i]).addScaledVector(track.right[i], latIn).addScaledVector(track.up[i], 0.06);
      dummy.rotation.set(0, track.yaw[i], 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      mesh.setColorAt(k, Math.floor(i / 3) % 2 === 0 ? red : white);
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  function buildTireStacks() {
    const spots = [];
    for (let i = 0; i < track.N; i += 14) {
      if (Math.abs(track.kSmooth[i]) > 0.006) {
        const side = Math.sign(track.kSmooth[i]); // outside of corner = car-right on a left turn
        spots.push({ i, lat: side * (CFG.trackHalfWidth + 2.4) });
      }
    }
    const geo = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 12);
    const mat = new THREE.MeshLambertMaterial({ color: 0x1b1b1f });
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length * 2);
    const dummy = new THREE.Object3D();
    let k = 0;
    for (const sp of spots) {
      for (let lvl = 0; lvl < 2; lvl++) {
        dummy.position.copy(track.pos[sp.i]).addScaledVector(track.right[sp.i], sp.lat);
        dummy.position.y += 0.25 + lvl * 0.5;
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(k++, dummy.matrix);
      }
    }
    mesh.castShadow = true;
    scene.add(mesh);
  }

  function buildGantry() {
    const g = new THREE.Group();
    const i0 = 0;
    g.position.copy(track.pos[i0]);
    g.rotation.y = track.yaw[i0];
    const hw = CFG.trackHalfWidth + 2.6;

    const steel = new THREE.MeshLambertMaterial({ color: 0x8f98a3 });
    const pillarGeo = new THREE.CylinderGeometry(0.4, 0.5, 9.5, 10);
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, steel);
      p.position.set(sx * hw, 4.75, 0);
      p.castShadow = true;
      g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1.4, 1.3, 1.0), steel);
    beam.position.y = 9.2;
    beam.castShadow = true;
    g.add(beam);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(hw * 1.7, 2.1),
      new THREE.MeshBasicMaterial({ map: makeBannerTex(COURSES[courseKey].name.toUpperCase(), courseKey==='alpine'?'SNOW RALLY':gravel?'GRAVEL RALLY':'OCTANE GP'), side: THREE.DoubleSide })
    );
    banner.position.set(0, 7.6, 0.2);
    g.add(banner);

    // start light tree: 5 pods of 3 lights facing oncoming cars
    const lightGeo = new THREE.SphereGeometry(0.3, 32, 24);
    for (let col = 0; col < 5; col++) {
      for (let row = 0; row < 2; row++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x331010 });
        const lm = new THREE.Mesh(lightGeo, m);
        lm.position.set((col - 2) * 1.15, 8.55 - row * 0.75, 0.62);
        g.add(lm);
        startLights.push(m);
      }
    }
    scene.add(g);
  }

  function buildBillboards() {
    const defs = [
      ['TURBO V6', '#c23b3b', '#fff'],
      ['OCTANE ENERGY', '#12142a', '#ffd166'],
      ['PIT STOP', '#2a6db0', '#fff'],
      ['GP SERIES', '#1d7a46', '#fff'],
      ['NIGHT RUN', '#5b2a86', '#ffd166'],
    ];
    let placed = 0;
    for (let i = 20; i < track.N && placed < 10; i += 37) {
      if (Math.abs(track.kSmooth[i]) > 0.003) continue;
      const side = placed % 2 === 0 ? 1 : -1;
      const lat = side * (CFG.trackHalfWidth + 9);
      const p = track.pos[i];
      const [text, bg, fg] = defs[placed % defs.length];
      const g = new THREE.Group();
      g.position.set(p.x + track.right[i].x * lat, p.y, p.z + track.right[i].z * lat);
      const boardTex = makeBillboardTex(text, bg, fg);
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 4.6),
        new THREE.MeshLambertMaterial({
          map: boardTex, side: THREE.DoubleSide,
          emissive: 0xffffff, emissiveMap: boardTex, emissiveIntensity: 0.7,
        })
      );
      board.position.y = 4.4;
      g.add(board);
      for (const px of [-4.5, 4.5]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 4.4, 8),
          new THREE.MeshLambertMaterial({ color: 0x666c74 })
        );
        post.position.set(px, 2.2, 0);
        g.add(post);
      }
      g.lookAt(p.x,p.y,p.z);
      scene.add(g);
      placed++;
    }
  }

  let ledMesh = null, ledN = 0, ledStep = 1;
  const _fxColor = new THREE.Color();

  function buildBarrierLeds() {
    ledStep = 1;
    const perSide = track.N;
    const geo = new THREE.BoxGeometry(0.12, 0.05, 2.4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const mesh = new THREE.InstancedMesh(geo, mat, perSide * 2);
    const dummy = new THREE.Object3D();
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < track.N; i++) {
        dummy.position.copy(track.pos[i]).addScaledVector(track.right[i], side * (CFG.trackHalfWidth + 0.45));
        dummy.position.y += 1.32;
        dummy.rotation.set(0, track.yaw[i], 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(k, dummy.matrix);
        mesh.setColorAt(k, _fxColor.setHSL(0.55, 0.9, 0.3));
        k++;
      }
    }
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    ledMesh = mesh;
    ledN = k;
  }

  function buildBushes() {
    const count = 420;
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const box = trackBounds(track);
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 9000) {
      const x = box.min.x - 120 + Math.random() * (box.max.x - box.min.x + 240);
      const z = box.min.y - 120 + Math.random() * (box.max.y - box.min.y + 240);
      if(courseKey==='cape' && x<-11)continue;
      let d2 = Infinity;
      for (let i = 0; i < track.N; i++) {
        const dx = x - track.pos[i].x, dz = z - track.pos[i].z;
        const dd = dx * dx + dz * dz;
        if (dd < d2) d2 = dd;
      }
      const d = Math.sqrt(d2);
      if (d < CFG.trackHalfWidth + 3.5 || d > 34) continue;
      const sc = 0.7 + Math.random() * 1.5;
      dummy.position.set(x, 0.3 * sc, z);
      dummy.scale.set(sc, sc * 0.62, sc);
      dummy.rotation.y = Math.random() * Math.PI;
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.28 + Math.random() * 0.07, 0.45, 0.2 + Math.random() * 0.12);
      mesh.setColorAt(placed, col);
      placed++;
    }
    mesh.count = placed;
    mesh.castShadow = true;
    scene.add(mesh);
  }

  let waveFlags,showAttractions;
  function animateWorld(t) {
    showAttractions?.(t);
    waveFlags?.(t);
    lifts?.(t);
    if (ledMesh) {
      const perSide = ledN / 2;
      for (let k = 0; k < ledN; k++) {
        const i = (k % perSide) * ledStep;
        const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.045 - t * 5.5), 2);
        const hue = Math.floor(i / 8) % 2 === 0 ? .07 : .55;
        _fxColor.setHSL(hue, .48, .16 + .36 * wave);
        ledMesh.setColorAt(k, _fxColor);
      }
      ledMesh.instanceColor.needsUpdate = true;
    }
  }

  function prepareOtherCourse(){
    const sky=scene.getObjectByName('sky');
    if(sky?.material.uniforms?.morning)sky.material.uniforms.morning.value=(gravel && courseKey!=='mesa')||courseKey==='cape'?1:0;
    if(night){
      scene.background=new THREE.Color(0x101833);
      scene.fog=new THREE.FogExp2(0x162246,.0047);
      if(sky)sky.visible=false;
      dirLight.color.set(0x98acff);dirLight.intensity=1.26;
      scene.traverse(o=>{if(o.isHemisphereLight)o.intensity=.56;});
    }else if(courseKey==='cape'){
      scene.fog=new THREE.FogExp2(0x99c5d4,.0022);
      dirLight.color.set(0xfff2d4);dirLight.intensity=2.66;
      SUN_DIR.set(.38,.74,.32).normalize();
    }else if(courseKey==='mesa'){
      scene.fog=new THREE.FogExp2(0xde9573,.0029);
      dirLight.color.set(0xffd395);dirLight.intensity=2.95;
      SUN_DIR.set(.65,.36,-.65).normalize();
    }else if(courseKey==='alpine'){
      scene.fog=new THREE.FogExp2(0xc4d9e7,.0035);
      dirLight.color.set(0xfffaff);dirLight.intensity=2.65;
      SUN_DIR.set(.48,.81,.24).normalize();
    }else if(gravel){
      scene.fog=new THREE.FogExp2(0xb6c4c1,.0048);
      dirLight.color.set(0xffe3ac);dirLight.intensity=2.55;
      SUN_DIR.set(-.48,.47,.74).normalize();
    }
    buildTerrain();
    if(!night)buildMountains();
    buildGantry();
    waveFlags=raceCrews(scene,track,CFG.trackHalfWidth,courseKey,LOWFX);
    if(gravel){
      lifts=buildGravel(scene,track,CFG.trackHalfWidth,LOWFX,farFromTrack,courseKey,rain);
      rallyEdges(scene,track,CFG.trackHalfWidth,courseKey,LOWFX);
      tireMarks=gravelMarks(scene,track,courseKey==='mesa',false,courseKey==='alpine',rain);
      if(courseKey==='forest')buildWoodland(scene,track,LOWFX,farFromTrack);
    }else{
      tireMarks=gravelMarks(scene,track,false,true,false,rain);
      const asphalt=buildRoadAndWalls();
      buildKerbs();
      buildBarrierLeds();
      if(night){
        const city=new THREE.Group();
        scene.add(city);
        if(courseKey==='orbit'){
          scene.fog.density=.00245;
          dirLight.intensity=2.1;
          showAttractions=attractions(city,track,courseKey,CFG.trackHalfWidth,farFromTrack,LOWFX);
        }else{
          headlights=buildMidnight(city,track,LOWFX,farFromTrack,courseKey==='neon');
          nightDetails(city,track,courseKey,LOWFX);
        }
        if(!LOWFX)cityRoad=wetAsphalt(asphalt,city,track.pos[0].y);
      }else if(courseKey==='cape'){
        buildTireStacks();buildPillars();buildBillboards();buildBushes();
      }
    }
    if(!showAttractions)showAttractions=attractions(scene,track,courseKey,CFG.trackHalfWidth,farFromTrack,LOWFX);
    addRoadFurniture(scene,track,CFG.trackHalfWidth,night);
    if(sunSprite)sunSprite.position.copy(SUN_DIR).multiplyScalar(3900);
  }

  prepareOtherCourse();
  return {
    tireMarks, cityRoad,
    frame(subject, time) {
      if (headlights) headlights(subject.pos, subject.yaw, track.tan[subject.idx].y, time);
      animateWorld(time);
    }
  };
}
