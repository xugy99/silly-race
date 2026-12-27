import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const base=process.env.OCTANE_URL||'http://127.0.0.1:8123/index.html';
const port=Number(process.env.OCTANE_DEBUG_PORT||19521);
const dir=process.env.OCTANE_SHOT_DIR||mkdtempSync(join(tmpdir(),'octane-rally-'));
const profile=mkdtempSync(join(tmpdir(),'octane-rally-chrome-'));
mkdirSync(dir,{recursive:true});
const unlocked=process.env.OCTANE_RALLY_UNLOCKED==='1';
const chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--mute-audio','--no-first-run','--no-default-browser-check','--no-proxy-server',
  '--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  ...(unlocked?['--disable-frame-rate-limit','--disable-gpu-vsync']:[]),
  '--window-size=1600,900','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const inputs=process.env.OCTANE_RALLY_INPUT==='1';
const quick=process.env.OCTANE_RALLY_QUICK==='1';
const api='http://127.0.0.1:'+port;
async function boot(){
  for(let i=0;i<80;i++){try{if((await fetch(api+'/json/version')).ok)return;}catch{}await sleep(250);}
  throw Error('Chrome devtools unavailable');
}
// Sample after real game frames. Measure the glove centre and surface
// relative to the moving handle, even while the other hand is steering.
function watchControls(){
  const group=__game.vehicleGroup,find=n=>group.getObjectByName(n);
  const hand=find('Right glove'),wheel=find('Rally steering wheel'),paddle=find('Up paddle');
  const brake=find('Rally handbrake'),stick=find('Rally sequential shifter');
  const point=wheel.position.clone(),rim=point.clone().set(157,0,0);
  const pads=['palm','finger 0','finger 1','finger 2','finger 3','thumb'].map(n=>findHand(n));
  function findHand(n){return hand.getObjectByName('Rally '+n);}
  const pivots=[];
  group.traverse(o=>{if(Number.isFinite(o.userData.radius))pivots.push(o.parent.position);});
  const initial=pivots.map(v=>v.clone());
  const trace=window.controlsTrace={wheels:pivots.length,maxWheelOffset:0,shift:0,brake:0,steer:0,peakOffset:0,shiftOffset:0,gaps:[],running:true};
  function gap(pivot){
    const grip=pivot.children[0];
    const inverse=grip.matrixWorld.clone().invert(),matrix=inverse.clone();
    const key=pivot===brake?'gaps':'stickGaps';
    if(!trace[key]?.length){
      trace[key]=pads.map(mesh=>{
        matrix.multiplyMatrices(inverse,mesh.matrixWorld);
        let gap=Infinity;
        for(let i=0;i<mesh.geometry.attributes.position.count;i++){
          mesh.getVertexPosition(i,point).applyMatrix4(matrix);
          if(Math.abs(point.y)<62)gap=Math.min(gap,Math.hypot(point.x,point.z)-12);
        }
        return gap;
      });
    }
    return hand.getWorldPosition(point).applyMatrix4(inverse).length();
  }
  // A hand on the rim alone does not prove the fingers reach the blade.
  function paddleGap(){
    const blade=paddle.children[0],g=blade.geometry;
    g.computeBoundingBox();
    const finger=pads[1],matrix=blade.matrixWorld.clone().invert().multiply(finger.matrixWorld);
    let gap=Infinity;
    for(let i=0;i<finger.geometry.attributes.position.count;i++){
      finger.getVertexPosition(i,point).applyMatrix4(matrix);
      // Stay on the flat back of the paddle, clear of the bevel.
      if(Math.abs(point.y)<55&&Math.abs(point.x)<30)
        gap=Math.min(gap,g.boundingBox.min.z-point.z);
    }
    return gap;
  }
  requestAnimationFrame(function record(){
    if(!trace.running)return;
    for(const [i,v] of pivots.entries()){
      trace.maxWheelOffset=Math.max(trace.maxWheelOffset,Math.hypot(v.x-initial[i].x,v.z-initial[i].z));
    }
    const shift=Math.abs(stick?stick.rotation.x:paddle.rotation.y);
    if(shift>0&&brake.rotation.x===0){
      if(paddle&&shift>trace.shift)trace.paddleGap=paddleGap();
      trace.shift=Math.max(trace.shift,shift);
      const d=stick?gap(stick):wheel.worldToLocal(hand.getWorldPosition(point)).distanceTo(rim);
      trace.shiftOffset=Math.max(trace.shiftOffset,d);
    }
    if(brake.rotation.x>0){
      if(!trace.pull||brake.rotation.x>trace.brake){
        const {gear,rpm}=__game.driverTelemetry.drivetrain;
        trace.pull={gear,rpm,kmh:__game.driverTelemetry.chassis.speedMps*3.6};
      }
      trace.brake=Math.max(trace.brake,brake.rotation.x);
      trace.steer=Math.max(trace.steer,Math.abs(wheel.rotation.z));
      trace.peakOffset=Math.max(trace.peakOffset,gap(brake));
    }
    requestAnimationFrame(record);
  });
}

