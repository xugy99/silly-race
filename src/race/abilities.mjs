import {BALANCED_HITS} from './arcade-balance.mjs';
// Distances follow the road. Durations use the race clock, including slow motion.
export const SPECIALS={
  pelican: {type:'bolt',   name:'Storm wing',    range:64,count:2,reload:11,duration:1.2},
  comet:   {type:'missile',name:'Comet missile', range:105,count:1,reload:10,flight:.78},
  ferrari: {type:'missile',name:'Longshot',      range:150,count:1,reload:12,flight:.94},
  manta:   {type:'ice',    name:'Ice wave',      range:32,count:3,reload:14,duration:1.8},
  skoda:   {type:'ice',    name:'Deep freeze',   range:23,count:2,reload:12,duration:2.2},
  f1:      {type:'bolt',   name:'Arc flash',     range:75,count:2,reload:12,duration:1.15},
  golf:    {type:'bolt',   name:'Chain bolt',    range:46,count:3,reload:11,duration:1},
  mazda6:  {type:'bolt',   name:'Power cut',     range:58,count:2,reload:12,duration:1.5},
  duck:    {type:'shield', name:'Bubble shield', reload:10,duration:3},
  van:     {type:'shield', name:'Force field',   reload:12,duration:4},
  truck:   {type:'shield', name:'Fortress',      reload:14,duration:5}
};
SPECIALS.rose={type:'shield',name:'Petal bubble',reload:10,duration:3.3};
SPECIALS.ember={type:'missile',name:'Phoenix burst',range:100,count:1,reload:10,flight:.75};
SPECIALS.abyss={type:'ice',name:'Violet chill',range:31,count:3,reload:12,duration:1.55};
SPECIALS.star={type:'bolt',name:'Star spark',range:65,count:2,reload:10,duration:1.15};
SPECIALS.mclaren=SPECIALS.f1;
SPECIALS.polo2009=SPECIALS.mazda6;
SPECIALS.polo=SPECIALS.puma=SPECIALS.skoda;

export function power(p){
  const a=p.special;
  return p.car.v?.balance?(a.shock>0?.82:1-.20*Math.min(1,a.ice/.8)):(a.shock>0?0:1-.88*Math.min(1,a.ice/.8));
}
export function steeringGrip(p){
  return 1-(p.car.v?.balance?.14:.68)*Math.min(1,p.special.ice/.8);
}

export function abilities(field,length,effect=()=>{},allowed=true){
  const missiles=[];
  function reset(){
    missiles.length=0;
    field.forEach((p,i)=>{
      p.special={wait:i?5+i*.91:0,uses:0,hits:0,blocks:0,shield:0,pulse:0,
        incoming:0,shock:0,ice:0,immune:0,catchup:0};
    });
  }
  function block(p){
    if(!allowed||!p.special.shield)return false;
    p.special.pulse=.42;
    p.special.blocks++;
    if(p.car.v?.balance){p.special.shield=0;p.special.immune=Math.max(p.special.immune,.75);}
    effect('block',p);
    return true;
  }
  function targets(p){
    if(!allowed)return [];
    const spec=SPECIALS[p.car.kind];
    if(spec.type==='shield')return [];
    const list=[];
    for(const q of field){
      if(q===p||q.finished||q.motion.air||q.special.immune||q.item.stun)continue;
      const ahead=(q.s-p.s+length)%length;
      const arc=spec.type==='ice'?Math.min(ahead,length-ahead):ahead;
      if(spec.type!=='ice'&&arc<.1)continue;
      const distance=Math.hypot(arc,q.lat-p.lat);
      if(distance<=spec.range)list.push({q,distance});
    }
    return list.sort((a,b)=>a.distance-b.distance).slice(0,p.car.v?.balance?Math.min(2,spec.count):spec.count);
  }
  function hit(owner,q){
    const a=q.special,spec=SPECIALS[owner.car.kind];
    if(q.finished||q.motion.air||a.immune||q.item.stun)return 'miss';
    if(block(q))return 'block';
    owner.special.hits++;
    if(q.car.v?.balance){
      const h=BALANCED_HITS[spec.type];a.immune=h.duration+4;
      q.item.stun=h.duration;q.speed*=h.factor;
      if(spec.type==='ice')a.ice=h.duration;
      if(spec.type==='bolt')a.shock=h.duration;
      if(spec.type==='missile'){q.motion.rear=Math.max(.22,q.motion.rear);q.motion.spin=q.lat>=owner.lat?.18:-.18;q.motion.side=q.motion.spin*2;}
      effect('hit',q,owner);return 'hit';
    }
    a.immune=(spec.duration||1.1)+.65;
    q.item.stun=spec.duration||1.1;
    q.item.active=0;
    if(spec.type==='ice'){
      a.ice=spec.duration;q.speed*=.42;
    }else if(spec.type==='bolt'){
      a.shock=spec.duration;q.speed*=.76;
    }else{
      q.speed*=.54;
      q.motion.rear=Math.max(.65,q.motion.rear);
      q.motion.spin=q.lat>=owner.lat?.55:-.55;
      q.motion.side=q.motion.spin*4;
    }
    effect('hit',q,owner);
    return 'hit';
  }
  function use(p){
    if(!allowed)return 'ITEMS DISABLED';
    const a=p.special,spec=SPECIALS[p.car.kind];
    if(p.finished||p.speed<0)return 'DRIVE FORWARD';
    if(p.motion.air)return 'LAND FIRST';
    if(p.item.stun)return 'RECOVERING';
    if(a.wait)return 'RECHARGING';
    const list=targets(p);
    if(spec.type!=='shield'&&!list.length)return 'NO TARGET';
    a.wait=spec.reload/(1+(a.catchup||0));a.catchup=0;a.uses++;
    effect('cast',p,list.length);
    if(spec.type==='shield')a.shield=p.car.v?.balance?1.7:spec.duration;
    else if(spec.type==='missile'){
      const {q,distance}=list[0];
      missiles.push({owner:p,q,gap:(q.s-p.s+length)%length,lat:p.lat,age:0,duration:spec.flight+distance/160});
      q.special.incoming++;
      effect('warning',q);
    }else{
      let from=p;
      for(const {q} of list){
        if(spec.type==='bolt')effect('arc',from,q);
        const result=hit(p,q);
        if(result==='block'&&spec.type==='bolt')break;
        from=q;
      }
    }
    return '';
  }
  function update(dt,enabled,autoCast=true){
    enabled=enabled&&allowed;
    for(const p of field){
      const a=p.special;
      for(const k of ['shield','wait','pulse','ice','shock','immune'])a[k]=Math.max(0,a[k]-dt);
    }
    for(let i=missiles.length-1;i>=0;i--){
      const m=missiles[i];
      m.age+=dt;
      if(enabled&&m.age<m.duration)continue;
      missiles.splice(i,1);
      m.q.special.incoming--;
      if(enabled&&hit(m.owner,m.q)==='miss')effect('miss',m.owner);
    }
    if(!enabled||!autoCast)return;
    for(let i=1;i<field.length;i++){
      const p=field[i];
      if(p.special.wait||p.finished||p.motion.air||p.item.stun||p.speed<4)continue;
      if(SPECIALS[p.car.kind].type==='shield'&&!p.special.incoming){
        const threat=field.some(q=>q!==p&&!q.finished&&
          Math.min(Math.abs(q.s-p.s),length-Math.abs(q.s-p.s))<(q.item.active?15:8));
        if(!threat)continue;
      }
      use(p);
    }
  }
  return {reset,block,targets,use,update,missiles};
}
