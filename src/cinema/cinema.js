import * as T from 'three';
import {routes,tour} from './screenplay.mjs';

// Keep the garage untouched. Prepare one more world while the current
// chapter is playing, render it once, then hold it until the edit.
export function idleMovie(garage,instant,low){
  let current=null,next=null,idle=performance.now(),held=false,endAt=0,retired=null;
  let attempts=0;
  const cover=document.getElementById('curtain');
  const reset=()=>{idle=performance.now();};
  const rays=cover.querySelector('.rays');
  for(let i=0;i<104;i++){
    const ray=document.createElement('i');
    ray.style.cssText='--a:'+i*137.51+'deg;--len:'+(1+i%11*.52)+'vmin;--r:'+(22+i%19*2.2)+'vw;--life:'+(1.28+i%17*.106)+'s;--delay:'+(.53+i%9*.064)+'s';
    rays.appendChild(ray);
  }
  function load(index){
    const frame=document.createElement('iframe');
    const key=routes[index];
    frame.className='chapter';frame.title='Octane GP · '+key;frame.tabIndex=-1;
    frame.inert=true;
    frame.src='./index.html?reel=1&laps=10&items=on&car='+tour[key][0].car+'&track='+key+(low?'&lowfx=1':'');
    document.getElementById('screen').appendChild(frame);
    return {frame,index,started:performance.now(),get ready(){return frame.dataset.ready==='1';}};
  }
  function remove(slot){
    if(!slot)return;
    slot.frame.contentWindow?.__game?.releaseReel?.();
    slot.frame.remove();
  }
  function watch(){
    if(current||!garage())return;
    attempts=0;cover.hidden=false;cover.className='opening';
    document.getElementById('menu').inert=true;
    current=load(0);current.frame.id='movie';
  }
  function close(){
    remove(current);remove(next);remove(retired);
    current=next=retired=null;endAt=0;
    cover.hidden=true;cover.className='';reset();
    document.getElementById('menu').inert=false;
  }
  function wake(event){
    reset();
    if(!current)return;
    event.preventDefault();event.stopImmediatePropagation();
    close();
  }
  window.addEventListener('keydown',wake,true);
  window.addEventListener('pointerdown',e=>{held=true;wake(e);},true);
  for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{held=false;reset();});
  for(const name of ['pointermove','wheel','input','change','focus'])window.addEventListener(name,reset,true);
  document.addEventListener('visibilitychange',reset);
  document.getElementById('watchDemo').addEventListener('click',watch);
  if(instant)watch();
  return {
    get active(){return !!current;},
    update(now){
      if(!garage())return false;
      if(document.hidden)return true;
      if(!current&&!held&&now-idle>=20000)watch();
      if(!current)return false;
      if(endAt){
        if(now>=endAt)close();
        return false; // Draw the garage under the fading title.
      }
      if(retired&&now-retired.until>=0){remove(retired);retired=null;}
      if(!current.ready){
        if(now-current.started>25000)close();
        return true;
      }
      if(!current.frame.dataset.play){
        current.frame.dataset.play='1';current.frame.classList.add('playing');
        if(!retired)cover.className='lightsOut';
      }
      const info=current.frame.contentWindow.__game.cinema;
      if(info.elapsed>.48)cover.hidden=true;
      if(!next&&current.index<routes.length-1&&info.elapsed>1.2)next=load(current.index+1);
      if(!info.done)return true;
      if(next&&!next.ready){
        if(now-next.started>20000){
          remove(next);
          if(++attempts>1){close();return false;}
          next=load(current.index+1);
        }
        return true;
      }
      if(!next){
        endAt=now+4510;
        cover.hidden=false;cover.className='finale';
        current.frame.classList.remove('playing');
        return false;
      }
      retired=current;retired.frame.removeAttribute('id');retired.until=now+460;
      current=next;next=null;attempts=0;
      current.frame.id='movie';
      return true;
    }
  };
}

