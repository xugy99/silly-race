const TRAILER_URL='./assets/cinema/demo.mp4';
const IDLE_MS=20000;

export function videoMovie(garage,instant){
  let automatic=instant;
  const screen=document.getElementById('screen');
  const menu=document.getElementById('menu');
  const cover=document.getElementById('curtain');
  const label=cover.querySelector('.demo-loading');
  const watchButton=document.getElementById('watchDemo');
  let active=null,sourceBlob=null,idle=performance.now(),held=false;
  const reset=()=>{idle=performance.now();};
  function progress(value,loading){
    label.textContent=loading?value===null?'LOADING DEMO':`LOADING DEMO · ${value}%`:'READY';
    cover.style.setProperty('--demo-progress',value===null?'0%':value+'%');
    cover.classList.toggle('indeterminate',value===null);
  }
  function close(){
    const state=active;
    active=null;
    if(state){
      state.abort.abort();
      state.video?.pause();
      state.video?.remove();
      if(state.objectURL)URL.revokeObjectURL(state.objectURL);
    }
    cover.hidden=true;cover.className='';menu.inert=false;reset();
    if(label)label.textContent='LOADING THE TRAILER';
  }
  async function load(state){
    try{
      if(!sourceBlob){
        const response=await fetch(TRAILER_URL,{signal:state.abort.signal});
        if(!response.ok)throw new Error('Trailer download failed: '+response.status);
        const total=Number(response.headers.get('content-length'))||0;
        const reader=response.body?.getReader();
        if(reader){
          const chunks=[];let received=0;
          for(;;){
            const {value,done}=await reader.read();
            if(done)break;
            chunks.push(value);received+=value.byteLength;
            if(active!==state)return;
            progress(total?Math.min(99,Math.floor(received*100/total)):null,true);
          }
          sourceBlob=new Blob(chunks,{type:'video/mp4'});
        }else sourceBlob=await response.blob();
      }
      if(active!==state)return;
      progress(100,true);
      if(!sourceBlob.size)throw new Error('Empty trailer');
      const video=document.createElement('video');
      video.className='demo-video';video.muted=true;video.playsInline=true;
      video.preload='auto';video.tabIndex=-1;video.setAttribute('aria-label','Octane GP cinematic trailer');
      state.video=video;state.objectURL=URL.createObjectURL(sourceBlob);
      video.addEventListener('ended',()=>{if(active===state)close();},{once:true});
      video.addEventListener('error',()=>{if(active===state){sourceBlob=null;close();watchButton.title='Trailer unavailable — click Watch demo to retry';}},{once:true});
      screen.appendChild(video);
      await new Promise((resolve,reject)=>{
        const abort=()=>reject(new DOMException('Aborted','AbortError'));
        state.abort.signal.addEventListener('abort',abort,{once:true});
        video.addEventListener('loadeddata',resolve,{once:true});
        video.addEventListener('error',()=>reject(new Error('Trailer decode failed')),{once:true});
        video.src=state.objectURL;
        video.load();
      });
      if(active!==state)return;
      if(!document.hidden)await play(state);
      else state.ready=true;
    }catch(error){
      if(active!==state)return;
      close();watchButton.title='Trailer unavailable — click Watch demo to retry';
      console.warn('Demo:',error.message);
    }
  }
  async function play(state){
    if(active!==state||state.playing)return;
    state.playing=true;
    try {
      await state.video.play();
      if(active!==state)return;
      cover.hidden=true;cover.className='';state.video.classList.add('playing');
      watchButton.title='Watch the cinematic racing trailer';
    }catch(error){
      if(active===state){close();console.warn('Demo playback:',error.message);}
    }
  }
  function watch(){
    if(active||!garage())return;
    const state={abort:new AbortController(),video:null,objectURL:null,ready:false,playing:false};
    active=state;menu.inert=true;cover.hidden=false;cover.className='opening video-loading';progress(sourceBlob?100:0,true);
    void load(state);
  }
  function wake(event){
    reset();
    if(!active)return;
    event.preventDefault();event.stopImmediatePropagation();close();
  }
  window.addEventListener('keydown',wake,true);
  window.addEventListener('pointerdown',event=>{held=true;wake(event);},true);
  for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{held=false;reset();});
  for(const name of ['pointermove','wheel','input','change','focus'])window.addEventListener(name,reset,true);
  document.addEventListener('visibilitychange',()=>{
    reset();const state=active;
    if(!state?.video)return;
    if(document.hidden)state.video.pause();
    else if(state.ready){state.ready=false;void play(state);}
    else if(state.playing)state.video.play().catch(()=>{if(active===state)close();});
  });
  watchButton.addEventListener('click',watch);
  if(instant)watch();
  return {skip(){reset();if(active)close();},get active(){return !!active;},setAuto(value){automatic=!!value;},update(now){
    if(!garage())return false;
    if(!document.hidden&&automatic&&!active&&!held&&now-idle>=IDLE_MS)watch();
    return !!active;
  }};
}
