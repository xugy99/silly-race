/** Renderer settings and their DOM controls share one adapter. */
export function createGraphicsController({view,G,AudioSys,music,cartoon,modern,arcade,soloCars,simcadePreferences,drivingModesAvailable,settings,launch,player,playerTelemetry,WIDTH,HEIGHT,setCamera,syncMusic,refreshSdkAssistControls,togglePause,restartRace,ui}){
  const uiById=id=>document.getElementById(id);
function syncGraphics(){
  const {renderer,selKind,courseKey,expose}=view();
  for(const id of ['nativeScale','pauseScale'])uiById(id).value=String(renderer.getPixelRatio());
  for(const id of ['nativeShadows','pauseShadows'])uiById(id).value=renderer.shadowMap.enabled?'on':'off';
  uiById('nativeMirrors').value=G.mirror?'on':'off';
  uiById('nativeSound').value=String(AudioSys.enabled?Math.round(AudioSys.volume*10):0);
  if(cartoon)for(const id of ['nativeMusic','pauseMusic'])uiById(id).value=String(Math.round(music.volume*10));
  uiById('nativeAssist').value=G.assist?'on':'off';
  uiById('nativeCam').value=G.camMode;
  uiById('nativeCam').options[2].disabled=!modern&&!soloCars.includes(selKind)&&selKind!=='polo2009';
  const cameraSettings=simcadePreferences.camera(selKind);
  for(const [id,name] of [['nativeSmoothing','smoothing'],['nativeShake','shake']]){
    const input=uiById(id);input.value=Math.round(cameraSettings[name]*100);input.nextElementSibling.value=input.value;input.disabled=!drivingModesAvailable();
  }
  uiById('nativeTelemetry').value=settings.telemetry;uiById('nativeTelemetry').disabled=!drivingModesAvailable();
  uiById('nativeUnits').value=G.speedUnit;
  uiById('nativeDemo').value=launch.demo?'on':'off';
  uiById('pauseMirror').querySelector('span').textContent=G.mirror?'On':'Off';
  uiById('pauseGraphics').querySelector('span').textContent=renderer.getPixelRatio()>=1.5?'High':'Balanced';
  if(arcade){
    for(const id of ['nativeBlur','pauseBlur']){const input=uiById(id);input.disabled=!renderer.capabilities.isWebGL2;input.value=!input.disabled&&launch.blur?'on':'off';}
  }else{
    for(const id of ['nativeBlur','pauseBlur']){const input=uiById(id);input.value=launch.blur?'on':'off';input.disabled=!['lake','alpine'].includes(courseKey)||(id==='pauseBlur'&&!expose);}
  }
}
function bindNativeGraphics(){
  const {renderer}=view();
  const pair=(ids,apply)=>ids.forEach(id=>uiById(id).onchange=()=>{apply(uiById(id).value);syncGraphics();});
  pair(['nativeScale','pauseScale'],v=>{settings.renderScale=Number(v);renderer.setPixelRatio(settings.renderScale);renderer.setSize(WIDTH,HEIGHT,false);});
  pair(['nativeShadows','pauseShadows'],v=>{renderer.shadowMap.enabled=v==='on';renderer.shadowMap.needsUpdate=true;});
  pair(['nativeMirrors'],v=>{G.mirror=v==='on';});
  pair(['nativeSound'],v=>{const n=Number(v);if(n>0)AudioSys.setVolume(n/10);if(AudioSys.enabled!==(n>0))AudioSys.toggle();syncMusic();});
  if(cartoon)pair(['nativeMusic','pauseMusic'],v=>music.setVolume(Number(v)/10));
  pair(['nativeAssist'],v=>{G.assist=v==='on';});
  pair(['nativeCam'],v=>{if(player.car)setCamera(v);});
  pair(['nativeTelemetry'],v=>{settings.telemetry=v;});
  pair(['nativeUnits'],v=>{G.speedUnit=v;playerTelemetry.setUnits(v);});
  if(arcade){
    pair(['nativeBlur','pauseBlur'],v=>{launch.blur=v==='on';});
  }else{
    pair(['nativeBlur','pauseBlur'],v=>{launch.blur=v==='on';view().expose?.setSharp?.(!launch.blur);});
  }
  pair(['nativeDemo'],v=>{launch.demo=v==='on';view().movie?.setAuto?.(launch.demo);try{localStorage.setItem('octane.openingFilm',v);}catch{}});
  for(const [id,name] of [['nativeSmoothing','smoothing'],['nativeShake','shake']]){
    uiById(id).oninput=()=>{const input=uiById(id),{selKind}=view();simcadePreferences.setCamera(selKind,{...simcadePreferences.camera(selKind),[name]:Number(input.value)/100});input.nextElementSibling.value=input.value;refreshSdkAssistControls();};
  }
  uiById('pauseResume').onclick=togglePause;
  uiById('pauseRestart').onclick=restartRace;
  uiById('pauseMirror').onclick=()=>{G.mirror=!G.mirror;if(!G.mirror)player.car.sideMirrors?.(null);syncGraphics();};
  uiById('pauseGraphics').onclick=()=>{syncGraphics();uiById('pauseGraphicsPanel').classList.remove('hidden');ui.paused.classList.add('graphics');};
  uiById('pauseGraphicsBack').onclick=()=>{uiById('pauseGraphicsPanel').classList.add('hidden');ui.paused.classList.remove('graphics');};
  syncGraphics();
}
  return {sync:syncGraphics,bind:bindNativeGraphics};
}
