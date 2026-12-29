// Turn tall tracks sideways and fit the whole circuit to the tilted blue card.
// Index i still corresponds to track.pos[i], including the closing segment.
export function projectCircuit(track) {
  const xs=track.pos.map(p=>p.x),zs=track.pos.map(p=>p.z);
  const left=Math.min(...xs),top=Math.min(...zs);
  const width=Math.max(...xs)-left,height=Math.max(...zs)-top;
  return track.pos.map(p=>{
    const x=(p.x-left)/width,z=(p.z-top)/height;
    const [u,v]=height>width?[1-z,x]:[1-x,1-z];
    return [48+129*u-34*v+14*u*v,34-11*u+(80-24*u)*v];
  });
}

export function circuitPoint(points,track,s){
  const i=track.sToIdx(s),t=s/track.ds-Math.floor(s/track.ds);
  const a=points[i],b=points[(i+1)%points.length];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

const colors=['#059cff','#ffcf00','#fff6fd','#16d5ac','#ff74b4','#a784ff','#ff892d'];
// Spread only overlapping dots. Carry their previous spacing forward so a
// moving pack doesn't reshuffle every time a different gap opens up.
export function raceDots(points,track,player,ais,previous=null){
  const marker=circuitPoint(points,track,player.s);
  const [fx,fy]=points[0];
  const flagX=fx+(fx>168?-8:8);
  const dots=[];
  for(const [index,ai] of ais.entries()){
    if(!Number.isFinite(ai.s))continue;
    const [x,y]=circuitPoint(points,track,ai.s);
    const last=previous?.dots[index];
    const d={x,y,color:colors[index%colors.length],s:ai.s};
    dots.push(d);
    if(last){
      const [a,b]=circuitPoint(points,track,last.s);
      if(Math.hypot(x-a,y-b)<6){
        d.x+=(last.x-a)*.85;
        d.y+=(last.y-b)*.85;
        continue;
      }
    }
    // A fresh pack on a straight needs two dimensions to spread out.
    // Leave clear dots and the previous frame's arrangement alone.
    const overlap=12.5-Math.hypot(x-marker[0],y-marker[1]);
    if(overlap>0){
      const angle=2*Math.PI*index/ais.length;
      d.x+=Math.cos(angle)*overlap;
      d.y+=Math.sin(angle)*overlap;
    }
  }

  // The player and flag are fixed. Other pairs share the correction.
  let maxOverlap;
  function separate(a,x,y,space,b){
    const dx=a.x-x,dy=a.y-y;
    const distance=Math.sqrt(dx*dx+dy*dy);
    if(distance>=space)return;
    maxOverlap=Math.max(maxOverlap,space-distance);
    const push=(space-distance)*(b ? .5 : 1);
    const mx=distance ? dx*push/distance : push;
    const my=distance ? dy*push/distance : 0;
    a.x+=mx;a.y+=my;
    if(b){b.x-=mx;b.y-=my;}
  }
  for(let pass=0;pass<48;pass++){
    maxOverlap=0;
    for(let i=0;i<dots.length;i++){
      const d=dots[i];
      for(let j=0;j<i;j++){
        const other=dots[j];
        separate(d,other.x,other.y,10,other);
      }
    }
    // A pair correction can move either dot. Clamp only after all pairs.
    for(const d of dots){
      // If the pack is wedged between the flag and the edge, give
      // racer spacing priority over flag clearance in the last passes.
      if(pass<32)separate(d,flagX,fy-15,14);
      separate(d,marker[0],marker[1],12.5);
      maxOverlap=Math.max(maxOverlap,7-d.x,d.x-185,7-d.y,d.y-121);
      d.x=Math.max(7,Math.min(185,d.x));
      d.y=Math.max(7,Math.min(121,d.y));
    }
    if(maxOverlap<.01)break;
  }
  return {marker,dots};
}

function paintCircuit(ctx,points){
  ctx.scale(2,2);
  const card=new Path2D('M2 98 L35 23 Q44 2 68 2 H169 Q192 2 191 24 L188 70 Q187 89 167 94 L38 125 Q-5 134 2 98Z');
  const blue=ctx.createLinearGradient(0,0,160,120);
  blue.addColorStop(0,'#133c71a1');blue.addColorStop(1,'#204d8c73');
  ctx.fillStyle=blue;ctx.fill(card);ctx.strokeStyle='#c8eeff55';ctx.lineWidth=1.2;ctx.stroke(card);
  ctx.beginPath();
  for(const p of points)ctx.lineTo(...p);
  ctx.closePath();ctx.lineJoin='round';
  ctx.strokeStyle='#1b315a';ctx.lineWidth=10;ctx.stroke();
  ctx.strokeStyle='#fbfaff';ctx.lineWidth=6.2;ctx.stroke();
  const [x,y]=points[0];
  ctx.save();ctx.translate(x,y);ctx.rotate(.08);
  ctx.fillStyle='#172846';ctx.fillRect(-1,-20,2,20);
  const start=x>168?-16:0;
  ctx.fillStyle='#fff';ctx.fillRect(start-1,-21,18,14);
  ctx.fillStyle='#18213f';
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    if((i+j)%2===0)ctx.fillRect(start+i*4,-20+j*4,4,4);
  }
  ctx.restore();
}

export function createMinimap(ui) {
  let mapPts=[],points,lastDraw=-Infinity,displayed=true,lastFrame=null;
  const g=ui.mm;
  const base=document.createElement('canvas');
  function buildMinimap(track, night, gravel) {
    points=projectCircuit(track);
    base.width=ui.minimap.width;base.height=ui.minimap.height;
    paintCircuit(base.getContext('2d'),points);
    lastDraw=-Infinity;lastFrame=null;
    // The garage and dashboard still share the square overview.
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

  function dot(x,y,r,color,stroke,width){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);
    g.fillStyle=color;g.fill();g.strokeStyle=stroke;g.lineWidth=width;g.stroke();
  }
  function drawMinimap(track,player,ais,now=performance.now()){
    if(!displayed||now-lastDraw<1000/30||!Number.isFinite(player.s))return;
    lastDraw=now;
    const {marker,dots}=raceDots(points,track,player,ais,lastFrame);
    g.clearRect(0,0,base.width,base.height);
    g.drawImage(base,0,0);
    g.save();g.scale(2,2);
    g.shadowColor='#0c143a99';g.shadowOffsetY=2;g.shadowBlur=3;
    for(const d of dots)dot(d.x,d.y,4.8,d.color,'#22365b',1);
    dot(...marker,7,'#f4202f','#fff',2);
    g.restore();
    lastFrame={s:player.s,marker,dots,visibleRivals:dots.length,finish:points[0],loopPoints:points.length};
  }
  return {buildMinimap,drawMinimap,get points(){return mapPts;},
    get frame(){return lastFrame;},
    setEnabled(on){displayed=!!on;ui.minimap.style.visibility=on?'':'hidden';lastDraw=-Infinity;},
  };
}
