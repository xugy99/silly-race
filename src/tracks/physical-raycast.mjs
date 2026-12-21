import { Ray, Vector3 } from '../../three.module.js';

const EPSILON = 1e-8;
const cellKey = (x, z) => `${x}:${z}`;

function createTriangleIntersector() {
  const edge1 = new Vector3(), edge2 = new Vector3(), p = new Vector3(), t = new Vector3(), q = new Vector3();
  return (ray, a, b, c, maxDistance) => {
    // Tolerant Möller–Trumbore prevents misses on shared triangle edges.
    edge1.subVectors(b, a);
    edge2.subVectors(c, a);
    p.crossVectors(ray.direction, edge2);
    const det = edge1.dot(p);
    if (det < EPSILON) return null;
    t.subVectors(ray.origin, a);
    const u = t.dot(p) / det;
    if (u < -EPSILON || u > 1 + EPSILON) return null;
    q.crossVectors(t, edge1);
    const v = ray.direction.dot(q) / det;
    if (v < -EPSILON || u + v > 1 + EPSILON) return null;
    const along = edge2.dot(q) / det;
    return along < -EPSILON || along > maxDistance + EPSILON ? null : Math.max(0, along);
  };
}

function setRay(ray, origin, direction, maxDistance) {
  if (![origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, maxDistance].every(Number.isFinite) || maxDistance < 0) return false;
  ray.origin.copy(origin);
  ray.direction.copy(direction);
  if (ray.direction.lengthSq() < EPSILON) return false;
  ray.direction.normalize();
  return true;
}

/** Query the simplified road, never the decorative meshes. The grid makes
 * overlapping sections candidates regardless of the last wheel's segment.
 * Nearby segments are checked first and bounds-filtered global search is a
 * fallback when the cached/indexed search cannot find a hit.
 */
export function createPhysicalRoadRaycast(mesh, cellSize = 24) {
  const { positions, indices, segmentCount, trianglesPerSegment, surfaceId, triangleSurfaceIds } = mesh;
  const indexCount = trianglesPerSegment * 3;
  const cells = new Map();
  const bounds = [];

  for (let segment = 0; segment < segmentCount; segment++) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = segment * indexCount; i < (segment + 1) * indexCount; i++) {
      const vertex = indices[i] * 3;
      const x = positions[vertex], z = positions[vertex + 2];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    bounds.push({ minX, maxX, minZ, maxZ });
    for (let x = Math.floor(minX / cellSize); x <= Math.floor(maxX / cellSize); x++) {
      for (let z = Math.floor(minZ / cellSize); z <= Math.floor(maxZ / cellSize); z++) {
        const key = cellKey(x, z);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(segment);
      }
    }
  }

  const ray = new Ray();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const point = new Vector3(), normal = new Vector3(), edge = new Vector3();
  const intersect = createTriangleIntersector();
  const visited = new Set();
  let lastSegment = -1;
  let best = null;
  let queryBounds;
  const stats = { queries: 0, cacheHits: 0, globalSearches: 0, testedTriangles: 0 };

  function inspect(segment, maxDistance) {
    if (visited.has(segment)) return;
    const box = bounds[segment];
    if (box.maxX < queryBounds.minX || box.minX > queryBounds.maxX || box.maxZ < queryBounds.minZ || box.minZ > queryBounds.maxZ) return;
    visited.add(segment);

    for (let i = segment * indexCount; i < (segment + 1) * indexCount; i += 3) {
      a.fromArray(positions, indices[i] * 3);
      b.fromArray(positions, indices[i + 1] * 3);
      c.fromArray(positions, indices[i + 2] * 3);
      stats.testedTriangles++;
      const distance = intersect(ray,a,b,c,maxDistance);
      if(distance===null)continue;
      ray.at(distance, point);
      const triangle = i / 3;
      if (best && (distance > best.distance + EPSILON || (Math.abs(distance - best.distance) <= EPSILON && triangle >= best.triangle))) continue;
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
      best = {
        hit: true, distance, point: { x: point.x, y: point.y, z: point.z },
        normal: { x: normal.x, y: normal.y, z: normal.z }, surfaceId:triangleSurfaceIds?.[triangle]??surfaceId, segment, triangle
      };
    }
  }

  function raycast(origin, direction, maxDistance) {
    stats.queries++;
    if(!setRay(ray,origin,direction,maxDistance))return null;
    const endX = origin.x + maxDistance * ray.direction.x;
    const endZ = origin.z + maxDistance * ray.direction.z;
    queryBounds = {
      minX: Math.min(origin.x, endX) - EPSILON, maxX: Math.max(origin.x, endX) + EPSILON,
      minZ: Math.min(origin.z, endZ) - EPSILON, maxZ: Math.max(origin.z, endZ) + EPSILON
    };
    best = null;
    visited.clear();

    if (lastSegment >= 0) {
      for (let offset = -3; offset <= 3; offset++) inspect(((lastSegment + offset) % segmentCount + segmentCount) % segmentCount, maxDistance);
      if (best) stats.cacheHits++;
    }

    for (let x = Math.floor(queryBounds.minX / cellSize); x <= Math.floor(queryBounds.maxX / cellSize); x++) {
      for (let z = Math.floor(queryBounds.minZ / cellSize); z <= Math.floor(queryBounds.maxZ / cellSize); z++) {
        for (const segment of cells.get(cellKey(x, z)) ?? []) inspect(segment, maxDistance);
      }
    }
    if (!best) {
      stats.globalSearches++;
      for (let segment = 0; segment < segmentCount; segment++) inspect(segment, maxDistance);
    }
    if (best) lastSegment = best.segment;
    return best;
  }

  raycast.stats = () => ({ ...stats });
  return raycast;
}

