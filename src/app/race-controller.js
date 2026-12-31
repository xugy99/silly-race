/** Own the race launch transaction. Each adapter performs a single stage;
 * cancellation and errors are checked at the same points for every edition. */
export function createRaceController({loading,nextPaint,prepareGarage,preparePlayer,prepareWorld,prepareRivals,attachPlayer,configureRace,warmRace,complete,beginAudio,showError}){
  async function start({first,courseName,vehicleName}){
    let phase='Starting race';
    const report=(value,label)=>{phase=label;loading.report(value,label);};
    try{
      beginAudio();
      if(first){
        phase='Building '+courseName;loading.begin(phase);
        await nextPaint();if(!loading.active)return;
        await prepareGarage();
        phase='Loading '+vehicleName;await preparePlayer();if(!loading.active)return;
        phase='Loading course';await prepareWorld(report);if(!loading.active)return;
        report(92,'Preparing imported rivals');await prepareRivals();
        report(94,'Preparing the grid');await nextPaint();if(!loading.active)return;
        attachPlayer();
        report(96,'Initializing the race');await nextPaint();if(!loading.active)return;
      }
      configureRace();
      if(first){
        if(!await warmRace(report))return;
        await loading.reveal();
      }
      complete(first);
    }catch(error){showError(new Error(phase+': '+(error?.message??error),{cause:error}));}
  }
  return {start};
}
