import {releaseCar} from '../render/garage-assets.js';

/** Coordinates the selected preview. Models/cache and actual presentation
 * are injected so garage selection does not own race or renderer state. */
export function createGarageController({assets,vehicles,loaders,build,finish,anisotropy,player,loading,ui,view,nextPaint,render,onSelect}){
  const carStage=document.getElementById('carStage');
  let revision=0;
  async function loadRival(kind){
    const rival=build(kind,{});
    try{
      const fit=await loaders[kind]();
      await fit(rival,anisotropy(),undefined,true);
      finish?.(rival);
      return rival;
    }catch(error){releaseCar(rival);throw error;}
  }
  async function select(kind){
    const request=++revision,load=loaders[kind],opening=loading.active;
    const vehicle=vehicles[kind];onSelect(vehicle);
    document.getElementById('paintColor').disabled=!!load||!!vehicle.fixedPaint;
    const car=assets.acquire(kind,()=>{
      const created=build(kind,{preview:true});
      if(load){
        const progress=opening?event=>loading.model(event,created.v.label):undefined;
        created.ready=load().then(fit=>fit(created,anisotropy(),progress,true)).then(()=>finish?.(created));
      }
      return created;
    });
    player.car=car;
    if(car.ready){
      view().liveSetup?.loadingCar(true);
      ui.startbtn.disabled=true;
      carStage.setAttribute('aria-busy','true');
      try{if(!await assets.ready(kind,car))return;}
      catch(error){if(request===revision&&player.car===car&&(opening||!loading.active))throw error;return;}
      if(request!==revision||car!==player.car||!view().showroom||(!opening&&loading.active))return;
    }
    const {liveSetup,showroom}=view();
    liveSetup?.loadingCar(false);carStage.removeAttribute('aria-busy');
    ui.menu.dataset.vehicleArt=car.group.userData.vehicleArt||'procedural';
    const credit=document.getElementById('modelCredit');
    const author={puma:'kevin',polo:'NDesigns',skoda:'SenturyUK',mazda6:'Mona x Supercars'}[kind];
    credit.hidden=!author&&kind!=='polo2009';
    if(kind==='polo2009'){
      credit.href='./assets/vehicle-previews/polo2009-credit.txt';
      credit.textContent='Model by Merc_TV · CC BY 4.0 (source declaration)';
    }else if(author){
      credit.href='./assets/vehicle-previews/'+kind+'-credit.txt';
      credit.textContent='Model by '+author+' · CC BY 4.0';
    }
    showroom.show(car);liveSetup?.show(car);
    assets.trim(car,cached=>liveSetup?.owns(cached));
    if(opening){
      loading.report(92,'Drawing the garage');
      await nextPaint();render();await liveSetup?.ready();render();await loading.reveal();
    }
    if(request===revision)ui.startbtn.disabled=false;
  }
  function clear(){revision++;assets.clear();}
  return {select,loadRival,clear};
}
