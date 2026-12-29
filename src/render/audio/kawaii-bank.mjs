// Approved original cartoon sound cues. One-shot samples, no music.
// Every sample is decoded once per context and routed through the shared master.
const root=new URL('../../../assets/audio/kawaii/',import.meta.url);
const row=(file,gain,offset=0,duration=null)=>Object.freeze({file:file+'.wav',gain,offset,duration});
export const KAWAII_CUES=Object.freeze({
  hover:row('01_menu_hover',.17),confirm:row('02_select_confirm',.25),
  pickup:row('03_item_pickup',.32),rare:row('04_rare_item',.33),
  charge:row('05_boost_charge',.25),boost:row('06_boost_burst',.32),
  shield:row('07_shield_on',.28),block:row('07_shield_on',.21,.12,.38),
  drift:row('08_skid_drift',.22),hit:row('09_bumper_bonk',.32),
  trap:row('09_bumper_bonk',.23,.026,.35),ice:row('10_ice_power',.31),
  bolt:row('10_ice_power',.27,.04,.36),missile:row('11_soft_missile',.31),
  warning:row('12_warning',.26),miss:row('12_warning',.17,.2,.28),
  finish:row('13_cheer_finish',.32),
  count3:row('14_countdown_go',.23,0,.18),count2:row('14_countdown_go',.23,.19,.18),
  count1:row('14_countdown_go',.24,.38,.23),go:row('14_countdown_go',.35,.62,.54),
});
export async function loadKawaiiBank(ctx,fetcher=fetch){
  const names=[...new Set(Object.values(KAWAII_CUES).map(c=>c.file))];
  const bank=new Map();
  // Small groups avoid dozens of simultaneous decodes on low-end devices.
  for(let i=0;i<names.length;i+=4){
    await Promise.all(names.slice(i,i+4).map(async file=>{
      try {
        const res=await fetcher(new URL(file,root));
        if(!res.ok)return;
        const buffer=await ctx.decodeAudioData(await res.arrayBuffer());
        if(buffer.numberOfChannels!==1 || buffer.duration<=0 || buffer.duration>2)return;
        bank.set(file,buffer);
      }catch{/* missing sample: existing synth fallback is retained */}
    }));
  }
  return bank;
}
export function playKawaiiCue(ctx,master,bank,cue,{scale=1,rate=1}={}){
  const spec=KAWAII_CUES[cue],buffer=spec&&bank?.get(spec.file);
  if(!ctx||!master||!buffer)return false;
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;
  source.playbackRate.value=rate;
  gain.gain.value=spec.gain*Math.min(1.2,Math.max(0,scale));
  source.connect(gain);gain.connect(master);
  source.onended=()=>{source.disconnect();gain.disconnect();};
  if(spec.duration!==null)source.start(ctx.currentTime,spec.offset,spec.duration);
  else source.start(ctx.currentTime,spec.offset);
  return true;
}
