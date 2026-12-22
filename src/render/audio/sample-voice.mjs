const unit = x => Math.max(0, Math.min(1, x));
const lerp = (a,b,t) => a+(b-a)*t;

function bracket(points, value, key) {
  if (value <= points[0][key]) return [points[0],points[0],0];
  for (let i=1;i<points.length;i++) {
    if (value <= points[i][key]) {
      const a=points[i-1],b=points[i];
      return [a,b,(value-a[key])/(b[key]-a[key])];
    }
  }
  return [points.at(-1),points.at(-1),0];
}

export function createSampleVoice(bank, sampleRate) {
  if (!bank.length || !Number.isFinite(sampleRate) || sampleRate <= 0) throw Error('invalid engine sample bank');
  const groups=new Map();
  for (const row of bank) {
    if (!(row.rpm>0 && row.nativeRpm>0 && row.samples?.length>1 && Number.isFinite(row.gain) && row.gain>=0))
      throw Error('invalid engine sample');
    if (!groups.has(row.rpm)) groups.set(row.rpm,[]);
    groups.get(row.rpm).push(row);
  }
  const layers=[...groups].map(([rpm,rows])=>({rpm,rows:rows.sort((a,b)=>a.load-b.load)})).sort((a,b)=>a.rpm-b.rpm);
  let cycles=0,rpm=layers[0].rpm,load=0;
  let a,b,weight,first,second;
  const rpmAlpha=1-Math.exp(-1/(sampleRate*.022));
  const loadAlpha=1-Math.exp(-1/(sampleRate*.030));
  // The common crank-cycle clock makes playback rate proportional to RPM,
  // not road speed, and prevents a loop from restarting as its gain changes.
  function read(row) {
    const p=(cycles*120*sampleRate/row.nativeRpm)%row.samples.length;
    const i=Math.floor(p);
    return lerp(row.samples[i],row.samples[(i+1)%row.samples.length],p-i)*row.gain;
  }
  function mixLayer(blend) {
    const [low,high,t]=blend;
    const x=read(low);
    const v=low===high?x:lerp(x,read(high),t);
    // One-load sources have no real coast recording. Attenuate, rather than
    // pretending this is a different measured load layer.
    return low===high && low.load>load ? v*lerp(.32,1,load/Math.max(.01,low.load)):v;
  }
  return {
    prepare(state, frames=128) {
      const duration=Math.max(1,frames);
      const targetRpm=Number.isFinite(state.rpm)?Math.max(layers[0].rpm*.4,state.rpm):layers[0].rpm;
      const targetLoad=unit(Number.isFinite(state.load)?state.load:0)*(state.shifting?.12:1);
      const nextRpm=lerp(rpm,targetRpm,1-Math.pow(1-rpmAlpha,duration));
      const nextLoad=lerp(load,targetLoad,1-Math.pow(1-loadAlpha,duration));
      const [lo,hi,t]=bracket(layers,(rpm+nextRpm)*.5,'rpm');
      a=lo;b=hi;weight=t;
      first=bracket(a.rows,(load+nextLoad)*.5,'load');
      second=a===b?first:bracket(b.rows,(load+nextLoad)*.5,'load');
      return {targetRpm,targetLoad};
    },
    next(state,prepared) {
      rpm=lerp(rpm,prepared.targetRpm,rpmAlpha);
      load=lerp(load,prepared.targetLoad,loadAlpha);
      cycles+=rpm/(120*sampleRate);
      const x=mixLayer(first);
      return a===b?x:lerp(x,mixLayer(second),weight);
    }
  };
}
