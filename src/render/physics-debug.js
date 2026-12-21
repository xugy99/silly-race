import * as THREE from '../../three.module.js';

function wireMesh(mesh,color){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(mesh.positions),3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices,1));
  const material=new THREE.MeshBasicMaterial({color,wireframe:true,transparent:true,opacity:.5,depthTest:false,depthWrite:false});
  const object=new THREE.Mesh(geometry,material);
  object.renderOrder=90;
  return object;
}

function lines(color,opacity=1){
  const geometry=new THREE.BufferGeometry();
  const object=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthTest:false,depthWrite:false}));
  object.frustumCulled=false;
  object.renderOrder=100;
  return object;
}

function setLines(object,positions){
  let attribute=object.geometry.getAttribute('position');
  if(!attribute||attribute.array.length<positions.length){
    object.geometry.dispose();
    const capacity=Math.max(positions.length,attribute?.array.length*2||6);
    attribute=new THREE.BufferAttribute(new Float32Array(Math.ceil(capacity/3)*3),3).setUsage(THREE.DynamicDrawUsage);
    object.geometry.setAttribute('position',attribute);
  }
  attribute.array.set(positions);
  attribute.needsUpdate=true;
  object.geometry.setDrawRange(0,positions.length/3);
}

const append=(array,a,b)=>array.push(...a,...b);
const vector=v=>[v.x,v.y,v.z];
const forceScale=1/6000;
const endpoint=(p,f)=>[p.x+f.x*forceScale,p.y+f.y*forceScale,p.z+f.z*forceScale];

/** Developer-only overlay. It draws the exact road triangles and measured
 * contact data. It does not read or mutate driver internals. */
export function createPhysicsDebug({scene,roadMeshes,terrainGrid,barriers}){
  const group=new THREE.Group();
  group.name='Simcade physics debug';
  scene.add(group);
  roadMeshes.forEach((mesh,index)=>group.add(wireMesh(mesh,index===0?0x34d6ff:0xffc35c)));
  const staticBarriers=lines(0xff8b26,.85),barrierVertices=[];
  for(const barrier of barriers){
    const a=[barrier.a.x,barrier.a.y,barrier.a.z],b=[barrier.b.x,barrier.b.y,barrier.b.z];
    const c=[a[0],a[1]+barrier.height,a[2]],d=[b[0],b[1]+barrier.height,b[2]];
    append(barrierVertices,a,b);append(barrierVertices,c,d);append(barrierVertices,a,c);
  }
  setLines(staticBarriers,barrierVertices);
  group.add(staticBarriers);
  const terrain=lines(0x90c6a1,.45),rays=lines(0x5eff77),misses=lines(0xff504a);
  const normals=lines(0xffd246),longitudinal=lines(0xff7040),lateral=lines(0x5f8aff);
  const body=lines(0xff6be5),contacts=lines(0xffffff);
  group.add(terrain,rays,misses,normals,longitudinal,lateral,body,contacts);
  const panel=document.createElement('pre');
  panel.id='physicsDebug';
  panel.className='physics-debug';
  document.body.append(panel);
  let lastText=0;

  function drawTerrain(position){
    const {positions,columns,rows,spacing,minX,minZ}=terrainGrid;
    const cx=Math.floor((position.x-minX)/spacing),cz=Math.floor((position.z-minZ)/spacing),vertices=[];
    const point=index=>Array.from(positions.subarray(index*3,index*3+3));
    for(let z=Math.max(0,cz-3);z<=Math.min(rows-2,cz+3);z++){
      for(let x=Math.max(0,cx-3);x<=Math.min(columns-2,cx+3);x++){
        const i=z*columns+x,a=point(i),b=point(i+columns),c=point(i+1),d=point(i+columns+1);
        append(vertices,a,b);append(vertices,a,c);append(vertices,b,c);append(vertices,c,d);append(vertices,b,d);
      }
    }
    setLines(terrain,vertices);
  }

  function update(data,now,{fps,clock}){
    if(!data?.diagnostics)return;
    const {diagnostics,telemetry,state,bodyPoints,bodyContact,barrierContact,rayStats}=data;
    const hitLines=[],missLines=[],normalLines=[],longLines=[],latLines=[],bodyLines=[],contactLines=[];
    for(const ray of diagnostics.rays){
      const end=ray.hit?.point??{
        x:ray.origin.x+ray.direction.x*ray.maxDistance,
        y:ray.origin.y+ray.direction.y*ray.maxDistance,
        z:ray.origin.z+ray.direction.z*ray.maxDistance
      };
      append(ray.hit?hitLines:missLines,vector(ray.origin),vector(end));
    }
    for(const force of diagnostics.forces){
      append(normalLines,vector(force.point),endpoint(force.point,force.normal));
      append(longLines,vector(force.tirePoint),endpoint(force.tirePoint,force.longitudinal));
      append(latLines,vector(force.tirePoint),endpoint(force.tirePoint,force.lateral));
    }
    for(const [a,b] of [[0,1],[0,2],[1,3],[2,3],[5,6],[5,7],[6,8],[7,8],[0,5],[1,6],[2,7],[3,8],[10,11]]){
      if(bodyPoints[a]&&bodyPoints[b])append(bodyLines,bodyPoints[a],bodyPoints[b]);
    }
    for(const contact of [bodyContact,barrierContact])if(contact){
      append(contactLines,contact.point,contact.point.map((value,index)=>value+contact.normal[index]*.7));
    }
    for(const [object,vertices] of [[rays,hitLines],[misses,missLines],[normals,normalLines],[longitudinal,longLines],[lateral,latLines],[body,bodyLines],[contacts,contactLines]])setLines(object,vertices);
    if(now-lastText<100)return;
    lastText=now;
    drawTerrain(state.position);
    const c=telemetry.chassis;
    const wheelLines=telemetry.wheels.map(w=>`${w.id} ${w.isGrounded?'ground':'air   '} ${w.surfaceId}  ${Math.round(w.normalLoadN)} N  ${(w.compressionM*1000).toFixed(0)} mm`);
    panel.textContent=[`PHYSICS DEBUG · 120 Hz · ${fps} FPS`,
      `${c.speedKmh.toFixed(1)} km/h  ${c.groundedWheelCount}/4 contacts  sim ${clock.time.toFixed(2)} s`,
      `G lat ${c.gForceLateral.toFixed(2)} · long ${c.gForceLongitudinal.toFixed(2)} · vert ${c.gForceVertical.toFixed(2)}`,
      `Bottoming ${Math.round(c.bottomingIntensity*100)}% · ${telemetry.drivetrain.rpm.toFixed(0)} RPM · gear ${telemetry.drivetrain.gearLabel}`,
      ...wheelLines,`Rays ${diagnostics.rays.length} · tri tests ${rayStats?.testedTriangles??0}`,
      `Body ${bodyContact?`${(bodyContact.depth*1000).toFixed(0)} mm`:'clear'} · Barrier ${barrierContact?'hit':'clear'}`,
      'Road cyan · shoulder/rail amber',
      'Rays green · load yellow',
      'Drive orange · lateral blue',
      'Body pink · contact white',
      ...(diagnostics.lastAnomaly?[diagnostics.lastAnomaly]:[])].join('\n');
  }

  return {update};
}
