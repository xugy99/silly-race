// Original short, non-musical arcade UI/effect cues. No samples required.
// Each entry: waveform, start Hz, end Hz, duration, offset, amplitude.
export const ITEM_CUES = Object.freeze({
  pickup: [['sine',660,1050,.12,0,.19],['triangle',990,1450,.18,.085,.12]],
  boost: [['sawtooth',90,410,.32,0,.09],['triangle',190,780,.27,.025,.11]],
  trap: [['triangle',450,160,.18,0,.12],['sine',240,115,.11,.11,.13]],
  shield: [['sine',150,570,.24,0,.15],['triangle',570,660,.25,.08,.12]],
  bolt: [['square',1450,280,.14,0,.07],['triangle',410,105,.16,.08,.16]],
  ice: [['triangle',980,125,.30,0,.12],['sine',2100,820,.20,.07,.07]],
  missile: [['sawtooth',120,520,.26,0,.10],['triangle',720,250,.19,.12,.11]],
  hit: [['triangle',210,55,.26,0,.17],['square',90,37,.15,.01,.06]],
  warning: [['square',530,530,.09,0,.09],['square',530,530,.09,.16,.08]],
  block: [['triangle',1100,450,.18,0,.13],['sine',1800,650,.14,.025,.07]],
  miss: [['sine',550,240,.17,0,.11]]
});
// At most two brief oscillators per event. Shared master handles mute,
// volume and hidden browser state; scheduled graph nodes disconnect on end.
export function playItemCue(ctx,master,cue){
  const recipe=ITEM_CUES[cue];
  if(!ctx||!master||!recipe)return false;
  const now=ctx.currentTime;
  for(const [wave,from,to,duration,offset,amplitude] of recipe){
    const at=now+offset,end=at+duration;
    const oscillator=ctx.createOscillator(), envelope=ctx.createGain();
    oscillator.type=wave;
    oscillator.frequency.setValueAtTime(from,at);
    oscillator.frequency.exponentialRampToValueAtTime(to,end);
    envelope.gain.setValueAtTime(.001,at);
    envelope.gain.exponentialRampToValueAtTime(amplitude,at+.012);
    envelope.gain.exponentialRampToValueAtTime(.001,end);
    oscillator.connect(envelope);envelope.connect(master);
    oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
    oscillator.start(at);oscillator.stop(end);
  }
  return true;
}
