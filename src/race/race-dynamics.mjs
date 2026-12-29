// World axes in metres. The local forward vector is (-sin yaw, -cos yaw).
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const gravity=9.81;
const sizes={
  pelican:[.435,1.22,1.19,2.55],
  comet:[.97,1.67,1.53,1.77],manta:[1.04,1.86,1.65,1.77],
  rose:[1.10,2.05,2.02,1.20],ember:[1.10,2.05,2.05,1.20],abyss:[1.115,2.04,2.04,1.30],star:[1.105,2.15,2.05,1.14],
  f1:[.995,2.92,2.57,1.08],ferrari:[.99,2.28,2.28,1.2],mazda6:[.8905,2.3725,2.3725,1.44],polo2009:[.825,1.958,1.958,1.465],
  puma:[.94,2.28,2.01,1.43],
  skoda:[.91,1.997,1.997,1.43],polo:[.91,1.988,1.988,1.356],golf:[.91,2.13,2.12,1.43],van:[1,2.57,2.55,1.83],
  truck:[1.26,3.98,4.38,3.15],duck:[.65,.99,.94,1.68]
};
export function dynamics(){
  return {y:null,vy:0,air:false,pitch:0,airTime:0,clearance:0,landed:0,jumps:0,
    compression:0,spring:0,roll:0,load:0,spin:0,side:0,front:0,rear:0,pull:0,
    lastHit:'',flash:0,hits:0,touches:{}};
}

// A smooth 50–65 m hump. The renderer samples the same profile as the tires.
export function crest(offset,rise,half){
  if(Math.abs(offset)>=half)return {height:0,grade:0,curvature:0};
  const a=offset*Math.PI/half;
  return {height:rise*.5*(1+Math.cos(a)),grade:-rise*.5*Math.PI/half*Math.sin(a),
    curvature:-rise*.5*(Math.PI/half)**2*Math.cos(a)};
}

export function vertical(d,road,grade,curvature,speed,dt){
  const slope=Math.atan(grade);
  if(d.y===null){d.y=road;d.pitch=slope;}
  if(!d.air && d.landed<=0 && curvature<0 && -curvature*speed*speed>gravity && grade>.01 && speed>0){
    d.air=true;d.airTime=0;d.jumps++;
    d.y=road;d.clearance=0;
    d.vy=clamp(speed*grade,0,7);
    d.pitch=slope;
    return 0;
  }
  let landing=0;
  if(d.air){
    d.airTime+=dt;
    d.y+=d.vy*dt-gravity*.5*dt*dt;
    d.vy-=gravity*dt;
    d.pitch+= (clamp(Math.atan2(d.vy,Math.max(5,speed)),-.21,.22)-d.pitch)*(1-Math.exp(-dt*5));
    if(d.airTime>.06 && d.y<=road && d.vy<=speed*grade){
      landing=Math.max(0,speed*grade-d.vy);
      d.air=false;d.landed=.58;
      d.spring-=Math.min(3.5,landing*.54);
    }
  }
  if(!d.air){
    d.y=road;d.vy=speed*grade;
    d.pitch+=(slope-d.pitch)*(1-Math.exp(-dt*21));
  }
  d.clearance=Math.max(0,d.y-road);
  // Damped bump stop and rebound, substepped for slower frames.
  const count=Math.ceil(dt*120)||1,h=dt/count;
  for(let i=0;i<count;i++){
    d.spring+=(-235*d.compression-13*d.spring)*h;
    d.compression=clamp(d.compression+h*d.spring,-.13,.068);
  }
  return landing;
}

export function recover(d,dt){
  const fade=Math.exp(-dt*.81);
  d.front*=fade;d.rear*=fade;d.pull*=fade;
  d.side*=Math.exp(-dt*3.9);
  d.spin*=Math.exp(-dt*5.5);
  d.flash=Math.max(0,d.flash-dt);
  d.landed=Math.max(0,d.landed-dt);
}

