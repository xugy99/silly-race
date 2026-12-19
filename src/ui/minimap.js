import { hexString } from '../shared/art.js';

export function createMinimap(ui) {
  let mapPts = [], mapScale = 1, mapOX = 0, mapOZ = 0;
  function buildMinimap(track, night, gravel) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < track.N; i += 3) {
      const p = track.pos[i];
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const size = 176;
    mapScale = size / Math.max(maxX - minX, maxZ - minZ);
    mapOX = (200 - (maxX - minX) * mapScale) / 2;
    mapOZ = (200 - (maxZ - minZ) * mapScale) / 2;
    mapMinX = minX;
    mapMinZ = minZ;
    mapPts = [];
    for (let i = 0; i < track.N; i += 6) {
      const p = track.pos[i];
      mapPts.push([mapOX + (p.x - minX) * mapScale, mapOZ + (p.z - minZ) * mapScale]);
    }
    const ctx=ui.route.getContext('2d');
    ctx.clearRect(0,0,200,200);
    ctx.beginPath();
    for(const [x,y] of mapPts)ctx.lineTo(x,y);
    ctx.closePath();ctx.lineJoin='round';ctx.lineWidth=10;
    ctx.strokeStyle=night?'#6adffd':gravel?'#f6bd64':'#f4f6f8';ctx.stroke();
    ctx.fillStyle='#ff4433';ctx.beginPath();ctx.arc(...mapPts[0],13,0,Math.PI*2);ctx.fill();
  }
  function toMap(x, z, minX, minZ) {
    return [mapOX + (x - minX) * mapScale, mapOZ + (z - minZ) * mapScale];
  }

  let mapMinX = 0, mapMinZ = 0;
  function drawMinimap(track, player, ais) {
    const g = ui.mm;
    g.clearRect(0, 0, 200, 200);
    g.beginPath();
    for (let i = 0; i < mapPts.length; i++) {
      const [x, y] = mapPts[i];
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.strokeStyle = 'rgba(255,255,255,.28)';
    g.lineWidth = 7;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2.5;
    g.stroke();

    // start line tick
    const [sx, sy] = toMap(track.pos[0].x, track.pos[0].z, mapMinX, mapMinZ);
    g.fillStyle = '#ffd166';
    g.fillRect(sx - 3, sy - 3, 6, 6);

    for (const ai of ais) {
      const [x, y] = toMap(ai.pos.x, ai.pos.z, mapMinX, mapMinZ);
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fillStyle = '#' + ai.colorHex.toString(16).padStart(6, '0');
      g.fill();
    }
    const [px, py] = toMap(player.pos.x, player.pos.z, mapMinX, mapMinZ);
    g.beginPath();
    g.arc(px, py, 5.5, 0, Math.PI * 2);
    g.fillStyle=hexString(player.car.color);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
  }
  return { buildMinimap, drawMinimap, get points() { return mapPts; } };
}
