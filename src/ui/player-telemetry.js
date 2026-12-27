const percent = value => Math.round(value * 100) + '%';
const surfaceNames = {
  asphalt_dry:'Dry', asphalt_wet:'Wet', curb_rumble:'Curb', grass:'Grass',
  gravel_loose:'Gravel', dirt_mud:'Mud', snow_packed:'Snow', snow_loose:'Loose snow',
  snow_ice:'Snow / ice', ice:'Ice'
};

const wheelStatusLabels = {
  grip:'Grip', slide:'Slide', heavy:'High slip', air:'Airborne', unloaded:'Unloaded'
};

// These bands are display-only. Skid intensity already represents the
// excess slip measured against each tire's physical grip limit by the SDK.
export function wheelContactStatus(wheel) {
  if (!wheel.isGrounded) return 'air';
  if (wheel.normalLoadN <= 0) return 'unloaded';
  if (wheel.skidIntensity >= .6) return 'heavy';
  if (wheel.skidIntensity >= .15) return 'slide';
  return 'grip';
}

function drawChart(canvas, history, series) {
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle='#ffffff24';ctx.lineWidth=1;
  for(const fraction of [.25,.5,.75]){
    ctx.beginPath();ctx.moveTo(0,h*fraction);ctx.lineTo(w,h*fraction);ctx.stroke();
  }
  const latest=history.status.last?.time;
  if(latest===undefined)return;
  for(const {color,value} of series){
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=2;
    history.forEach((sample,index)=>{
      const x=w*(1-(latest-sample.time)/30);
      const y=h-3-Math.max(0,Math.min(1,value(sample.telemetry)))*(h-6);
      if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    });
    ctx.stroke();
  }
}

