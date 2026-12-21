const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

/** Track ordered sector crossings from legal, continuous driving. The raw
 * route projection remains available to steering even off the road. */
export function createSdkRaceProgress({length,sectors,sampleSpacing}){
  const sectorLength=length/sectors,allSectors=(1<<sectors)-1;
  let previousS=0,previousLegal=false,mask=0,raceS=0;
  const sector=s=>clamp(Math.floor(s/sectorLength),0,sectors-1);

  function reset(s){
    previousS=raceS=s;
    previousLegal=true;
    mask=0;
  }

  function relocate(s,legal){
    previousS=s;
    previousLegal=legal;
    if(legal)raceS=Math.min(raceS,s);
  }

  function observe({s,legal,travel,hasLap=false}){
    const prior=previousS,wasLegal=previousLegal;
    previousS=s;
    previousLegal=legal;
    const raw=s-prior;
    const delta=(raw+length*1.5)%length-length*.5;
    // A change of projection at a nearby loop or bridge is not a physical
    // crossing. Allow the normal interpolation error of a sampled route.
    if(!legal||!wasLegal||Math.abs(delta)>2*travel+sampleSpacing)return null;
    raceS=clamp(raceS+delta,0,length-.001);
    if(delta>1e-4){
      if(sector(prior)===0&&mask===0)mask=1;
      if(raw< -length/2){
        const completed=mask===allSectors;
        mask=1;
        raceS=s;
        return completed?'lap':null;
      }
      const next=sector(s);
      const required=(1<<next)-1;
      if(next>0&&sector(prior)===next-1&&(mask&required)===required){
        mask|=1<<next;
        raceS=s;
      }
    }else if(delta< -1e-4&&raw>length/2){
      mask=0;
      raceS=hasLap?s:0;
      return 'reverse';
    }
    return null;
  }

  return {reset,relocate,observe,get status(){return {s:raceS,mask};}};
}
