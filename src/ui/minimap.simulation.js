import * as T from 'three';
import {createNavigationCamera,navigationCamera,routeDistance,routeWindow,projectPoint,projectPolygon,NAV_WIDTH,NAV_HEIGHT,NAV_PAST,NAV_AHEAD} from './navigation-route.mjs';
import {createNavigationTerrain} from './navigation-terrain.js';

export function createMinimap(ui) {
  let mapPts = [];
  let terrain, terrainError=null, lastDraw=-Infinity, heading=null, lastS=null, displayed=true, lastFrame=null;
  const camera=createNavigationCamera();
  const g=ui.mm;
  const point=new T.Vector3(),tip=new T.Vector3();
  function buildMinimap(track, night, gravel) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < track.N; i += 3) {
      const p = track.pos[i];
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const size = 176;
    const mapScale = size / Math.max(maxX - minX, maxZ - minZ);
    const mapOX = (200 - (maxX - minX) * mapScale) / 2;
    const mapOZ = (200 - (maxZ - minZ) * mapScale) / 2;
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
  function prepare(track,course,grid,source) {
    terrain?.dispose(); terrain=null;terrainError=null;lastDraw=-Infinity;heading=null;lastS=null;
    try{
      terrain=createNavigationTerrain(course,grid,source);
      if(terrain)ui.minimap.before(terrain.canvas);
    }catch(e){terrainError=String(e);}
  }

  function fill(track,s,w,start,end,color,alpha=1) {
    const p=projectPolygon(routeWindow(track,s,w,start,end),camera);
    if(p.length<3)return;
    g.beginPath();g.moveTo(...p[0]);
    for(let i=1;i<p.length;i++)g.lineTo(...p[i]);
    g.closePath();g.fillStyle=color;g.globalAlpha=alpha;g.fill();g.globalAlpha=1;
  }
  function dot(p,color,r) {
    if(!p || p[0]<0 || p[0]>NAV_WIDTH || p[1]<0 || p[1]>NAV_HEIGHT)return;
    g.beginPath();g.arc(...p,r,0,Math.PI*2);
    g.fillStyle=color;g.fill();g.strokeStyle='#07151f';g.lineWidth=2;g.stroke();
  }
  function drawStart(track,s,w){
    const delta=routeDistance(-s,track.length);
    if(delta<-NAV_PAST||delta>NAV_AHEAD)return;
    for(let i=0;i<6;i++){
      for(let row=0;row<2;row++){
        const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3();
        const left=-w+2*w*i/6,right=-w+2*w*(i+1)/6;
        track.trackPose(-2+row*2,left,a);track.trackPose(-2+row*2,right,b);
        track.trackPose(row*2,right,c);track.trackPose(row*2,left,d);
        const p=projectPolygon([a,b,c,d],camera);
        if(p.length<3)continue;
        g.beginPath();g.moveTo(...p[0]);p.slice(1).forEach(v=>g.lineTo(...v));
        g.closePath();g.fillStyle=(i+row)%2?'#07131d':'#e5fbff';g.fill();
      }
    }
  }
  function drawMinimap(track,player,ais,now=performance.now()) {
    if(!displayed || now-lastDraw<1000/30)return;
    const s=player.s;
    if(!Number.isFinite(s))return;
    const raw=track.trackPose(s,0,point).yaw;
    if(heading===null||lastS===null||Math.abs(routeDistance(s-lastS,track.length))>35)heading=raw;
    else{
      const diff=Math.atan2(Math.sin(raw-heading),Math.cos(raw-heading));
      heading+=diff*(1-Math.exp(-Math.max(0,now-lastDraw)/90));
    }
    lastDraw=now;lastS=s;
    const w=track.navHalfWidth||6;
    const framing=navigationCamera(track,s,camera,heading,w+5);
    terrain?.draw(camera);
    g.clearRect(0,0,NAV_WIDTH,NAV_HEIGHT);
    if(!terrain||terrain.lost){
      const bg=g.createLinearGradient(0,0,0,NAV_HEIGHT);
      bg.addColorStop(0,'#17252f');bg.addColorStop(1,'#354c58');
      g.fillStyle=bg;g.fillRect(0,0,NAV_WIDTH,NAV_HEIGHT);
    }
    const outline=w+5,accent=w+3,inside=w+.5;
    fill(track,s,outline,-NAV_PAST,NAV_AHEAD,'#06131d');
    fill(track,s,accent,-NAV_PAST,0,'#344d61');
    fill(track,s,accent,0,NAV_AHEAD,'#3fd6ff');
    fill(track,s,inside,0,NAV_AHEAD,'#e5fbff');
    // Attenuate the two cut ends to show this is a moving window, not a dead end.
    const shade=g.createLinearGradient(0,0,0,NAV_HEIGHT);
    shade.addColorStop(0,'#09152080');shade.addColorStop(.2,'#09152000');
    shade.addColorStop(.86,'#09152000');shade.addColorStop(1,'#091520aa');
    g.fillStyle=shade;g.fillRect(0,0,NAV_WIDTH,NAV_HEIGHT);
    drawStart(track,s,inside);
    let visibleRivals=0;
    for(const ai of ais){
      const ds=routeDistance(ai.s-s,track.length);
      if(ds<-NAV_PAST||ds>NAV_AHEAD)continue;
      track.trackPose(ai.s,ai.lat,point);
      const p=projectPoint(point,camera);
      if(p&&p[0]>=0&&p[0]<=NAV_WIDTH&&p[1]>=0&&p[1]<=NAV_HEIGHT){
        visibleRivals++;dot(p,'#'+ai.colorHex.toString(16).padStart(6,'0'),4.4);
      }
    }
    // Snap the navigation symbol to the route centerline, not the changing
    // lateral physics coordinate. Heading remains the actual car heading.
    track.trackPose(s,0,point);point.y+=.2;
    const p=projectPoint(point,camera);
    if(p){
      tip.copy(point).add(new T.Vector3(-Math.sin(player.yaw)*10,0,-Math.cos(player.yaw)*10));
      const a=projectPoint(tip,camera);
      const angle=a?Math.atan2(a[1]-p[1],a[0]-p[0])+Math.PI/2:0;
      g.save();g.translate(...p);g.rotate(angle);
      g.shadowColor='#08121e';g.shadowBlur=5;
      g.beginPath();g.moveTo(0,-17);g.lineTo(12,14);g.lineTo(0,7);g.lineTo(-12,14);g.closePath();
      g.fillStyle='#ff653a';g.fill();g.shadowBlur=0;
      g.strokeStyle='#fff';g.lineWidth=2.7;g.lineJoin='round';g.stroke();g.restore();
    }
    lastFrame={s,heading,framing,markerSnap:true,window:[-NAV_PAST,NAV_AHEAD],marker:p,visibleRivals,terrain:!!terrain&&!terrain.lost,terrainError};
  }
  return {buildMinimap,prepare,drawMinimap,get points(){return mapPts;},
    get frame(){return lastFrame;},
    setEnabled(on){displayed=!!on;ui.minimap.style.visibility=on?'':'hidden';if(terrain)terrain.canvas.style.visibility=on?'':'hidden';lastDraw=-Infinity;},
  };
}