async function run(car,track,mode,full=false){
  const url=new URL(base);url.search=new URLSearchParams({car,track,full:full?'1':'0',engine:'simcade',mode,weather:'clear',time:'day',mute:'1',demo:'0',blur:'1',items:'0'});
  if(inputs&&car==='skoda')url.searchParams.set('car','rally');
  const tab=await(await fetch(api+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let seq=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!m.params.entry.url?.endsWith('favicon.ico'))errors.push(m.params.entry.text);
  };
  function send(method,params={}){return new Promise((r,j)=>{const id=++seq;pending.set(id,m=>m.error?j(Error(m.error.message)):r(m.result));ws.send(JSON.stringify({id,method,params}));});}
  async function ev(expression,awaitPromise=false){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
  async function wait(expr,ms=90000){const end=Date.now()+ms;while(Date.now()<end){if(await ev(expr))return;if(await ev('Boolean(window.__errors?.length)'))throw Error(JSON.stringify(await ev('window.__errors')));await sleep(300);}throw Error('Timeout '+expr+' '+JSON.stringify(errors));}
  async function shot(name){const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(join(dir,car+'-'+track+'-'+mode+'-'+name+'.png'),Buffer.from(r.data,'base64'));}
  async function checkWheels(visible){
    const meshes=await ev(`(()=>{
      const parts=[];
      __game.vehicleGroup.traverse(o=>{if(o.isMesh&&o.name.startsWith('wheel_'))parts.push(o.visible);});
      return parts;
    })()`);
    assert.ok(meshes.length>=4&&meshes.every(v=>v===visible),'wheel visibility in camera');
  }
  try{
    await send('Log.enable');await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,mobile:false,deviceScaleFactor:1});
    await wait("window.__game?.mode==='menu' && !document.querySelector('#startbtn').disabled");
    assert.equal(await ev('__game.vehicle.kind'),car);
    assert.equal(await ev('__game.vehicleArt'),car);
    const lineup=await ev('__game.vehicleOptions');
    assert.ok(lineup.includes(car)&&!lineup.includes('rally')&&lineup.includes('puma'));
    async function paintSize(){
      return ev(`(()=>{
        const sizes=[];
        __game.vehicleGroup.traverse(o=>{
          if(o.material?.name===__game.vehicle.kind+' livery'){
            const img=o.material.map.image;
            sizes.push([img.width,img.height]);
          }
        });
        return sizes;
      })()`);
    }
    assert.deepEqual(await paintSize(),[[2048,768]]);
    await shot('garage');
    if(inputs){
      // Rotate through 180 degrees using the same drag events as a player.
      const {x,y}=await ev(`(()=>{
        const r=document.getElementById('carStage').getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2};
      })()`);
      await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:x-349,y,button:'left',buttons:1});
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x-349,y,button:'left',clickCount:1});
      await sleep(350);await shot('opposite');
    }
    if(process.env.OCTANE_RALLY_GARAGE_ONLY)return {track,mode,lineup};
    if(quick)await ev('__game.setTimeScale(2)');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await new Promise(r=>setTimeout(r,100));
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await wait("__game.mode==='racing'");
    assert.equal(await ev('__game.engine'),mode==='fun'||!['lake','alpine'].includes(track)?'arcade':'simcade');
    const mounted=await ev(`[...__game.frontWheels].every(w=>w.children.some(c=>c.name.startsWith('wheel_'))) && !!__game.vehicleGroup.getObjectByName('Rally steering wheel')`);
    assert.ok(mounted);
    assert.deepEqual(await paintSize(),[[4096,1536]]);
    if(full){
      const grid=await ev('__game.ai');
      assert.equal(grid.length,7);
      for(const rival of grid){
        if(['skoda','polo'].includes(rival.kind))assert.equal(rival.art,rival.kind);
      }
    }
    await ev(`window.roadTrace={maxSlip:0,rescues:0};
      requestAnimationFrame(function record(){
        roadTrace.maxSlip=Math.max(roadTrace.maxSlip,Math.abs(__game.driverTelemetry?.chassis?.sideslipAngleDeg||0));
        roadTrace.rescues=__game.rescue?.count||0;
        requestAnimationFrame(record);
      })`);
    await ev("__game.setCamera('cockpit');__game.autopilot(true)");
    assert.equal(await ev('__game.course'),track);
    if(await ev("__game.engine==='simcade'")){
      assert.equal(await ev('__game.driverTelemetry.vehicleId'),car==='polo'?'vw_polo_r_wrc':'skoda_fabia_r5');
      assert.equal(await ev('__game.driverTelemetry.assistSettings.mode'),mode);
    }
    if(process.env.OCTANE_RALLY_DETAIL==='1'){
      await ev('('+watchControls.toString()+')()');
      await ev(`new Promise(resolve=>{
        const part=__game.vehicleGroup.getObjectByName('Rally sequential shifter')||__game.vehicleGroup.getObjectByName('Up paddle');
        const start=performance.now();
        requestAnimationFrame(function sample(){
          if(Math.abs(part.rotation.x||part.rotation.y)>.07||performance.now()-start>7500)resolve(true);
          else requestAnimationFrame(sample);
        });
      })`,true);
      await shot('shift');
    }else await sleep(quick?1000:1700);
    const performance=quick?null:await ev(`new Promise(resolve=>{
      const start=performance.now(),t=[];
      let last=start;
      requestAnimationFrame(function frame(now){
        t.push(now-last);
        last=now;
        if(now-start<${unlocked?5000:2000})return requestAnimationFrame(frame);
        const times=t.slice(2).sort((a,b)=>a-b);
        resolve({fps:times.length*1000/times.reduce((a,b)=>a+b,0),
          p95:times[Math.floor(times.length*.95)],unlocked:${unlocked}});
      });
    })`,true);
    await sleep(300);await shot('cockpit');
    await checkWheels(false);
    const before=await ev('__game.speed');assert.ok(before>3,'autopilot accelerated');
    const details=await ev(`(()=>{const group=__game.vehicleGroup;
      let liveMirrors=0;group.traverse(o=>{if(o.name==='Rally side mirror glass'&&o.material.map?.isRenderTargetTexture)liveMirrors++;});
      const display=group.getObjectByName('Rally instruments');
      return {liveMirrors,display:[display?.material.map.image.width,display?.material.map.image.height],
        brake:!!group.getObjectByName('Rally handbrake'),shifter:!!group.getObjectByName('Rally sequential shifter')};
    })()`);
    assert.deepEqual(details,{liveMirrors:2,display:[720,306],brake:true,shifter:car==='skoda'});
    if(process.env.OCTANE_RALLY_DETAIL==='1'){
      await ev('__game.autopilot(false)');

      await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
      await wait("__game.vehicleGroup.getObjectByName('Rally handbrake').rotation.x>=.184",3000);
      await shot('handbrake');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37});
      // Release steering independently of screenshot encoding time.
      await sleep(70);
      const steeringShot=shot('steer');
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});

      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37});
      await steeringShot;
      // A downshift can follow the pull immediately. Wait until both
      // levers have returned and the glove reaches the moving rim.
      await wait(`(()=>{
        const group=__game.vehicleGroup,wheel=group.getObjectByName('Rally steering wheel');
        const hand=group.getObjectByName('Right glove'),v=wheel.position.clone();
        return group.getObjectByName('Rally handbrake').rotation.x===0&&
          wheel.worldToLocal(hand.getWorldPosition(v)).distanceTo(v.clone().set(157,0,0))<.001;
      })()`,2500);
      await shot('release');
      const trace=details.controls=await ev('controlsTrace.running=false,controlsTrace');
      console.log('Controls',car,track,mode,JSON.stringify(trace));
      assert.ok(trace.wheels===4&&trace.maxWheelOffset<.006);
      assert.ok(trace.brake>.18&&trace.steer>.05&&trace.peakOffset<.1);
      assert.ok(trace.gaps.length===6&&trace.gaps.every(v=>Math.abs(v)<1));
      assert.ok(trace.shift>.07&&trace.shiftOffset<.1);
      if(car==='polo')assert.ok(Number.isFinite(trace.paddleGap)&&Math.abs(trace.paddleGap)<1);
      else assert.ok(trace.stickGaps.length===6&&trace.stickGaps.every(v=>Math.abs(v)<1));

      await ev('__game.autopilot(true)');
      await wait('__game.speed>6&&!__game.rescue?.waiting',15000);
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'t',code:'KeyT',windowsVirtualKeyCode:84});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'t',code:'KeyT',windowsVirtualKeyCode:84});
      await sleep(300);await shot('telemetry');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'t',code:'KeyT',windowsVirtualKeyCode:84});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'t',code:'KeyT',windowsVirtualKeyCode:84});
    }
    await ev("__game.setCamera('chase')");await sleep(quick?570:1500);await shot('chase');
    await checkWheels(true);
    await ev("__game.setCamera('close')");await sleep(quick?570:1300);await shot('close');
    await checkWheels(true);

    if(inputs){
      await ev(`__game.autopilot(false);
        window.pads=[{connected:true,mapping:'standard',axes:[.25],
          buttons:Array.from({length:8},(_,i)=>({value:i===7?.6:i===0?1:0}))}];
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.pads});
        true`);
      // Release on the first matching frame. A screenshot can take much
      // longer than a normal button tap on a busy machine.
      details.pad=await ev(`new Promise(resolve=>{
        const start=performance.now();
        requestAnimationFrame(function sample(){
          const {steering,throttle,handbrake}=__game.driverTelemetry.input;
          if(steering===.25&&throttle===.6&&handbrake===1||performance.now()-start>2500){
            window.pads=[];
            resolve({steering,throttle,handbrake});
          }else requestAnimationFrame(sample);
        });
      })`,true);
      assert.deepEqual(details.pad,{steering:.25,throttle:.6,handbrake:1});
      await wait(`['throttle','steering','handbrake'].every(k=>__game.driverTelemetry.input[k]===0)`,2500);
      await ev('delete navigator.getGamepads;delete window.pads;__game.autopilot(true)');
      // OfflineAudioContext has no connection to a speaker.
      details.voice=await ev(`(async()=>{
        const ctx=new OfflineAudioContext(1,24000,48000);
        await ctx.audioWorklet.addModule('./src/render/audio/engine-processor.mjs');
        const voice=new AudioWorkletNode(ctx,'octane-engine',{
          numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1],
          processorOptions:{kind:__game.vehicle.kind},parameterData:{rpm:5000,load:.8,speed:25,active:1}
        });
        voice.parameters.get('active').setValueAtTime(0,.25);
        voice.connect(ctx.destination);
        const out=(await ctx.startRendering()).getChannelData(0);
        const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
        return {on:rms(out.slice(2000,11500)),off:rms(out.slice(-3000)),peak:Math.max(...out.map(Math.abs))};
      })()`,true);
      assert.ok(details.voice.on>.008&&details.voice.off<.0001&&details.voice.peak<1);
      await wait('__game.speed>3',12000);
    }
    // A grid collision can stop a car during screenshot encoding. Require
    // it to pull away under its own power before accepting the run.
    if(full)await wait('__game.speed>3',10000);
    const report=await ev(`({roadTrace,mode:__game.mode,speed:__game.speed,vehicle:__game.vehicle,art:__game.vehicleArt,engine:__game.engine,telemetry:__game.driverTelemetry?.drivetrain,dimensions:__game.driverTelemetry?.rigidBody?.dimensions,errors:__game.errors})`);
    assert.ok(report.speed>1&&report.errors.length===0&&errors.length===0,JSON.stringify(report));
    if(inputs){
      const firstModel=await ev("__game.autopilot(false);__game.setCamera('cockpit');__game.vehicleGroup.uuid");
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'r',code:'KeyR',windowsVirtualKeyCode:82});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'r',code:'KeyR',windowsVirtualKeyCode:82});
      await wait("__game.mode==='countdown'",3000);
      await wait("__game.mode==='racing'",15000);
      details.restart=await ev(`__game.vehicleGroup.uuid===${JSON.stringify(firstModel)}&&
        __game.vehicleGroup.getObjectByName('Rally handbrake').rotation.x===0&&
        __game.driverTelemetry.assistSettings.mode==='${mode}'&&__game.vehicleArt==='${car}'`);
      assert.ok(details.restart);
      assert.deepEqual(await ev('__game.errors'),[]);
      assert.deepEqual(errors,[]);
      await shot('restart');
    }
    return {track,requestedMode:mode,...report,details,performance};
  }finally{ws.close();await fetch(api+'/json/close/'+tab.id).catch(()=>{});}
}
try{
  await boot();const cases=(process.env.OCTANE_RALLY_CASES||'polo:lake:sport,skoda:lake:sport').split(',');
  const result=[];for(const item of cases){const [car,track,mode]=item.split(':');const r=await run(car,track,mode,!['lake','alpine'].includes(track));result.push(r);writeFileSync(join(dir,car+'-'+track+'-'+mode+'.json'),JSON.stringify(r,null,2));console.log(JSON.stringify(r));}
  writeFileSync(join(dir,'report.json'),JSON.stringify(result,null,2));console.log('Rally browser checks:',dir);
}finally{chrome.kill();await sleep(1200);rmSync(profile,{recursive:true,force:true});}
