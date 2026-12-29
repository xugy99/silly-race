import * as T from 'three';
import {SPECIALS} from '../race/abilities.mjs';

const up=new T.Vector3(0,1,0);
const solid=color=>new T.MeshBasicMaterial({color,toneMapped:false});
function mesh(parent,shape,mat,x=0,y=0,z=0){
  const m=new T.Mesh(shape,mat);
  m.position.set(x,y,z);parent.add(m);return m;
}
function glow(color,opacity){
  return new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false});
}
function dome(group){
  // Fade the front face over the car and light up grazing angles and cell borders.
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock:{value:0},pulse:{value:0}},
    vertexShader:`
      varying vec2 st; varying vec3 N,V;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal; V=-v.xyz; st=uv; gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 st; varying vec3 N,V; uniform float clock,pulse;
      void main(){
        vec2 p=st*vec2(22.,10.);
        vec2 s=vec2(1.,1.73205),a=mod(p,s)-.5*s,b=mod(p+.5*s,s)-.5*s;
        vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
        float line=smoothstep(.47,.5,max(h.x,dot(h,vec2(.5,.866))));
        float rim=pow(1.-abs(dot(normalize(N),normalize(V))),2.4);
        float scan=pow(.5+.5*cos(23.*st.y-clock*4.),9.);
        float light=clamp(rim+line*(.18+scan*.33)+pulse*.55,0.,1.);
        gl_FragColor=vec4(mix(vec3(.04,.36,.96),vec3(.53,1.,1.),light),.046+light*.87);
      }`
  });
  return mesh(group,new T.SphereGeometry(1,48,28),mat);
}
function rocket(group){
  const body=new T.Group();group.add(body);
  const red=solid(0xff3914),steel=solid(0xe9f5ff),dark=solid(0x282537);
  mesh(body,new T.CylinderGeometry(.134,.16,.92,12),steel);
  mesh(body,new T.ConeGeometry(.14,.39,12),red,0,.65);
  mesh(body,new T.CylinderGeometry(.165,.155,.13,12),dark,0,-.45);
  for(let i=0;i<4;i++){
    const fin=mesh(body,new T.BoxGeometry(.048,.31,.23),red);
    fin.rotation.y=i*Math.PI/2;fin.translateZ(.19);fin.position.y=-.32;
  }
  const fire=mesh(body,new T.ConeGeometry(.164,1.5,12),solid(0xffb11c),0,-1.24);
  fire.rotation.x=Math.PI;
  mesh(body,new T.SphereGeometry(.22,12,8),glow(0xff6611,.94),0,-.61);
  const trail=mesh(body,new T.ConeGeometry(.32,3.4,12),glow(0xff480d,.46),0,-2.18);
  trail.rotation.x=Math.PI;
  return body;
}
function bolt(group){
  const lines=[],shape=new T.CylinderGeometry(1,1,1,5);
  const core=solid(0xfaf1ff),outer=glow(0x8040ff,.86);
  for(let i=0;i<18;i++){
    const node=new T.Group();group.add(node);
    mesh(node,shape,core);mesh(node,shape,outer).scale.set(3.6,1,3.6);
    lines.push(node);
  }
  const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3();
  return (from,to,time)=>{
    a.copy(from.pos);a.y+=1;
    lines.forEach((node,i)=>{
      const t=(i+1)/lines.length,w=Math.sin(Math.PI*t);
      b.lerpVectors(from.pos,to.pos,t);
      b.x+=w*Math.sin(i*12.1+time*53)*.65;
      b.y+=1+w*(1.15+.68*Math.sin(i*4.3-time*41));
      b.z+=w*Math.cos(i*2.9+time*45)*.67;
      node.position.lerpVectors(a,b,.5);
      axis.subVectors(b,a);node.scale.set(.051,axis.length()+.04,.051);
      node.quaternion.setFromUnitVectors(up,axis.normalize());a.copy(b);
    });
  };
}
export function abilityFX(scene,field,pose){
  // Reuse transient effects. Create geometry only on the first cast.
  const pool=[];
  function take(type,build){
    let entry=pool.find(e=>e.type===type&&!e.group.visible);
    if(!entry){
      const group=new T.Group();scene.add(group);
      entry={type,group,model:build(group)};pool.push(entry);
    }
    entry.group.visible=true;entry.age=0;
    return entry;
  }
  function burst(p,ice){
    const e=take(ice?'wave':'burst',group=>{
      const mat=glow(ice?0x49dbff:0xff621e,.95);
      for(let i=0;i<3;i++){
        const ring=mesh(group,new T.TorusGeometry(1,.014+i*.009,6,72),mat,0,.15+i*.1);
        ring.rotation.x=Math.PI/2;ring.scale.setScalar(1-i*.125);
      }
      const shard=new T.OctahedronGeometry(1),bright=solid(ice?0xbefaff:0xffb12d);
      for(let i=0;i<30;i++){
        const angle=i*Math.PI/15;
        const m=mesh(group,shard,i%3?mat:bright,Math.cos(angle),0,Math.sin(angle));
        m.rotation.set(angle,angle*2,angle*3);
      }
      return mat;
    });
    e.group.position.copy(p.pos);
    e.animate=()=>{
      const t=e.age/(ice?.86:.52);
      e.model.opacity=Math.max(0,1-t);
      const r=ice?1+SPECIALS[p.car.kind].range*t*t:.6+4*t;
      e.group.children.forEach((m,i)=>{
        if(i<3)m.scale.setScalar(r*(1-i*.125));
        else{
          const angle=i*Math.PI/15;
          m.position.set(Math.cos(angle)*r,.28+(i%6+1)*t*(1-t)*2,Math.sin(angle)*r);
          m.scale.set(.13,.24+(i%4)*.1,.13).multiplyScalar(1-t);
        }
      });
      return t<1;
    };
  }
  function event(type,p,q){
    if(type==='pickup')burst(p,false);
    if(type==='arc'){
      const e=take('arc',bolt);
      e.animate=time=>{e.model(p,q,time);return e.age<.58;};
    }
    if(type==='cast'&&SPECIALS[p.car.kind].type==='ice')burst(p,true);
    if(type==='hit'&&SPECIALS[q.car.kind].type==='missile')burst(p,false);
  }
  const cars=field.map(p=>{
    const root=new T.Group();scene.add(root);root.visible=false;
    const k=p.car.kind,truck=k==='truck',duck=k==='duck';
    const shield=SPECIALS[k].type==='shield'?dome(root):null;
    if(shield){
      shield.position.y=truck?1.45:duck?.75:1;
      shield.scale.set(...(duck?[1.64,1.65,2.03]:truck?[2.58,3.45,5.75]:[1.87,2.28,3.55]));
    }
    const frost=new T.Group();root.add(frost);
    const shard=new T.OctahedronGeometry(1);
    const clear=new T.MeshPhongMaterial({color:0x76deff,transparent:true,opacity:.78,
      emissive:0x1979aa,flatShading:true,shininess:85});
    const spark=glow(0x97efff,.76);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      const m=mesh(frost,shard,i%3?clear:spark,Math.cos(a)*(p.car.v.wheelX+.15),.56,
        Math.sin(a)*(p.car.v.base*.55+.54));
      m.scale.set(.26,.6+(i%5)*.2,.29);m.rotation.z=-.38*Math.cos(a);m.rotation.x=.36*Math.sin(a);
    }
    const zap=new T.Group();root.add(zap);
    for(let i=0;i<3;i++){
      const m=mesh(zap,new T.TorusGeometry(1,.025,5,12),glow(0xb598ff,.93),0,.84);
      m.scale.set(1.39,2.1,1);m.rotation.x=1.3+i*.28;
    }
    return time=>{
      const a=p.special;
      root.visible=!!(a.shield||a.ice||a.shock);if(!root.visible)return;
      root.position.copy(p.pos);root.rotation.copy(p.car.group.rotation);
      if(shield){
        shield.visible=a.shield>0;
        shield.material.uniforms.clock.value=time;
        shield.material.uniforms.pulse.value=a.pulse/.42;
      }
      frost.visible=a.ice>0;frost.scale.y=Math.min(1,a.ice*2.6);
      zap.visible=a.shock>0;zap.rotation.y=.3*Math.sin(time*39);
      zap.position.y=.27*Math.sin(time*32);
    };
  });
  const next=new T.Vector3(),axis=new T.Vector3();
  function update(time,dt,missiles){
    for(const m of missiles){
      if(m.view)continue;
      const e=m.view=take('rocket',rocket);
      e.animate=()=>{
        if(!missiles.includes(m))return false;
        const t=m.age/m.duration;
        function position(u,v){
          pose(m.q.s-(1-u)*m.gap,m.lat+u*(m.q.lat-m.lat),v);
          v.y+=1.6-.75*u+Math.sin(Math.PI*u)*1.85;
        }
        position(t,e.group.position);position(t+.015,next);
        e.model.quaternion.setFromUnitVectors(up,axis.subVectors(next,e.group.position).normalize());
        return true;
      };
    }
    for(const f of cars)f(time);
    for(const e of pool)if(e.group.visible){
      e.age+=dt;
      if(!e.animate(time)){e.group.visible=false;e.animate=null;}
    }
  }
  return {event,update,reset(){
    for(const e of pool){e.group.visible=false;e.animate=null;}
    for(const f of cars)f(0);
  }};
}
