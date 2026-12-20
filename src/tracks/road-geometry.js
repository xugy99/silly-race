import * as THREE from 'three';

/* Ribbon geometry along the track (road surface) */
export function buildRoadGeometry(track, width, yOff, vScale, lateral=0) {
  const N = track.N, hw = width / 2;
  const vCount = (N + 1) * 2;
  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const index = [];
  for (let i = 0; i <= N; i++) {
    const j = i % N;
    const c = track.pos[j], r = track.right[j], u = track.up[j];
    const o = i * 6;
    positions[o]     = c.x + r.x * (lateral-hw) + u.x * yOff;
    positions[o + 1] = c.y + r.y * (lateral-hw) + u.y * yOff;
    positions[o + 2] = c.z + r.z * (lateral-hw) + u.z * yOff;
    positions[o + 3] = c.x + r.x * (lateral+hw) + u.x * yOff;
    positions[o + 4] = c.y + r.y * (lateral+hw) + u.y * yOff;
    positions[o + 5] = c.z + r.z * (lateral+hw) + u.z * yOff;
    const t = i * 4;
    const v = (i === N ? track.length : track.cum[j]) / vScale;
    uvs[t] = 0; uvs[t + 1] = v;
    uvs[t + 2] = 1; uvs[t + 3] = v;
    if (i < N) {
      const a = i * 2, b = i * 2 + 1, c2 = i * 2 + 3, d = i * 2 + 2;
      index.push(a, b, c2, a, c2, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/* Vertical wall ribbon along one track edge (barrier) */
export function buildWallGeometry(track, sideSign, hwOffset, height) {
  const N = track.N;
  const positions = new Float32Array((N + 1) * 2 * 3);
  const uvs = new Float32Array((N + 1) * 2 * 2);
  const index = [];
  for (let i = 0; i <= N; i++) {
    const j = i % N;
    const c = track.pos[j], r = track.right[j];
    const bx = c.x + r.x * sideSign * hwOffset;
    const by = c.y + r.y * hwOffset;
    const bz = c.z + r.z * sideSign * hwOffset;
    const o = i * 6;
    positions[o] = bx; positions[o + 1] = by; positions[o + 2] = bz;
    positions[o + 3] = bx; positions[o + 4] = by + height; positions[o + 5] = bz;
    const t = i * 4;
    const u = (i === N ? track.length : track.cum[j]) / 8;
    uvs[t] = u; uvs[t + 1] = 0;
    uvs[t + 2] = u; uvs[t + 3] = 1;
    if (i < N) {
      const a = i * 2, b = i * 2 + 1, c2 = i * 2 + 3, d = i * 2 + 2;
      index.push(a, b, c2, a, c2, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Each row shares the road's sampled elevation. Fade the earth banks back
// down to the surrounding ground, including at the two hill crests.
export function ribbon(scene,track,cols,position,material){
  const vertices=[],uv=[],index=[],colors=[];
  for(let j=0;j<=track.N;j++){
    const i=j%track.N;
    for(let a=0;a<=cols;a++){
      const [x,y,u,shade=1]=position(i,a/cols);
      const p=track.pos[i].clone().addScaledVector(track.right[i],x);
      vertices.push(p.x,p.y+y,p.z);
      colors.push(shade,shade,shade);
      uv.push(u,j/track.N*Math.round(track.length/5));
      if(a<cols&&j<track.N){
        const k=j*(cols+1)+a;
        index.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;scene.add(mesh);
  return mesh;
}
