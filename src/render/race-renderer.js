export function createRaceRenderer({lowFX,makeMirror}){
  let mirror;
  return function drawRace(now,dt,{player,ais,renderer,scene,camera,G,cityRoad,expose,director,speedBlur,launch,onlineState,onlineRace,ui,track}){
  if(!lowFX)player.car.updateLocalPaintEnvironment?.(renderer,scene,G.camMode,now);
  if(cityRoad){
    cityRoad.reflect(renderer,camera,now,G.camMode==='cockpit'?player.car.group:null);
    cityRoad.mainView(true);
  }
  if(expose)expose(scene,camera,director?.subject||player,director?.info.index??G.camMode,dt);
  else if(speedBlur&&launch.blur&&G.mode==='racing'&&!onlineState.paused&&onlineRace?.role!=='spectator'&&player.speed>12)
    speedBlur(scene,camera,player,ais);
  else renderer.render(scene,camera);
  const showMirror=G.mirror && G.camMode==='cockpit' && G.mode==='racing' && ui.lights.classList.contains('hidden');
  ui.hud.classList.toggle('mirrored',showMirror&&player.car.kind!=='polo2009');
  if(showMirror){
    mirror ??= makeMirror(lowFX);
    cityRoad?.mainView(false);
    mirror(renderer,scene,player,ais,track.tan[player.idx].y,now,player.car.kind==='mazda6'?288:360,12);
  }
}

}
