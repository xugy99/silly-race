import { createEngineVoice } from './engine-voice.mjs';
import { createSampleVoice } from './sample-voice.mjs';

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['rpm', 'load', 'speed', 'shifting', 'active'].map(name => ({
      name, defaultValue: 0, minValue: 0, maxValue: name === 'rpm' ? 20000 : name === 'speed' ? 200 : 1,
      automationRate: 'k-rate'
    }));
  }

  constructor(options) {
    super();
    this.voice = createEngineVoice(options.processorOptions.kind, sampleRate);
    this.envelope = 0;
    this.sampleMix = 0;
    this.sampleVoice = null;
    this.port.onmessage = event => {
      if (event.data?.type !== 'sample-bank') return;
      try {
        this.sampleVoice = createSampleVoice(event.data.bank, sampleRate);
        this.port.postMessage({type:'sample-ready'});
      } catch {
        this.port.postMessage({type:'sample-error'});
      }
    };
    if (options.processorOptions.bank) {
      this.sampleVoice = createSampleVoice(options.processorOptions.bank, sampleRate);
      this.sampleMix=1;
    }
    this.fade = 1 - Math.exp(-1 / (sampleRate * .012));
    this.state = {rpm: 0, load: 0, speed: 0, shifting: false};
  }

  process(_, outputs, parameters) {
    const channel = outputs[0][0];
    if (!channel) return true;
    const active = parameters.active[0] >= .5 ? 1 : 0;
    if (!active && this.envelope < .0001) {
      channel.fill(0);
      return true;
    }
    const state = this.state;
    state.rpm = parameters.rpm[0];
    state.load = parameters.load[0];
    state.speed = parameters.speed[0];
    state.shifting = parameters.shifting[0] >= .5;
    const prepared=this.sampleVoice?.prepare(state,channel.length);
    for (let i = 0; i < channel.length; i++) {
      this.envelope += (active - this.envelope) * this.fade;
      let value=0;
      if (this.sampleVoice) {
        this.sampleMix=Math.min(1,this.sampleMix+1/(sampleRate*.12));
        value=this.sampleVoice.next(state,prepared)*this.sampleMix;
      }
      if(this.sampleMix<1) value+=this.voice.next(state)*(1-this.sampleMix);
      channel[i] = value * this.envelope;
    }
    return true;
  }
}
registerProcessor('octane-engine', EngineProcessor);