/** Same two triangles per cell as the existing terrain heightfield, queried
 * directly by grid coordinates rather than through the visual scene. */
export function createHeightfieldRaycast(grid, surfaceId) {
  const { positions, columns, rows, spacing, minX, minZ } = grid;
  const ray = new Ray();
  const intersect = createTriangleIntersector();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), point = new Vector3(), normal = new Vector3(), edge = new Vector3();
  const stats = { queries: 0, testedTriangles: 0 };

  function raycast(origin, direction, maxDistance) {
    stats.queries++;
    if(!setRay(ray,origin,direction,maxDistance))return null;
    const endX=origin.x+ray.direction.x*maxDistance, endZ=origin.z+ray.direction.z*maxDistance;
    const fromX=Math.max(0,Math.floor((Math.min(origin.x,endX)-minX-EPSILON)/spacing));
    const toX=Math.min(columns-2,Math.floor((Math.max(origin.x,endX)-minX+EPSILON)/spacing));
    const fromZ=Math.max(0,Math.floor((Math.min(origin.z,endZ)-minZ-EPSILON)/spacing));
    const toZ=Math.min(rows-2,Math.floor((Math.max(origin.z,endZ)-minZ+EPSILON)/spacing));
    let best=null;
    function inspect(i,j,k){
      a.fromArray(positions,i*3);b.fromArray(positions,j*3);c.fromArray(positions,k*3);
      stats.testedTriangles++;
      const distance=intersect(ray,a,b,c,maxDistance);
      if(distance===null||(best&&distance>=best.distance-EPSILON))return;
      ray.at(distance,point);
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
      best={hit:true,distance,point:{x:point.x,y:point.y,z:point.z},normal:{x:normal.x,y:normal.y,z:normal.z},surfaceId};
    }
    for(let z=fromZ;z<=toZ;z++)for(let x=fromX;x<=toX;x++){
      const i=z*columns+x;
      inspect(i,i+columns,i+1);
      inspect(i+columns,i+columns+1,i+1);
    }
    return best;
  }
  raycast.stats=()=>({...stats});
  return raycast;
}

export function combineGroundQueries(...queries) {
  function raycast(origin,direction,maxDistance){
    let nearest=null;
    for(const query of queries){
      const hit=query(origin,direction,nearest?.distance??maxDistance);
      if(hit&&(!nearest||hit.distance<nearest.distance-EPSILON))nearest=hit;
    }
    return nearest;
  }
  raycast.stats=()=>{
    const total={};
    for(const query of queries)for(const [key,value] of Object.entries(query.stats?.()??{}))total[key]=(total[key]??0)+value;
    return total;
  };
  return raycast;
}
