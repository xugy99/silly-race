import {cartoon,modern} from '../edition.mjs';
import * as T from 'three';
import {vehicleModelURL} from '../../assets/vehicles/catalog.mjs';
import {racingYokeAngle} from './steering-grip.mjs';
import {fitPigSteeringGrip} from './pig-steering-grip.js';
import {rpmFor} from './instruments.js';
import {loadModel} from './vehicle-finish.js';

// Blender's authored +X-forward rig maps to the browser's -Z-forward frame.
const uePoint = ([x,y,z])=>new T.Vector3(y/100,z/100,-x/100);
const mandatory=['Body','SteeringWheel','WheelFL','WheelFR','WheelRL','WheelRR'];
const sourceRotation=Math.PI/2;
const rad=Math.PI/180;

export async function fitPigShared(car,anisotropy,progress,preview=false) {
  const full=vehicleModelURL(car.kind);
  const lowDetail=cartoon&&!car.group.userData.player&&!car.group.userData.preview;
  const model=await loadModel(lowDetail?full.replace(/\.glb$/,'-lod.glb'):full,anisotropy,progress,false);
  car.group.userData.lod=lowDetail?'rival':'full';
  const rig=model.userData.pigRig;
  const expected=car.kind==='star'?6:4;
  if(!rig||!Array.isArray(rig.wheels)||rig.wheels.length!==expected)throw Error('Invalid shared pig rig wheel count');
  const nodes=expected===6?[...mandatory,'WheelML','WheelMR']:mandatory;
  const parts=Object.fromEntries([...nodes,'Cockpit'].map(n=>[n,model.getObjectByName('Export_'+n)]));
  if(nodes.some(n=>!parts[n]))throw Error('Shared pig GLB missing a rig part');
  const hide=new Set((rig.hidden_in_cockpit||[]).map(n=>n.replace('M_'+car.kind+'_','')));
  // A few original meshes contain pilot face or outer panels outside the
  // export's cockpit visibility list. They obscure the real hand contact.
  // Hide only in first person, never in chase or garage.
  if(car.kind==='abyss')for(const name of ['XiaoyuNose','XiaoyuMuzzle','V30XiaoyuEyeMask','V30XiaoyuRedChevron','HelmetVisor'])hide.add(name);
  if(car.kind==='ember'){hide.add('V19OrangeLivery');if(modern)hide.add('V31HelmetPearl');}
  // This helmet decal is 8–10 cm in front of the Modern eye. At lock
  // it covers the lower hand even with the main helmet shell hidden.
  if(modern&&car.kind==='manta')hide.add('S5NoseCarbonDark');
  if(modern&&car.kind==='rose')hide.add('V31YunyunHelmetPearl');
  if(car.kind==='star')hide.add('V22StarTurquoise');
  const usedSpinners=new Set();
  const brakes=[],mirrors=[];
  car.interior=[];car.driverParts=[];
  const prepare=(part,body=false)=>{
    part.rotation.y=sourceRotation;
    part.traverse(m=>{
      if(!m.isMesh)return;
      m.castShadow=!m.material.transparent;m.receiveShadow=true;
      if(m.castShadow)m.layers.enable(6);
      if(!modern)m.material.side=m.material.transparent?T.DoubleSide:T.FrontSide;
      const spec=JSON.parse(m.material.userData.octane||'{}');
      if(body&&hide.has(m.material.name))car.driverParts.push(m);
      if(body&&spec.role==='brake')brakes.push({m:m.material,glow:m.material.emissiveIntensity||1});
      if(body&&m.material.name==='MirrorGlass'){
        // Two lens islands use the rear camera, not a dark metallic fallback.
        const g=m.geometry.clone(),p=g.attributes.position,uv=new Float32Array(p.count*2);
        const bounds=[new T.Box2(),new T.Box2()];
        const q=new T.Vector2();
        for(let i=0;i<p.count;i++)bounds[Number(p.getZ(i)>0)].expandByPoint(q.set(p.getZ(i),p.getY(i)));
        for(let i=0;i<p.count;i++){
          const b=bounds[Number(p.getZ(i)>0)];
          uv[2*i]=1-(p.getZ(i)-b.min.x)/Math.max(.0001,b.max.x-b.min.x);
          uv[2*i+1]=(p.getY(i)-b.min.y)/Math.max(.0001,b.max.y-b.min.y);
        }
        g.setAttribute('uv',new T.BufferAttribute(uv,2));m.geometry=g;
        mirrors.push({mesh:m,off:m.material,live:new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false})});
      }
    });
  };
  prepare(parts.Body,true);
  // The small cabin pieces share paint with exterior panels. The orange
  // helmet strip sits above the nose vanes and covers the lower glove.
  // Use the existing view switch for those triangles only. Keep both
  // sets of indices and their original material in exterior views.
  const emberTrim=modern&&car.kind==='ember';
  if(car.kind==='star'||emberTrim){
    const paint=emberTrim?'V30EmberVaneOrange':'AccentPaint';
    const trim=[];parts.Body.traverse(m=>{if(m.isMesh&&m.material.name===paint)trim.push(m);});
    for(const m of trim){
      const g=m.geometry,p=g.attributes.position,idx=g.index,keep=[],inside=[];
      for(let i=0;i<(idx?.count??p.count);i+=3){
        const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
        const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
        const cabin=emberTrim?x<.1&&y>.67&&Math.abs(z)<.04:
          x>-.32&&x<.38&&y>.48&&y<.94&&Math.abs(z)<.40;
        (cabin?inside:keep).push(a,b,c);
      }
      if(inside.length){
        const hidden=m.clone();
        hidden.name=emberTrim?'Ember helmet strip':'Star cockpit-only trim obstruction';
        hidden.geometry=g.clone();hidden.geometry.setIndex(inside);
        m.geometry=g.clone();m.geometry.setIndex(keep);
        m.parent.add(hidden);car.driverParts.push(hidden);
      }
    }
  }
  car.chassis.add(parts.Body);
  for(const w of rig.wheels){
    const id=w.mesh.split('/').at(-1);
    const at=uePoint(w.at);
    const spinner=car.spinners.filter(s=>!usedSpinners.has(s)&&Math.sign(s.parent.position.x)===Math.sign(at.x)).sort((a,b)=>a.parent.position.distanceToSquared(at)-b.parent.position.distanceToSquared(at))[0];
    if(!spinner)throw Error('No wheel pivot for '+id);
    if(!parts[id])throw Error('Missing wheel mesh '+id);
    usedSpinners.add(spinner);spinner.parent.position.copy(at);
    spinner.userData.radius=at.y;
    prepare(parts[id]);spinner.add(parts[id]);
  }
  // Native-authored cockpit mesh and independent steering wheel; exterior
  // driver is hidden only in first person, not garage, chase or replays.
  const cockpit=parts.Cockpit;if(cockpit){prepare(cockpit);car.chassis.add(cockpit);cockpit.visible=false;car.interior.push(cockpit);}
  const tilt=new T.Group();tilt.position.copy(uePoint(rig.steering_wheel_at));tilt.rotation.x=rig.steering_wheel_tilt*rad;
  const spin=new T.Group();tilt.add(spin);prepare(parts.SteeringWheel);spin.add(parts.SteeringWheel);
  car.chassis.add(tilt);
  if(cockpit){tilt.visible=false;car.interior.push(tilt);}
  const grip=preview?null:fitPigSteeringGrip(car,cockpit||parts.Body,tilt,spin,rig,Boolean(cockpit));
  car.turnWheel=angle=>{const turn=racingYokeAngle(angle);spin.rotation.z=turn;grip?.(turn);};
  car.resetHands=()=>car.turnWheel(0);
  car.turnWheel(0);
  if(rig.eye_at){const eye=uePoint(rig.eye_at);car.v.cock=[eye.y,-eye.z];car.v.eyeX=eye.x;}
  const displays=[];
  for(const r of rig.readouts||[]){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const ctx=canvas.getContext('2d');
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const plane=new T.Mesh(new T.PlaneGeometry(r.size/100*3.7,r.size/100),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
    plane.position.copy(uePoint(r.at));plane.rotation.x=-r.pitch*rad;plane.rotation.y=r.yaw*rad;
    car.chassis.add(plane);plane.visible=false;car.interior.push(plane);displays.push({r,ctx,texture,last:''});
  }
  car.paintInstruments=(speed,rev,gear,_map,_index,_note,rpm)=>{
    for(const d of displays){
      const value=d.r.shows==='wheel'?((gear<0?'R':gear===0?'N':gear)+'  '+Math.round(Math.abs(speed)*3.6)):d.r.shows==='speed'?Math.round(Math.abs(speed)*3.6):d.r.shows==='gear'?(gear<0?'R':gear):Math.round(rpm??rpmFor(car.kind,rev));
      const label=String(value);if(label===d.last)continue;d.last=label;
      d.ctx.clearRect(0,0,256,64);d.ctx.font='bold 52px monospace';d.ctx.textAlign='center';d.ctx.textBaseline='middle';d.ctx.fillStyle='#55f8ff';d.ctx.fillText(label,128,32);d.texture.needsUpdate=true;
    }
  };
  if(rig.wheel_display){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
    const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(.105,.028),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
    panel.position.copy(uePoint([-.15,0,3.5]));panel.rotation.x=31.5*rad;
    spin.add(panel);
    displays.push({r:{shows:'wheel'},ctx,texture,last:''});
  }
  car.sideMirrors=map=>{
    for(const {mesh,off,live} of mirrors){
      if(map&&live.map!==map){live.map=map;live.needsUpdate=true;}
      mesh.material=map?live:off;
    }
  };
  car.setBrakeLights=on=>{for(const {m,glow} of brakes)m.emissiveIntensity=on?Math.max(2,glow):glow*.2;};
  car.group.userData.vehicleArt=car.kind+'-review-v'+model.userData.artVersion;
  car.setBrakeLights(false);car.paintInstruments(0,0,1);
}
