import {cartoon} from '../edition.mjs';
import {SPECIALS,abilities} from '../race/abilities.mjs';
import {abilityFX} from './ability-fx.js';
import * as T from 'three';
import {ITEMS,activate,stepItem,itemState,strike,inJet,pickupLayout,collectPickup,grantPickup} from '../race/items.mjs';

function jets(car,spec){
  const plume=new T.Group();
  const tube=new T.CylinderGeometry(.11,.73,1,18,22,true).rotateX(Math.PI/2).translate(0,0,.5);
  const clock={value:0};
  // Advect hot pockets down the exhaust and soften each plume at the rim.
  const vertexShader=`
    uniform float clock;
    varying vec2 st;
    varying float facing;
    void main(){
      st=uv;
      vec3 v=position;
      float a=v.z*23.-clock*29.;
      float wave=sin(a)*.11+cos(3.*a+st.x*12.566)*.08;
      v.xy*=1.+wave+.7*sin(v.z*3.14159);
      v.xy+=vec2(sin(a*.51),cos(a*.62))*.22*v.z;
      vec4 mv=modelViewMatrix*vec4(v,1.);
      facing=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
      gl_Position=projectionMatrix*mv;
    }`;
  const fragmentShader=`
    uniform float clock;
    uniform vec3 tint;
    uniform float intensity;
    varying vec2 st;
    varying float facing;
    void main(){
      float a=st.x*6.283185;
      float w=st.y*27.-clock*24.;
      float band=.6+.25*sin(w+a*3.+sin(w*.5))+.15*sin(w*.57-a*4.+clock);
      float fade=(1.-smoothstep(.06,.98,st.y))*smoothstep(.0,.12,st.y+.045);
      float strength=(.24+.76*band)*(.13+.87*facing)*fade;
      gl_FragColor=vec4(tint,intensity*strength);
      #include <colorspace_fragment>
    }`;
  const exhaust=car.v.exhaust;
  const ports=exhaust[0]===0?[0]:[-exhaust[0],exhaust[0]];
  const parts=[];
  for(const x of ports){
    for(let i=0;i<7;i++){
      const color=i===0?0xfff5cf:i===1?0xffc840:spec.color;
      const material=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,side:T.DoubleSide,
        uniforms:{clock,tint:{value:new T.Color(color)},intensity:{value:i===0?1.9:i===1?1.1:i===2?.85:.62}},
        depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});
      const m=new T.Mesh(tube,material);
      m.position.set(x,Math.max(exhaust[1],.38),exhaust[2]-.06);
      const r=i===0?.13:i===1?.21:i===2?.35:.10;
      m.scale.set(r,r,1);plume.add(m);parts.push(m);
    }
  }
  car.group.add(plume);plume.visible=false;
  return (time,left)=>{
    clock.value=time;plume.visible=left>0;
    if(!plume.visible)return;
    const reach=spec.reach*Math.min(1,left*3,(spec.seconds-left)*6+.25);
    parts.forEach((mesh,j)=>{
      const i=j%7,a=time*22+j*7;
      mesh.scale.z=reach*(i===0?.25:i===1?.43:i===2?1:.49+.28*Math.sin(a))*(.87+.13*Math.sin(42*time+j));
      mesh.rotation.x=-(i<3?.045:.12+.09*Math.cos(a));
      mesh.rotation.y=i<3?.025*Math.sin(a):.18*Math.sin(a);
    });
  };
}

