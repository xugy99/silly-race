// One instrumental loop per game scene. Only the selected loop is decoded.
export const MUSIC_TRACKS=Object.freeze({
  menu:{title:'Slipstream Social',file:'menu.mp3',bpm:126},
  lake:{title:'Sunburst Sprint',file:'lake.mp3',bpm:156},
  cape:{title:'Saltwind Avenue',file:'cape.mp3',bpm:148},
  blossom:{title:'Petal Drift',file:'blossom.mp3',bpm:162},
  forest:{title:'Timberline Pursuit',file:'forest.mp3',bpm:154},
  mesa:{title:'Copper Horizon',file:'mesa.mp3',bpm:146},
  alpine:{title:'Silver Crest',file:'alpine.mp3',bpm:152},
  city:{title:'Afterglow Express',file:'city.mp3',bpm:142},
  neon:{title:'Prism Transmission',file:'neon.mp3',bpm:170},
  orbit:{title:'Escape Velocity',file:'orbit.mp3',bpm:138},
});
export const MUSIC_VOLUME_KEY='octane.musicVolume';
export const DEFAULT_MUSIC_VOLUME=.5;
const validVolume=value=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):DEFAULT_MUSIC_VOLUME;
export function readMusicVolume(storage){
  try{const raw=storage?.getItem(MUSIC_VOLUME_KEY);return raw===null||raw===undefined?DEFAULT_MUSIC_VOLUME:validVolume(Number(raw));}
  catch{return DEFAULT_MUSIC_VOLUME;}
}
export function musicScene(mode,course,{loading=false,filming=false,cinema=false,onlinePaused=false}={}){
  if(filming||cinema||mode==='boot'||mode==='finished')return {key:null,audible:false};
  if(mode==='menu')return {key:'menu',audible:!loading};
  if(['countdown','racing','paused','online-wait'].includes(mode)&&Object.hasOwn(MUSIC_TRACKS,course)&&course!=='menu')
    return {key:course,audible:!loading&&!onlinePaused&&(mode==='racing'||mode==='countdown')};
  return {key:null,audible:false};
}

export function createMusic({getContext,fetcher=(...args)=>fetch(...args),storage}){
  const root=new URL('../../../assets/audio/music/',import.meta.url);
  let volume=readMusicVolume(storage),key=null,allowed=false,unlocked=false,ctx=null,request=null,
    buffer=null,source=null,offset=0,failed=false,error=null,hidden=false,enabled=true;
  const level=()=>.32*volume; // separate from effects volume; leave engine/item headroom.
  const wantsMusic=()=>Boolean(unlocked&&key&&allowed&&enabled&&!hidden&&volume>0);
  const playing=()=>source!==null;
  function stop(){
    if(!source||!ctx)return;
    const old=source;source=null;
    const at=ctx.currentTime;
    offset=(offset+Math.max(0,at-old.startedAt))%old.buffer.duration;
    old.gain.gain.cancelScheduledValues(at);
    old.gain.gain.setTargetAtTime(0,at,.025);
    old.node.stop(at+.13);
  }
  function start(){
    if(!buffer||source||!wantsMusic()||ctx?.state!=='running')return;
    const node=ctx.createBufferSource(),gain=ctx.createGain(),at=ctx.currentTime;
    node.buffer=buffer;node.loop=true;node.connect(gain);gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0,at);
    gain.gain.setTargetAtTime(level(),at,.045);
    node.onended=()=>{node.disconnect();gain.disconnect();};
    source={node,gain,buffer,startedAt:at};node.start(at,offset%buffer.duration);
  }
  function discard(){
    if(request){request.abort.abort();request=null;}
    buffer=null;failed=false;error=null;offset=0;
  }
  async function load(){
    if(request||buffer||failed||!ctx||ctx.state!=='running'||!wantsMusic())return;
    const ticket={key,abort:new AbortController()};request=ticket;
    try{
      const response=await fetcher(new URL(MUSIC_TRACKS[ticket.key].file,root),{signal:ticket.abort.signal});
      if(!response.ok)throw new Error('HTTP '+response.status);
      const bytes=await response.arrayBuffer();
      if(request!==ticket)return;
      const decoded=await ctx.decodeAudioData(bytes);
      if(request!==ticket)return;
      if(decoded.duration<=0)throw new Error('Empty music');
      buffer=decoded;request=null;start();
    }catch(err){
      if(request!==ticket)return;
      request=null;failed=true;error=String(err?.message??err);
    }
  }
  function reconcile(){
    if(!wantsMusic()){stop();return;}
    if(!ctx||ctx.state!=='running')return;
    if(buffer)start();else void load();
  }
  function resume(){
    if(!unlocked||!enabled||hidden||!volume)return;
    ctx=getContext();
    if(!ctx)return;
    if(ctx.state==='running'){reconcile();return;}
    // Resume is invoked from a trusted input event or a visibility return, never
    // from animation frames. Browsers may deny it until a real user gesture.
    Promise.resolve(ctx.resume()).then(reconcile).catch(()=>{});
  }
  return {
    get volume(){return volume;},
    activate(){unlocked=true;if(failed){failed=false;error=null;}resume();},
    update(scene,nextEnabled,nextHidden){
      const nextKey=scene.key&&Object.hasOwn(MUSIC_TRACKS,scene.key)?scene.key:null;
      const changed=key!==nextKey;
      const becameEnabled=!enabled&&nextEnabled,shown=hidden&&!nextHidden;
      if(changed){stop();discard();key=nextKey;}
      const stateChanged=changed||allowed!==Boolean(scene.audible)||enabled!==Boolean(nextEnabled)||hidden!==Boolean(nextHidden);
      allowed=Boolean(scene.audible);enabled=Boolean(nextEnabled);hidden=Boolean(nextHidden);
      if(becameEnabled||shown)resume();
      if(stateChanged)reconcile();
    },
    setVolume(value){
      volume=validVolume(value);
      try{storage?.setItem(MUSIC_VOLUME_KEY,String(volume));}catch{}
      if(source&&volume>0)source.gain.gain.setTargetAtTime(level(),ctx.currentTime,.035);
      if(!volume){stop();if(request){request.abort.abort();request=null;}}
      else resume();
      reconcile();
    },
    status(){return {key,title:key?MUSIC_TRACKS[key].title:null,playing:playing(),loading:!!request,unlocked,volume,
      offset:source?(offset+ctx.currentTime-source.startedAt)%source.buffer.duration:offset,duration:buffer?.duration??0,error};},
  };
}