const lerp=T.MathUtils.lerp;
const ease=x=>x*x*(3-2*x);
export function makeReel(camera,track,field,place,items,key,course){
  const cast=Object.fromEntries(field.map(p=>[p.car.kind,p]));
  const sequence=tour[key],base=routes.indexOf(key)*3;
  const overlay=document.createElement('div');
  overlay.id='reel';
  overlay.innerHTML='<span></span><footer>PRESS ANY KEY TO SKIP</footer>';
  overlay.firstChild.textContent=course.name;
  document.getElementById('screen').appendChild(overlay);
  const forward=new T.Vector3(),right=new T.Vector3(),aim=new T.Vector3(),station=new T.Vector3();
  let local=-1,clock=0,elapsed=0,hero,rival,shot,fired,done=false;
  function cut(){
    shot=sequence[++local];clock=0;fired=false;
    hero=cast[shot.car];
    if(shot.start===null)return;
    const jumping=shot.rig==='jump';
    const s=shot.start*track.ds-(jumping?34:0);
    const pace=jumping?42:shot.car==='truck'?21:course.gravel?24:41;
    items.reset();
    function stage(p,offset,lane,extra=0){
      place(p,(s+offset+track.length)%track.length,lane);
      p.latBase=lane;p.passTarget=null;p.passSide=0;p.finished=false;
      p.speed=Math.min(p.car.v.top,pace+extra);p.special.wait=99;p.item.wait=99;
      p.phase=field.indexOf(p)*1.07;
    }
    field.forEach((p,i)=>stage(p,-260-i*13,i%2?-2:2));
    stage(hero,0,0);
    const attack=shot.action==='ice'||shot.action==='bolt';
    shot.cast.forEach((name,i)=>{
      const offset=attack?10+i*10:shot.action==='shield'?-17:shot.action==='egg'?-15:
        shot.rig==='launch'||shot.rig==='tail'||shot.rig==='orbit'||shot.rig==='sweep'?-31-i*9:
        shot.rig==='crane'||shot.rig==='bridge'?7-i*9:-8-i*9;
      stage(cast[name],offset,shot.action==='egg'?0:i%2?2.15:-2.25,shot.action==='egg'?3:0);
    });
    rival=cast[shot.cast[0]];
    if(shot.rig==='trackside'){
      const i=Math.round(shot.start+pace*shot.seconds*shot.rate*.49/track.ds);
      station.copy(track.pos[i]).addScaledVector(track.right[i],course.width-1.03);
      station.y+=.88;
    }
  }
  cut();
  return {
    get subject(){return hero;},
    get info(){return {index:base+local,track:key,car:hero.car.kind,clock,elapsed,action:shot.action,fired,done};},
    advance(dt){
      if(done)return 0;
      if(!elapsed&&dt>0)overlay.firstChild.style.animation='locationName 3s .12s both';
      elapsed+=dt;clock+=dt;
      if(clock>=shot.seconds){
        if(local===sequence.length-1){done=true;return 0;}
        cut();
      }
      if(shot.action&&!fired&&clock>1.04){
        fired=true;
        if(shot.action==='egg'){hero.item.wait=0;items.use(hero);}
        else{
          hero.special.wait=0;items.skills.use(hero);
          if(shot.action==='shield'){rival.special.wait=0;items.skills.use(rival);}
        }
      }
      // Only the jump and the finish ramp into slow motion.
      const t=clock/shot.seconds;
      if(shot.rig==='jump')return shot.rate*(1-.66*Math.exp(-((t-.53)**2)/.027));
      if(shot.rig==='finish')return shot.rate*(1-.68*ease(Math.max(0,(t-.55)/.45)));
      return shot.rate;
    },
    camera(){
      const t=Math.min(clock/shot.seconds,1),u=ease(t),rig=shot.rig;
      const truck=shot.car==='truck',bike=shot.car==='pelican',kart=shot.car==='duck';
      const tall=truck?1.54:bike?1.34:shot.car==='van'?1.04:kart?.87:shot.car==='f1'?.73:.86;
      forward.set(-Math.sin(hero.yaw),0,-Math.cos(hero.yaw));
      right.set(Math.cos(hero.yaw),0,-Math.sin(hero.yaw));
      // Camera paths in metres, anchored to the moving road. The trackside
      // pan alone stays planted while the pack passes the lens.
      let x=0,y=0,z=0,look=0,focus=tall,fov=44,bank=0;
      switch(rig){
        case 'crane':
          x=lerp(-14,-3,u);y=lerp(17,3.25,u);z=lerp(-34,-8,u);
          look=lerp(11,2,u);fov=lerp(48,43,u);bank=.058*(1-u);break;
        case 'axle':
          x=Math.min(5.29+.52*u,course.width-1.45-hero.lat);y=.36+.46*u;z=-2.65+5*t;look=.72-1.42*u;fov=48;focus=.67;break;
        case 'reverse':
          x=3.65-5.3*u;y=1.22-.66*u;z=9.6-2.8*u;look=-1.2;fov=36+5*t;break;
        case 'profile':
          x=bike?4.71:5.55;y=.92+.74*t;z=3.85-6.3*u;look=.48-.9*u;fov=bike?43:39;break;
        case 'bend':
          x=1.6-3.65*u;y=1.72+.52*t;z=-6.45;look=1.5;fov=48;bank=(hero.car.pose?.lean||0)*.18;break;
        case 'tail':
          x=-3.95+1.84*u;y=kart?3.15:1.05+.95*u;z=-7.25;look=kart?-1.45:1.5;fov=53;break;
        case 'low':
          x=4.15-.88*t;y=.61+1.7*u;z=13.1-3.65*u;focus=1.72;fov=42;break;
        case 'trackside':
          fov=36+24*Math.sin(Math.PI*t)**4;break;
        case 'viaduct':
          x=3.55-4.3*u;y=4.8+1.85*u;z=-9.6-2*t;look=3;fov=45;bank=-.035*u;break;
        case 'sweep':
          x=4.25-7.25*u;y=1.03+2.45*u;z=-7.9-1.65*t;look=1.75;fov=46;bank=-.048*Math.sin(Math.PI*t);break;
        case 'glide':
          x=3.8-3.6*t;y=9.9-7*u;z=-18+8*u;look=11-6*u;fov=48;break;
        case 'jump':
          x=-4.8;y=.69+.86*t;z=6.7-13.4*u;fov=50;bank=.044-.088*u;break;
        case 'pursuit':
          x=-2.65+4.2*u;y=2.3+2.25*u;z=-7.8;look=4;fov=51;break;
        case 'overhead':
          x=2.3+4*t;y=27-11*u;z=-2-9*u;look=4;fov=46;bank=.17*(1-t);break;
        case 'bridge':
          x=-3.85+3.4*u;y=7.5-5.95*u;z=-17+9*u;look=12-8*u;fov=52;break;
        case 'guard':
          x=4.6;y=3.5+2*t;z=-13.4+3.4*t;look=-1;fov=57;break;
        case 'orbit':
          x=5.35*Math.sin(Math.PI*t);z=7.7*Math.cos(Math.PI*t);y=.72+.85*u;fov=43;break;
        case 'launch':
          x=-3.3+5*u;y=.76+3.92*u;z=-8.65-3*t;look=6;focus=2.61-1.1*u;fov=53;break;
        case 'finish':
          x=1.95-2.6*u;y=1.42+11*u*u;z=7.95+17*u*u;look=-3-6*u;fov=37+15*u;break;
      }
      const zoom=Math.max(1,Math.min(2.35,1.54/camera.aspect));
      if(zoom>1)fov+=Math.min(29,(rig==='trackside'?23:15)*(zoom-1));
      if(rig==='trackside')camera.position.copy(station);
      else{
        // Keep a low camera on the road side of fences. Pull back along
        // the lane on narrow screens instead of passing through walls.
        const limit=course.width-.84;
        const across=y<4?T.MathUtils.clamp(x*zoom,-limit-hero.lat,limit-hero.lat):x*zoom;
        const along=zoom>1?z*zoom+Math.sign(z)*Math.max(0,Math.abs(x*zoom)-Math.abs(across))*.62:z;
        camera.position.copy(hero.pos).addScaledVector(right,across).addScaledVector(forward,along);
        camera.position.y+=y+hero.motion.pitch*z*.68;
      }
      aim.copy(hero.pos).addScaledVector(forward,look);
      aim.y+=focus;
      camera.lookAt(aim);camera.rotateZ(bank);
      camera.fov=fov;camera.updateProjectionMatrix();
    }
  };
}