export function createPlayerTelemetry(history) {
  const panel = document.getElementById('playerTelemetry');
  const fields = new Map([...panel.querySelectorAll('[data-value]')].map(node => [node.dataset.value,node]));
  const wheels = new Map([...panel.querySelectorAll('[data-wheel]')].map(row => [row.dataset.wheel,row]));
  const wheelIndicators = new Map([...panel.querySelectorAll('[data-wheel-indicator]')]
    .map(indicator => [indicator.dataset.wheelIndicator,indicator]));
  const detailWheels = new Map([...panel.querySelectorAll('[data-detail-wheel]')].map(row => [row.dataset.detailWheel,row]));
  const powerChart=document.getElementById('telemetryPowerChart'),inputChart=document.getElementById('telemetryInputChart');
  const gChart=document.getElementById('telemetryGChart');
  const bars = [...panel.querySelectorAll('[data-input]')];
  const rpmLights=Array.from({length:12},()=>panel.querySelector('#telemetryRpmLights').appendChild(document.createElement('i')));
  const dot = panel.querySelector('.gDot');
  let speedUnits="km/h";
  let visible = false, detailed=false, lastUpdate = -Infinity, lastGraph=-Infinity, updates = 0, graphUpdates=0, sample = null;

  function set(name, value) { fields.get(name).textContent = value; }

  function update(t, view, now) {
    if (!visible || !t) return;
    panel.dataset.view = view;
    if(detailed&&now-lastGraph>=1000/30){
      const speedScale=t.vehicleId==='f1_2026'?360:240;
      const ctx=gChart.getContext('2d'),w=gChart.width,h=gChart.height;
      ctx.clearRect(0,0,w,h);ctx.fillStyle='#ffad6570';
      history.forEach(({telemetry})=>{
        const x=Math.max(-1,Math.min(1,telemetry.chassis.gForceLateral/4));
        const y=Math.max(-1,Math.min(1,telemetry.chassis.gForceLongitudinal/4));
        ctx.fillRect(w*(.5+x*.46),h*(.5-y*.46),2,2);
      });
      drawChart(powerChart,history,[
        {color:'#58d7ac',value:s=>s.chassis.speedKmh/speedScale},
        {color:'#ffb45e',value:s=>s.drivetrain.normalizedRpm}
      ]);
      drawChart(inputChart,history,[
        {color:'#58d7ac',value:s=>s.input.throttle},
        {color:'#ff705b',value:s=>s.input.brake},
        {color:'#70b6ff',value:s=>(s.input.steering+1)/2}
      ]);
      lastGraph=now;graphUpdates++;
    }
    if (now-lastUpdate < 100) return;
    lastUpdate = now;
    updates++;
    const { chassis, drivetrain, input, assists, assistSettings, aerodynamics } = t;
    set('speed',Math.round(chassis.speedKmh*(speedUnits==='mph'?.621371:1)));
    set('rpm',Math.round(drivetrain.rpm));
    set('gear',drivetrain.gearLabel);
    set('mode',assistSettings.mode);
    const lit=Math.round(Math.max(0,Math.min(1,drivetrain.normalizedRpm))*rpmLights.length);
    rpmLights.forEach((light,index)=>light.classList.toggle('lit',index<lit));
    for(const bar of bars){
      const value=input[bar.dataset.input];
      if(bar.dataset.input==='steering')bar.style.setProperty('--steer',percent(.5+.5*Math.max(-1,Math.min(1,value))));
      else bar.querySelector('i').style.width=percent(Math.max(0,Math.min(1,value)));
      bar.querySelector('output').value=percent(value);
    }
    const lateral=chassis.gForceLateral, longitudinal=chassis.gForceLongitudinal;
    set('g',lateral.toFixed(2)+' g\n'+longitudinal.toFixed(2)+' g');
    dot.style.left=50+Math.max(-1,Math.min(1,lateral/4))*46+'%';
    dot.style.top=50-Math.max(-1,Math.min(1,longitudinal/4))*46+'%';
    for(const [name,value,active] of [
      ['tc',percent(assists.tcIntervention),assists.tcIntervention>.005],
      ['abs',percent(assists.absIntervention),assists.absIntervention>.005],
      ['stability',Math.round(assists.yawAssistTorqueNm)+' Nm',Math.abs(assists.yawAssistTorqueNm)>.5],
      ['countersteer',assists.counterSteerContributionDeg.toFixed(1)+'°',Math.abs(assists.counterSteerContributionDeg)>.05]
    ]){
      set(name,value);
      fields.get(name).closest('.telemetryLine').dataset.active=String(active);
    }
    let frontLoad=0, rearLoad=0;
    for(const wheel of t.wheels){
      const row=wheels.get(wheel.id);
      const indicator=wheelIndicators.get(wheel.id);
      const status=wheelContactStatus(wheel);
      row.dataset.state=indicator.dataset.state=status;
      row.querySelector('[data-wheel-status]').textContent=wheelStatusLabels[status];
      row.querySelector('[data-surface]').textContent=wheel.isGrounded?(surfaceNames[wheel.surfaceId]??wheel.surfaceId):'Air';
      row.querySelector('[data-load]').textContent=Math.round(wheel.normalLoadN);
      const slip=percent(wheel.slipRatio)+' / '+wheel.slipAngleDeg.toFixed(0)+'°';
      row.querySelector('[data-slip]').textContent=status==='air'||status==='unloaded'?'—':slip;
      row.querySelector('[data-travel-mm]').textContent=Math.round(wheel.compressionM*1000);
      row.querySelector('[data-travel]').textContent=percent(wheel.compressionRatio);
      row.querySelector('[data-travel-bar]').style.width=percent(Math.max(0,Math.min(1,wheel.compressionRatio)));
      if(wheel.axle==='front'){
        frontLoad+=wheel.normalLoadN;
        const pivot=wheel.id==='FL'?34:136;
        indicator.querySelector('[data-wheel-tire]').setAttribute('transform',`rotate(${wheel.steerAngleRad*180/Math.PI} ${pivot} 88)`);
      }else rearLoad+=wheel.normalLoadN;
    }
    set('frontLoad',(frontLoad/1000).toFixed(2)+' kN');
    set('rearLoad',(rearLoad/1000).toFixed(2)+' kN');
    const f1=t.vehicleId==='f1_2026';
    panel.dataset.vehicleId=t.vehicleId;
    // All AWD cars use the same hatchback silhouette.
    panel.dataset.car=f1?'f1':'puma';
    if(f1){
      set('aero',aerodynamics.activeMode==='X_MODE'?'X':'Z');
      set('downforce',Math.round(aerodynamics.totalDownforceN)+' N');
    }else{
      set('layout',t.drivetrainLayout);
      set('drift',chassis.sideslipAngleDeg.toFixed(1)+'°');
      set('handbrake',percent(input.handbrake));
      set('air',chassis.airborneTimeSec.toFixed(2)+' s');
    }
    if(detailed){
      set('speedScale',speedUnits+' 0–'+Math.round((f1?360:240)*(speedUnits==='mph'?.621371:1)));
      set('rpmScale','RPM 0–'+drivetrain.maxRpm);
      for(const wheel of t.wheels){
        const row=detailWheels.get(wheel.id);
        row.querySelector('[data-long]').textContent=Math.round(wheel.longitudinalForceN);
        row.querySelector('[data-lat]').textContent=Math.round(wheel.lateralForceN);
      }
      set('rideHeight',Math.round(chassis.rideHeightM*1000)+' mm');
      set('verticalG',chassis.gForceVertical.toFixed(2)+' g');
      if(f1){
        set('dragFront',Math.round(aerodynamics.dragForceN)+' / '+Math.round(aerodynamics.downforceFrontN)+' N');
        set('rearDf',Math.round(aerodynamics.downforceRearN)+' N');
      }else set('torque',Math.round(drivetrain.iceTorqueNm)+' / '+Math.round(drivetrain.hybridTorqueNm)+' Nm');
    }
    sample=t;
  }

  return {
    setUnits(value){speedUnits=value;document.getElementById('telemetrySpeedUnits').textContent=value;lastUpdate=lastGraph=-Infinity;},
    toggle(t,view,now){
      visible=!visible;
      panel.classList.toggle('hidden',!visible);
      lastUpdate=-Infinity;
      if(visible)update(t,view,now);
    },
    toggleDetail(t,view,now){
      if(!visible)return;
      detailed=!detailed;
      panel.dataset.detail=String(detailed);
      document.getElementById('telemetryDetailKey').textContent=detailed?'Y compact':'Y detail';
      lastUpdate=lastGraph=-Infinity;
      update(t,view,now);
    },
    reset(){
      sample=null;
      lastUpdate=lastGraph=-Infinity;
    },
    update,
    get visible(){return visible;},
    get status(){return {visible,detailed,updates,graphUpdates,sample,history:history.status};}
  };
}