export function raceItems(scene,track,player,rivals,pose,notify,emit,allowed=true,sound=()=>{},halfWidth=7){
  const field=[player,...rivals];
  const remoteMissiles=[],visualMissiles=[];
  const fx=abilityFX(scene,field,pose);
  const skills=abilities(field,track.length,(type,p,other)=>{
    fx.event(type,p,other);
    if(type==='hit'){
      if(p===player||other===player)sound('hit');
      const kind=SPECIALS[other.car.kind].type;
      if(kind==='missile')emit(p,true);
      if(p===player)notify({ice:'FROZEN',bolt:'POWER CUT',missile:'MISSILE HIT'}[kind],124);
      else if(other===player&&kind==='missile')notify('DIRECT HIT',860);
    }
    if(p!==player)return;
    if(type==='cast'){
      const skill=SPECIALS[p.car.kind];
      sound(skill.type);
      notify(skill.name.toUpperCase()+(other>1?' × '+other:''),{missile:376,ice:940,bolt:635,shield:502}[skill.type]);
    }
    if(type==='warning'){sound('warning');notify('INCOMING MISSILE',185);}
    if(type==='block'){sound('block');notify('SHIELD BLOCK',817);}
    if(type==='miss'){sound('miss');notify('MISSILE EVADED',209);}
  },allowed);
  const flames=field.map(p=>p.car.kind==='duck'?null:jets(p.car,ITEMS[p.car.kind]));
  const eggGeo=new T.SphereGeometry(1,30,24);
  const v=eggGeo.attributes.position;
  for(let i=0;i<v.count;i++){
    const factor=.47-.071*v.getY(i);
    v.setXYZ(i,v.getX(i)*factor,v.getY(i)*.62,v.getZ(i)*factor);
  }
  eggGeo.computeVertexNormals();
  const shell=new T.MeshStandardMaterial({color:0xfff9df,roughness:.31});
  const ring=new T.MeshBasicMaterial({color:0xffb223,toneMapped:false});
  const eggs=Array.from({length:3},()=>{
    const mesh=new T.Group(),body=new T.Mesh(eggGeo,shell);
    body.castShadow=true;mesh.add(body);
    const warning=new T.Mesh(new T.TorusGeometry(.72,.043,9,32),ring);
    warning.rotation.x=Math.PI/2;warning.position.y=-.56;mesh.add(warning);
    const spot=new T.Mesh(new T.SphereGeometry(1,14,10),ring);
    spot.scale.set(.19,.18,.06);spot.position.set(0,-.04,.438);mesh.add(spot);
    mesh.scale.setScalar(.70);mesh.visible=false;scene.add(mesh);
    return {mesh,body,warning,life:0};
  });
  function createPickupBoxes(){
    // Bright rotating arcade pickup boxes. Shared geometries and materials;
    // no per-frame allocations or photo textures. Hidden in no-item/online races.
    const pickupGeo=new T.BoxGeometry(1.02,1.02,1.02);
    const crystalGeo=new T.OctahedronGeometry(.41);
    const borderGeo=new T.TorusGeometry(.82,.045,6,22);
    const shellMaterials=Object.fromEntries([['boost',0x13afef],['dual',0xffa729],['special',0xe950c4]].map(([type,color])=>[type,
      new T.MeshStandardMaterial({color,roughness:.32,metalness:.05,emissive:color,emissiveIntensity:.14})]));
    const icons={boost:'⚡',dual:'+',special:'★'};
    const iconMats=Object.fromEntries(Object.entries(icons).map(([type,icon])=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.font='bold 49px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(icon,32,33);
      return [type,new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false})];
    }));
    const iconGeo=new T.PlaneGeometry(.67,.67);
    const gold=new T.MeshBasicMaterial({color:0xffdf55,toneMapped:false});

    return pickupLayout(track.length,halfWidth,s=>track.kSmooth[track.sToIdx(s)]||0).map(box=>{
      const mesh=new T.Group();mesh.name='Arcade pickup '+box.type;
      const crystal=new T.Mesh(crystalGeo,gold);
      const shell=new T.Mesh(pickupGeo,shellMaterials[box.type]);
      crystal.position.y=.72;mesh.add(shell,crystal);
      for(let face=0;face<4;face++){
        const symbol=new T.Mesh(iconGeo,iconMats[box.type]),a=face*Math.PI/2;
        symbol.rotation.y=a;symbol.position.set(.515*Math.sin(a),0,.515*Math.cos(a));mesh.add(symbol);
      }
      const ring=new T.Mesh(borderGeo,gold);ring.rotation.x=Math.PI/2;ring.position.y=-.68;mesh.add(ring);
      pose(box.s,box.lat,mesh.position);box.y=mesh.position.y;
      mesh.visible=false;scene.add(mesh);return Object.assign(box,{mesh});
    });
  }
  const pickupBoxes=cartoon?createPickupBoxes():[];
  function use(p){
    if(!allowed||!activate(p))return false;
    const spec=ITEMS[p.car.kind];
    if(spec.egg){
      const egg=eggs.find(e=>!e.life);
      egg.owner=p;egg.life=9;egg.mesh.visible=true;egg.start=p.s-1.3;egg.speed=p.speed;egg.lat=p.lat;
      egg.mesh.rotation.y=p.yaw;
      pose(egg.start,p.lat,egg.mesh.position);egg.mesh.position.y+=.46;
    }
    if(p===player){sound(spec.egg?'trap':'boost');notify(spec.egg?'EGG DROPPED':spec.name.toUpperCase(),spec.egg?710:296);}
    return true;
  }
  function hit(target,egg,side){
    if(cartoon){
      if(target.special.immune||skills.block(target)||!strike(target,egg,side))return;
      if(target===player){sound('hit');notify(egg?'EGG SLIP':'FLAME HIT',111);}
    }else{
      if(skills.block(target)||target.special.immune||!strike(target,egg,side))return;
      if(target===player)notify(egg?'EGG SLIP':'FLAME HIT',111);
    }
    emit(target,egg);
  }
  return {
    use,skills,
    applyNetworkEvent(e,byID){
      const source=byID(e.source),target=byID(e.target);
      if(!source?.item||!source?.special)return;
      if(target&&(!target.item||!target.special))return;
      if(cartoon&&e.action.startsWith('pickup-')){
        const type=e.action.slice(7);const box=pickupBoxes[e.side];if(box)box.wait=e.duration;
        grantPickup(source,type,e.factor,true);
        if(source===player){sound(({boost:'charge',dual:'rare',special:'pickup'})[type]);notify('POWER-UP READY!',880);fx.event('pickup',player);}
      }else if(e.action==='activate'){
        source.item.wait=0;source.item.stun=0;source.item.active=0;use(source);
      }else if(e.action==='cast'){
        const spec=SPECIALS[source.car.kind];source.special.wait=spec.reload/(1+(source.special.catchup||0));source.special.catchup=0;source.special.uses++;
        if(spec.type==='shield')source.special.shield=e.duration;
        fx.event('cast',source,e.side);
        if(source===player){sound(spec.type);notify(spec.name.toUpperCase(),635);}
      }else if(e.action==='warning'&&target){
        target.special.incoming++;remoteMissiles.push({owner:source,q:target,gap:(target.s-source.s+track.length)%track.length,lat:source.lat,age:0,duration:e.duration});
        if(target===player){sound('warning');notify('INCOMING MISSILE',185);}
      }else if(e.action==='arc'&&target)fx.event('arc',source,target);
      else if(e.action==='block'&&target){target.special.pulse=.42;target.special.blocks++;if(target.car.v.balance){target.special.shield=0;target.special.immune=Math.max(target.special.immune,.75);}if(target===player){sound('block');notify('SHIELD BLOCK',817);}}
      else if(target&&['ice','bolt','missile','egg','flame'].includes(e.action)){
        if(e.action==='egg'||e.action==='flame'){
          target.item.stun=0;strike(target,e.action==='egg',e.side);emit(target,e.action==='egg');
          if(e.action==='egg'){const egg=eggs.find(x=>x.life&&x.owner===source);if(egg)egg.life=0;}
        }else{
          if(cartoon){
            target.item.stun=e.duration;if(!target.car.v.balance)target.item.active=0;target.special.immune=e.duration+(target.car.v.balance?4:.65);target.speed*=e.factor;
          }else{
            target.item.stun=e.duration;target.item.active=0;target.special.immune=e.duration+.65;target.speed*=e.factor;
          }
          if(e.action==='ice')target.special.ice=e.duration;else if(e.action==='bolt')target.special.shock=e.duration;
          else{target.motion.rear=Math.max(.65,target.motion.rear);target.motion.spin=e.side*.55;target.motion.side=target.motion.spin*4;}
          fx.event('hit',target,source);
        }
        if(target===player||source===player)sound('hit');
        if(target===player)notify(({ice:'FROZEN',bolt:'POWER CUT',missile:'MISSILE HIT',egg:'EGG SLIP',flame:'FLAME HIT'})[e.action],124);
      }
    },
    get pickups(){return pickupBoxes.map(({s,lat,wait,type})=>({s,lat,wait,type}));},
    get count(){return eggs.filter(e=>e.owner===player&&e.life>0).length;},
    reset(){
      skills.reset();fx.reset();remoteMissiles.length=0;visualMissiles.length=0;
      field.forEach((p,i)=>{p.item=itemState(i===0?0:3+i*.67);flames[i]?.(0,0);});
      for(const e of eggs){e.mesh.visible=false;e.life=0;}
      for(const box of pickupBoxes){box.wait=0;box.mesh.visible=false;}
    },
    update(time,dt,enabled,online=false){
      enabled=enabled&&allowed;
      for(const box of pickupBoxes){
        if(online&&box.wait>0)box.wait=Math.max(0,box.wait-dt);
        const racer=collectPickup(box,field,track.length,dt,enabled);
        if(racer===player){
          sound(({boost:'charge',dual:'rare',special:'pickup'})[box.type]);notify(({boost:'BOOST READY!',dual:'POWER-UP! BOOST + SPECIAL CHARGE',special:'SPECIAL CHARGED!'})[box.type],880);
          fx.event('pickup',player);
        }
        box.mesh.visible=(enabled||online)&&box.wait===0;
        if(box.mesh.visible){
          box.mesh.rotation.y=time*1.7+box.row*.5;
          box.mesh.position.y=box.y+1.03+.15*Math.sin(time*3+box.i);
          box.mesh.scale.setScalar(.9+.07*Math.sin(time*4+box.row));
        }
      }
      skills.update(dt,enabled);
      field.forEach((p,i)=>{
        if(enabled && i>0 && !p.item.wait && p.speed>11 && !p.finished){
          const egg=p.car.kind==='duck';
          const chased=field.some(q=>q!==p && (p.s-q.s+track.length)%track.length<32 && Math.abs(q.lat-p.lat)<2.45);
          if(egg?(chased || time>9 && !p.item.uses):Math.abs(track.kSmooth[p.idx])<.0045 && (chased||p.speed<p.car.v.top*.8))use(p);
        }
        stepItem(p,dt);
        const state=p.item;
        flames[i]?.(time,state.active);
        if(enabled&&state.active>0)for(const target of field){
          if(target===p||state.targets.has(target)||!inJet(p,target))continue;
          state.targets.add(target);hit(target,false,target.lat>p.lat?1:-1);
        }
      });
      for(const e of eggs){
        if(!e.life)continue;
        e.life=Math.max(0,e.life-dt);
        const t=9-e.life,u=Math.min(1,t/.52);
        const pos=e.mesh.position;
        // The tossed egg inherits forward speed and loses it on landing.
        pose(e.start+e.speed*.52*(u-.38*u*u)-u*2.4,e.lat,pos);
        pos.y+=.44+2.19*u*(1-u)+Math.max(0,.25-(t-.52)*.9)*Math.abs(Math.sin(Math.max(0,t-.52)*12));
        e.body.rotation.x=u*2*Math.PI;
        e.warning.visible=u===1;e.warning.scale.setScalar(1.47+.16*Math.sin(9*t));
        if(enabled && t>.1)for(const p of field){
          if(p===e.owner||p.motion.air||p.finished)continue;
          const dx=pos.x-p.pos.x,dz=pos.z-p.pos.z,s=Math.sin(p.yaw),c=Math.cos(p.yaw);
          if(Math.abs(pos.y-p.pos.y)<1.65 && Math.abs(dx*c-dz*s)<p.car.v.wheelX+.51 &&
            Math.abs(dx*s+dz*c)<p.car.v.base*.58+.81){
            hit(p,true,p.lat>e.lat?1:-1);e.life=0;break;
          }
        }
        e.mesh.visible=e.life>0;
      }
      for(let i=remoteMissiles.length-1;i>=0;i--){const m=remoteMissiles[i];m.age+=dt;if(m.age>=m.duration){m.q.special.incoming=Math.max(0,m.q.special.incoming-1);remoteMissiles.splice(i,1);}}
      visualMissiles.splice(0,visualMissiles.length,...skills.missiles,...remoteMissiles);fx.update(time,dt,visualMissiles);
    }
  };
}