// A sliding panel can touch every frame. Allow short gaps from the
// separation impulse without counting the same scrape as a new crash.
export function newImpact(d,obstacle,time){
  const previous=d.touches[obstacle];
  d.touches[obstacle]=time;
  return previous===undefined || time-previous>.35;
}

// Normalized position on the struck body. Positive along is the nose.
// A glancing blow at the axle creates a larger yaw moment than a door rub.
export function impact(d,along,across,forwardImpulse,rightImpulse,severity){
  const strength=clamp(severity/8,.11,1);
  const front=along>.44,rear=along<-.44;
  const side=across<0?'LEFT':'RIGHT';
  const zone=front?'FRONT':rear?'REAR':side+' SIDE';
  d.lastHit=(front||rear)&&Math.abs(across)>.35?zone+' '+side:zone;
  d.flash=2.8;d.hits++;
  d.side=clamp(d.side+rightImpulse,-6,6);
  d.spin=clamp(d.spin+.13*(across*forwardImpulse*.54-along*rightImpulse),-1.15,1.15);
  if(front){
    d.front=Math.min(1,d.front+strength);
    d.pull=clamp(d.pull+across*strength*.18,-.16,.16);
  }else if(rear){
    d.rear=Math.min(1,d.rear+strength);
  }else{
    d.pull=clamp(d.pull+across*strength*.14,-.14,.14);
    d.rear=Math.min(1,d.rear+strength*.61);
  }
  d.spring-=.92*strength;
}

function footprint(p){
  const [w,f,r,h]=sizes[p.car.kind==='mclaren'?'f1':p.car.kind];
  const x=Math.cos(p.yaw),z=-Math.sin(p.yaw),offset=(f-r)/2;
  const yaw=p.yaw+(p.drift||0);
  const side=p.motion.side+(p.slide||0)*.6+(p.lateralSpeed||0);
  return {x:p.pos.x+z*offset,z:p.pos.z-x*offset,w,l:(f+r)/2,h,
    rx:x,rz:z,fx:z,fz:-x,vx:-Math.sin(yaw)*p.speed+x*side,vz:-Math.cos(yaw)*p.speed+z*side};
}
function radius(b,x,z){
  return b.w*Math.abs(x*b.rx+z*b.rz)+b.l*Math.abs(x*b.fx+z*b.fz);
}
function local(b,x,z){
  const dx=x-b.x,dz=z-b.z;
  return {along:clamp((dx*b.fx+dz*b.fz)/b.l,-1,1),across:clamp((dx*b.rx+dz*b.rz)/b.w,-1,1)};
}

// Separating-axis test for two oriented rectangles, including the height
// of each car so a jump can clear a lower vehicle.
export function contact(a,b){
  const A=footprint(a),B=footprint(b);
  if(a.pos.y+A.h<b.pos.y || b.pos.y+B.h<a.pos.y)return null;
  const dx=B.x-A.x,dz=B.z-A.z;
  let depth=Infinity,nx=0,nz=0;
  for(const [x,z] of [[A.rx,A.rz],[A.fx,A.fz],[B.rx,B.rz],[B.fx,B.fz]]){
    const dot=dx*x+dz*z;
    const overlap=radius(A,x,z)+radius(B,x,z)-Math.abs(dot);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;nx=dot>=0?x:-x;nz=dot>=0?z:-z;}
  }
  const tangent=-dx*nz+dz*nx,ra=radius(A,-nz,nx),rb=radius(B,-nz,nx);
  const t=(Math.max(-ra,tangent-rb)+Math.min(ra,tangent+rb))*.5;
  const advance=radius(A,nx,nz)-depth*.5;
  const x=A.x+advance*nx-t*nz,z=A.z+advance*nz+t*nx;
  const closing=Math.max(0,(A.vx-B.vx)*nx+(A.vz-B.vz)*nz);
  const rub=Math.abs((A.vz-B.vz)*nx-(A.vx-B.vx)*nz);
  const massA=a.car.v.mass,massB=b.car.v.mass;
  return {depth,nx,nz,x,z,closing,rub,share:massB/(massA+massB),a:local(A,x,z),b:local(B,x,z)};
}
