import * as T from 'three';

const steel=0x536982,navy=0x1e2e46,ivory=0xf7f5ec,signal=0xeb392f;

// One continuous shell. Duplicate rings at the paint boundaries so the
// bands stay crisp in the distance without overlapping cylinders.
function launcher(){
  const profile=[
    [.86,0,navy],[.83,.05,navy],[1,.08,steel],[1,.13,steel],
    [1,.13,ivory],[1,.54,ivory],[1,.54,navy],[1,.579,navy],
    [1,.579,ivory],[1,.698,ivory],[1,.698,signal],[1,.733,signal],
    [1,.733,ivory],[1,.783,ivory],[1.06,.802,ivory],[1.06,.868,ivory],
    [1.03,.89,ivory],[.94,.921,ivory],[.94,.921,signal],[.76,.951,signal],
    [.52,.976,signal],[.29,.992,signal],[0,1,signal]
  ];
  const segments=24;
  const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y-.5)),segments);
  const colors=[];
  for(let i=0;i<=segments;i++)for(const [,,tint] of profile){
    const c=new T.Color(tint);
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g;
}

// A shallow reflector, rolled rim and three struts meet at the feed.
// Build the receiver in its own frame so the dish, feed and legs turn
// together. All roof sizes share the same instanced geometry.
export function trackingArray(batch){
  const profile=[[1,.24],[1,.29],[.97,.29],[.93,.26],[.75,.17],[.5,.075],[.25,.019],[0,0]];
  const bowl=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),28);
  const pos=[],norm=[],color=[];
  function add(g,tint){
    const c=new T.Color(tint);
    const {position,normal}=g.attributes;
    for(const i of g.index.array){
      pos.push(position.getX(i),position.getY(i),position.getZ(i));
      norm.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      color.push(c.r,c.g,c.b);
    }
  }
  add(bowl,ivory);
  const hub=new T.Vector3(0,.83,0);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    const foot=new T.Vector3(.93*Math.sin(a),.255,.93*Math.cos(a));
    const rod=hub.clone().sub(foot);
    const align=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),rod.clone().normalize());
    add(new T.CylinderGeometry(.015,.024,rod.length(),5).applyQuaternion(align)
      .translate(...foot.lerp(hub,.5).toArray()),navy);
  }
  add(new T.CylinderGeometry(.054,.094,.23,8).translate(0,.83,0),steel);
  const array=new T.BufferGeometry();
  for(const [key,data] of [['position',pos],['normal',norm],['color',color]])
    array.setAttribute(key,new T.Float32BufferAttribute(data,3));
  return batch('telemetry dishes',array.rotateX(.86),{
    material:new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.62,metalness:.12})
  });
}

// Two different approaches. The first looks along the crawler way, the
// return passes the tracking station with a single launch pad beyond it.
export function launchSites({track,batch},box,drum){
  const paint=new T.MeshStandardMaterial({roughness:.47,metalness:.18});
  const vehicle=batch('launch fairings',launcher(),{material:paint});
  const truss=batch('launch truss',new T.BoxGeometry(.056,1,.059).rotateZ(Math.PI/4));
  const radome=batch('radomes',new T.IcosahedronGeometry(1,2));
  const beacon=batch('obstruction lights',new T.BoxGeometry(),{material:new T.MeshBasicMaterial()});
  for(const [x,z,height,side] of [[-55,-241,46,-1],[82,-726,62,-1],[870,-90,68,-1],[395,-329,42,1],[286,441,57,1]]){
    if(!track.farFromTrack(x,z,33))continue;
    const at=(dx,y,dz=0)=>new T.Vector3(x+dx*side,y,z+dz);
    const radius=height*.062;
    box(at(5,1),31,5,24,0,steel);
    box(at(5,3.5),32,.87,25,0,navy);
    box(at(0,5),18,3,14,0,steel);
    box(at(0,4.8),8,2.9,14.2,0,navy);
    vehicle(at(0,6+height*.5),radius,height,radius);
    for(const sign of [-1,1]){
      const d=sign*radius*1.42;
      vehicle(at(d,6+height*.318),radius*.42,height*.636,radius*.42);
      for(const level of [.19,.5])box(at(d*.76,6+height*level),radius,.93,1.5,0,steel);
    }
    // Braced service tower with open bays on all four faces. A square
    // bay spans seven metres. Rotate the diagonals around the upright.
    const levels=Math.floor(height/7);
    const mast=radius*1.84+4.5;
    for(const dx of [-3.5,3.5])for(const dz of [-3.5,3.5])
      box(at(mast+dx,4+levels*3.5,dz),.71,7*levels,.71,0,navy);
    box(at(mast,4+levels*3.5),2.7,7*levels,3.2,0,steel);
    for(let n=0;n<=levels;n++){
      const y=4+n*7;
      box(at(mast,y),8.64,.73,8.64,0,n%3?steel:navy);
      if(n<levels)for(let i=0;i<4;i++){
        const a=i*Math.PI*.5;
        truss(at(mast+3.5*Math.sin(a),y+3.5,3.5*Math.cos(a)),9.9,9.9,9.9,
          a+(n%2)*Math.PI,steel);
      }
      if(n>=2&&n%3===0||n===levels){
        box(at(mast*.66,y+.74),mast*.72,1.5,5.5,0,navy);
        box(at(mast*.66,y+1.56),mast*.74,.26,5.69,0,0xfca030);
        box(at(mast+.2,y+1.62),7.8,2.7,7.8,0,steel);
      }
    }
    const roof=7*levels+4;
    box(at(mast+2,roof+4),.43,10,.43,0,navy);
    beacon(at(mast+2,roof+9),.73,.73,.73,0,0xff3b22);
  }
  for(const [x,z,r] of [[-64,-154,8],[764,-219,7],[45,-410,6],[-12,-644,9],[899,-220,7],[636,15,5],[-172,71,6]]){
    const at=(dx,y,dz=0)=>new T.Vector3(x+dx,y,z+dz);
    if(!track.farFromTrack(x,z,38))continue;
    box(at(0,4),42,11,29,0,steel);
    box(at(0,7),43,3,30,0,0x1b3858);
    box(at(0,9.4),44,.68,31,0,ivory);
    // Set the tracking room back from a two-storey equipment wing.
    // The wing runs along the apron and steps down to the service lane.
    if(x===764||x===-64){
      const side=x===764?-1:1;
      box(at(0,2.2,side*28),37,7,30,0,steel);
      box(at(0,5.8,side*28),38,.54,31,0,ivory);
      box(at(0,4.8,side*28),37.41,.76,30.41,0,signal);
      box(at(0,3.1,side*28),37.5,2,30.45,0,navy);
      for(let z=17;z<44;z+=5)box(at(18.75,2.5,side*z),.5,6,.43,0,ivory);
    }
    drum(at(0,13),r*.81,7,r*.81,0,steel);
    drum(at(0,16),r*1.14,2,r*1.14,0,navy);
    drum(at(0,17),r*1.17,.7,r*1.17,0,ivory);
    radome(at(0,17+r*.39),r,r,r,0,ivory);
    for(let i=-5;i<=5;i++)box(at(i*3.94,5),.43,9,30.4,0,steel);
    for(let i=0;i<3;i++){
      const h=13+i*2;
      box(at(13+i*2,h),.24,2*h-17,.24,0,navy);
      beacon(at(13+i*2,2*h-8.5),.49,.49,.49,0,0xff6525);
    }
  }
}
