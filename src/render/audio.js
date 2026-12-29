import {cartoon} from '../edition.mjs';
import { playItemCue } from './audio/item-sounds.mjs';
import { KAWAII_CUES, loadKawaiiBank, playKawaiiCue } from './audio/kawaii-bank.mjs';
import { loadSampleBank } from './audio/sample-bank.mjs';
import { ENGINE_VOICES } from './audio/engine-voice.mjs';
import { engineState } from './audio/engine-state.mjs';
import { simcadeAudioTargets } from './simcade-audio.mjs';
import { clamp } from '../shared/math.js';
import { engineRev } from '../vehicles/instruments.js';
import { DRIFT_MAX_ANGLE } from '../race/vehicle-physics.mjs';

export function createAudio(enabled) {
  return {
    ctx: null, started: false, enabled, volume: 1,
    osc1: null, osc2: null, filt: null, engGain: null,
    windGain: null, master: null, hidden: false,
    voice: null, voiceKind: null, voiceState: null, voiceStatus: 'legacy',
    kawaiiBank: new Map(), kawaiiReady:null, kawaiiLast:new Map(), kawaiiStats:{sampled:0,fallback:0}, driftAudible:false,

    ensureContext() {
      if(this.ctx)return true;
      try {
        const AC=window.AudioContext||window.webkitAudioContext;
        this.ctx=new AC();
        this.master=this.ctx.createGain();
        this.master.gain.value=this.enabled && !this.hidden ? .8*this.volume : 0;
        this.master.connect(this.ctx.destination);
        if(cartoon)this.kawaiiReady=loadKawaiiBank(this.ctx).then(bank=>{this.kawaiiBank=bank;return bank;}).catch(()=>this.kawaiiBank);
        return true;
      } catch { return false; }
    },

    start(kind) {
      if (this.started) {
        this.ctx.resume?.().catch(() => {});
        return;
      }
      try {
        if(!this.ensureContext())return;
        const t = this.ctx.currentTime;

        this.filt = this.ctx.createBiquadFilter();
        this.filt.type = 'lowpass';
        this.filt.frequency.value = 900;
        this.engGain = this.ctx.createGain();
        this.engGain.gain.value = 0;
        this.filt.connect(this.engGain);
        this.engGain.connect(this.master);

        this.osc1 = this.ctx.createOscillator();
        this.osc1.type = 'sawtooth';
        this.osc2 = this.ctx.createOscillator();
        this.osc2.type = 'square';
        this.osc1.frequency.value = 60;
        this.osc2.frequency.value = 90;
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.4;
        this.osc1.connect(this.filt);
        this.osc2.connect(g2); g2.connect(this.filt);
        this.osc1.start(t); this.osc2.start(t);

        // wind: looped noise through a bandpass
        const len = this.ctx.sampleRate * 2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 750; bp.Q.value = 0.65;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0;
        src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
        // Gravel scrub rises with the slip angle and fades as grip returns.
        this.scrub=this.ctx.createBiquadFilter();
        this.scrub.type='bandpass';this.scrub.frequency.value=1200;this.scrub.Q.value=.86;
        this.scrubGain=this.ctx.createGain();this.scrubGain.gain.value=0;
        src.connect(this.scrub);this.scrub.connect(this.scrubGain);this.scrubGain.connect(this.master);
        for (const [name, frequency, q] of [['gravel', 520, .75], ['snow', 280, .55]]) {
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = frequency;
          filter.Q.value = q;
          const gain = this.ctx.createGain();
          gain.gain.value = 0;
          src.connect(filter);filter.connect(gain);gain.connect(this.master);
          this[name+'Gain'] = gain;
        }
        src.start(t);
        this.started = true;
        this.ctx.resume?.().catch(() => {});
        if (ENGINE_VOICES[kind]) this.loadVoice(kind);
      } catch (e) { /* audio unavailable: keep playing silently */ }
    },

    async loadVoice(kind) {
      this.voiceKind = kind;
      if (!this.ctx.audioWorklet || typeof AudioWorkletNode !== 'function') {
        this.voiceStatus = 'fallback';
        return;
      }
      this.voiceStatus = 'loading';
      try {
        await this.ctx.audioWorklet.addModule(new URL('./audio/engine-processor.mjs', import.meta.url));
        const node = new AudioWorkletNode(this.ctx, 'octane-engine', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
          processorOptions: {kind}
        });
        const gain = this.ctx.createGain();
        gain.gain.value = .36;
        node.connect(gain); gain.connect(this.master);
        this.voice = {node, gain};
        node.onprocessorerror = () => {
          node.disconnect(); gain.disconnect();
          this.voice = null;
          this.voiceStatus = 'fallback';
        };
        this.voiceStatus = 'worklet';
        node.port.onmessage = event => {
          if (this.voice?.node !== node) return;
          if (event.data?.type === 'sample-ready') this.voiceStatus = 'sampled';
          else if (event.data?.type === 'sample-error') this.voiceStatus = 'worklet';
        };
        if (kind==='polo'||kind==='skoda'||kind==='mazda6') return;
        try {
          const bank = await loadSampleBank(this.ctx,kind);
          if (this.voice?.node === node) node.port.postMessage({type:'sample-bank',bank},bank.map(row=>row.samples.buffer));
        } catch {
          // The existing procedural worklet remains active if a file fails.
        }
      } catch {
        this.voiceStatus = 'fallback';
      }
    },

    updateVoice(on, vehicle, speed, throttle, telemetry, time) {
      if (!this.voiceKind) return false;
      const state = engineState(this.voiceKind, vehicle, speed, throttle, telemetry, this.voiceState, time);
      this.voiceState = state;
      if (!this.voice) return false;
      const {node} = this.voice;
      for (const [name, value] of Object.entries({
        rpm: state.rpm, load: state.load, speed: state.speed, shifting: Number(state.shifting),
        active: Number(on)
      })) {
        if (Number.isFinite(value)) node.parameters.get(name).setValueAtTime(value, time);
      }
      return true;
    },

    setHidden(hidden) {
      this.hidden = hidden;
      this.syncMaster();
    },

    syncMaster() {
      if (!this.master || !this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.enabled && !this.hidden ? .8*this.volume : 0, t, .012);
      if ((!this.enabled || this.hidden) && this.voice) {
        this.voice.node.parameters.get('active').setValueAtTime(0, t);
      }
    },

    update(speed, throttle, racing, vehicle, drift, telemetry = null) {
      if (!this.started || !this.ctx) return;
      const on = this.enabled && racing && !this.hidden;
      const t = this.ctx.currentTime;
      const isDrifting=cartoon&&on && Math.abs(speed)>8 && Math.abs(drift)/DRIFT_MAX_ANGLE>.48;
      if(isDrifting&&!this.driftAudible)this.gameCue('drift');
      this.driftAudible=isDrifting;
      const usingVoice = this.updateVoice(on, vehicle, speed, throttle, telemetry, t);
      const targets = telemetry ? simcadeAudioTargets(telemetry, vehicle.top) : null;
      this.sdkTargets = targets ? { ...targets, audible: on } : null;
      this.gravelGain.gain.setTargetAtTime(on && targets ? targets.gravel : 0,t,.07);
      this.snowGain.gain.setTargetAtTime(on && targets ? targets.snow : 0,t,.07);
      if (targets) {
        this.osc1.frequency.setTargetAtTime(targets.frequency,t,.025);
        this.osc2.frequency.setTargetAtTime(targets.frequency*1.98,t,.025);
        this.filt.frequency.setTargetAtTime(targets.filter,t,.05);
        this.engGain.gain.setTargetAtTime(on && !usingVoice ? targets.engineGain : 0,t,.055);
        this.windGain.gain.setTargetAtTime(on ? targets.wind : 0,t,.1);
        this.scrub.frequency.setTargetAtTime(targets.scrubFrequency,t,.055);
        this.scrubGain.gain.setTargetAtTime(on ? targets.scrub : 0,t,.07);
        return;
      }
      const vr = clamp(Math.abs(speed) / vehicle.top, 0, 1);
      const rpmFrac = engineRev(vehicle,speed);
      const f = this.voiceKind==='mazda6' ? this.voiceState.rpm/30 : 52 + rpmFrac * 145 + throttle * 22 + Math.sin(t * 31) * 2.5;
      this.osc1.frequency.setTargetAtTime(f, t, 0.03);
      this.osc2.frequency.setTargetAtTime(f * 1.98, t, 0.03);
      this.filt.frequency.setTargetAtTime(700 + vr * 2400 + throttle * 500, t, 0.05);
      this.engGain.gain.setTargetAtTime(on && !usingVoice ? 0.05 + throttle * 0.035 + vr * 0.02 : 0, t, 0.08);
      this.windGain.gain.setTargetAtTime(on ? vr * vr * 0.05 : 0, t, 0.1);
      const slip=Math.abs(drift)/DRIFT_MAX_ANGLE;
      this.scrub.frequency.setTargetAtTime(630+vr*1450,t,.055);
      this.scrubGain.gain.setTargetAtTime(on ? .29*slip : 0,t,.07);
    },

    beep(freq, dur, gain) {
      if (!this.started || !this.ctx || !this.enabled || this.hidden) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur);
    },

    gameCue(cue,scale=1) {
      if(!cartoon)return false;
      if (!this.ctx || !this.enabled || this.hidden || this.volume===0 || !KAWAII_CUES[cue]) return false;
      const now=this.ctx.currentTime;
      const cooldown=cue==='hover' ? .085 : cue==='hit' ? .15 : cue==='drift' ? .75 : .055;
      if(now-(this.kawaiiLast.get(cue)??-Infinity)<cooldown)return false;
      this.kawaiiLast.set(cue,now);
      const variable=['hover','confirm','pickup','rare','charge','boost','hit','drift'].includes(cue);
      // Vary pitch without consuming the physics/AI random stream.
      const rate=variable ? .97 + ((this.kawaiiStats.sampled*37+this.kawaiiStats.fallback*13)%61)/1000 : 1;
      if(playKawaiiCue(this.ctx,this.master,this.kawaiiBank,cue,{scale,rate})){
        this.kawaiiStats.sampled++;return true;
      }
      // Do not block the course loader or lose game feedback on slow/missing audio.
      const fallback=({rare:'pickup',charge:'pickup',drift:'trap',hover:'pickup',confirm:'pickup',finish:'shield',count3:'pickup',count2:'pickup',count1:'pickup',go:'boost'})[cue]||cue;
      if(playItemCue(this.ctx,this.master,fallback)){this.kawaiiStats.fallback++;return true;}
      return false;
    },
    itemSound(cue) { return this.started && this.gameCue(cue); },
    menuSound(cue) {
      if(!cartoon)return false;
      if(!this.enabled||this.hidden||this.volume===0)return false;
      if(cue==='hover'&&!this.ctx)return false;
      if(!this.ensureContext())return false;
      if(cue==='confirm')this.ctx.resume?.().catch(()=>{});
      if(this.ctx.state==='suspended'&&cue==='hover')return false;
      return this.gameCue(cue);
    },

    setVolume(value){this.volume=Math.min(1,Math.max(0,value));this.syncMaster();},

    toggle() {
      this.enabled = !this.enabled;
      this.syncMaster();
      if (this.enabled) this.ctx?.resume?.().catch(() => {});
      return this.enabled;
    },
  };
}
