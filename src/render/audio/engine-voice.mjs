const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const ENGINE_VOICES = Object.freeze({
  mazda6: Object.freeze({ cylinders:4, idle:750, redline:6500, referenceTorque:204, exhaust:148, intake:525,
    pulseWidth:.14, mechanical:.06, turbine:0, gearWhine:.009, roughness:.022 }),
  mclaren: Object.freeze({ cylinders: 6, idle: 3500, redline: 12200, referenceTorque: 405, exhaust: 370, intake: 1280,
    pulseWidth: .035, mechanical: .10, turbine: .035, gearWhine: .045, roughness: .045 }),
  polo: Object.freeze({ cylinders:4, idle:1450, redline:7500, referenceTorque:430, exhaust:252, intake:925,
    pulseWidth:.043, mechanical:.115, turbine:.093, gearWhine:.119, roughness:.075 }),
  skoda: Object.freeze({ cylinders:4, idle:1250, redline:6900, referenceTorque:420, exhaust:184, intake:682,
    pulseWidth:.064, mechanical:.156, turbine:.058, gearWhine:.082, roughness:.136 }),
  puma: Object.freeze({ cylinders: 4, idle: 1800, redline: 7500, referenceTorque: 445, exhaust: 210, intake: 760,
    pulseWidth: .055, mechanical: .14, turbine: .070, gearWhine: .10, roughness: .10 })
});

function finite(v, fallback=0) { return Number.isFinite(v) ? v : fallback; }

// One four-stroke cycle (two crankshaft revolutions). Every cylinder fires
// once; bank/pipe differences add quieter harmonics at crank-cycle frequency.
function combustionTable(profile, loaded, length=2048) {
  const table = new Float32Array(length);
  const sharpness = profile.pulseWidth * (loaded ? 1 : 1.45);
  const phaseOffset = [.0, .013, -.009, .006, -.012, .008];
  for (let n=1; n<=48; n++) {
    let re=0, im=0;
    for(let c=0;c<profile.cylinders;c++){
      const position=c/profile.cylinders + phaseOffset[c]*profile.roughness;
      const amp=1 + (c%2 ? -1 : 1)*profile.roughness;
      re += amp*Math.cos(TAU*n*position);
      im += amp*Math.sin(TAU*n*position);
    }
    const response=Math.exp(-sharpness*n/profile.cylinders)/(1+.025*n);
    for(let i=0;i<length;i++){
      const angle=TAU*n*i/length;
      table[i] += response*(re*Math.sin(angle)-im*Math.cos(angle))/profile.cylinders;
    }
  }
  const max=table.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
  return table.map(v=>v/Math.max(.001,max));
}

function sample(table, phase) {
  const p=phase*table.length, i=Math.floor(p), f=p-i;
  return table[i%table.length]*(1-f)+table[(i+1)%table.length]*f;
}

// Standalone audition voice. It is deliberately not represented as a real
// recording of either car. Replace the tables with cleared recordings when
// the source and acoustic quality are accepted.
export function createEngineVoice(kind, sampleRate=48000) {
  const profile=ENGINE_VOICES[kind];
  if(!profile||!Number.isFinite(sampleRate)||sampleRate<16000)throw new RangeError('invalid engine voice');
  const loaded=combustionTable(profile,true), coast=combustionTable(profile,false);
  let cycle=0, turboPhase=0, gearPhase=0, rpm=profile.idle, load=0, spool=0, low=0, mid=0, noise=0;
  let seed=kind==='mclaren'?19379:71491;
  const alpha=(hz)=>1-Math.exp(-TAU*hz/sampleRate);
  const smooth=(seconds)=>1-Math.exp(-1/(seconds*sampleRate));
  const rpmSmooth=smooth(.022),loadSmooth=smooth(.030);
  const spoolUp=smooth(.11),spoolDown=smooth(.23),noiseAlpha=alpha(650);
  const exhaustAlpha=alpha(profile.exhaust), intakeAlpha=alpha(profile.intake);
  return {
    next(state) {
      rpm += (clamp(finite(state.rpm,profile.idle),profile.idle*.65,profile.redline)-rpm)*rpmSmooth;
      const targetLoad=clamp(finite(state.load),0,1)*(state.shifting?.12:1);
      load+=(targetLoad-load)*loadSmooth;
      spool+=(load*(rpm/profile.redline)-spool)*(load>spool?spoolUp:spoolDown);
      cycle=(cycle+rpm/(120*sampleRate))%1;
      turboPhase=(turboPhase+(900+4300*spool)/sampleRate)%1;
      gearPhase=(gearPhase+(300+Math.max(0,finite(state.speed))*24)/sampleRate)%1;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const random=seed/2147483648-1;
      noise+=(random-noise)*noiseAlpha;
      const firing=sample(coast,cycle)*(1-load)+sample(loaded,cycle)*load;
      low+=(firing-low)*exhaustAlpha;
      mid+=(firing-mid)*intakeAlpha;
      const exhaust=(.56*low+.22*mid+.22*firing)*(.28+.68*load);
      const mechanical=profile.mechanical*(.25+.75*load)*Math.sin(TAU*cycle*profile.cylinders*2);
      const turbine=profile.turbine*spool*(Math.sin(TAU*turboPhase)+.35*Math.sin(TAU*turboPhase*2));
      const gearbox=profile.gearWhine*clamp(finite(state.speed)/35,0,1)*
        (.20+.8*load)*Math.sin(TAU*gearPhase);
      const air=noise*(.025+.08*load) + random*.012*load;
      return Math.tanh((exhaust+mechanical+turbine+gearbox+air)*1.5);
    }
  };
}
