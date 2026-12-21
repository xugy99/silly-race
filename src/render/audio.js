import { simcadeAudioTargets } from './simcade-audio.mjs';
import { clamp } from '../shared/math.js';
import { engineRev } from '../vehicles/instruments.js';
import { DRIFT_MAX_ANGLE } from '../race/vehicle-physics.mjs';

export function createAudio(enabled) {
  return {
    ctx: null, started: false, enabled,
    osc1: null, osc2: null, filt: null, engGain: null,
    windGain: null, master: null,

    start() {
      if (this.started) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        const t = this.ctx.currentTime;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.8;
        this.master.connect(this.ctx.destination);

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
      } catch (e) { /* audio unavailable: keep playing silently */ }
    },

    update(speed, throttle, racing, vehicle, drift, telemetry = null) {
      if (!this.started || !this.ctx) return;
      const on = this.enabled && racing;
      const t = this.ctx.currentTime;
      const targets = telemetry ? simcadeAudioTargets(telemetry, vehicle.top) : null;
      this.sdkTargets = targets ? { ...targets, audible: on } : null;
      this.gravelGain.gain.setTargetAtTime(on && targets ? targets.gravel : 0,t,.07);
      this.snowGain.gain.setTargetAtTime(on && targets ? targets.snow : 0,t,.07);
      if (targets) {
        this.osc1.frequency.setTargetAtTime(targets.frequency,t,.025);
        this.osc2.frequency.setTargetAtTime(targets.frequency*1.98,t,.025);
        this.filt.frequency.setTargetAtTime(targets.filter,t,.05);
        this.engGain.gain.setTargetAtTime(on ? targets.engineGain : 0,t,.055);
        this.windGain.gain.setTargetAtTime(on ? targets.wind : 0,t,.1);
        this.scrub.frequency.setTargetAtTime(targets.scrubFrequency,t,.055);
        this.scrubGain.gain.setTargetAtTime(on ? targets.scrub : 0,t,.07);
        return;
      }
      const vr = clamp(Math.abs(speed) / vehicle.top, 0, 1);
      const rpmFrac = engineRev(vehicle,speed);
      const f = 52 + rpmFrac * 145 + throttle * 22 + Math.sin(t * 31) * 2.5;
      this.osc1.frequency.setTargetAtTime(f, t, 0.03);
      this.osc2.frequency.setTargetAtTime(f * 1.98, t, 0.03);
      this.filt.frequency.setTargetAtTime(700 + vr * 2400 + throttle * 500, t, 0.05);
      this.engGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.035 + vr * 0.02 : 0, t, 0.08);
      this.windGain.gain.setTargetAtTime(on ? vr * vr * 0.05 : 0, t, 0.1);
      const slip=Math.abs(drift)/DRIFT_MAX_ANGLE;
      this.scrub.frequency.setTargetAtTime(630+vr*1450,t,.055);
      this.scrubGain.gain.setTargetAtTime(on ? .29*slip : 0,t,.07);
    },

    beep(freq, dur, gain) {
      if (!this.started || !this.ctx || !this.enabled) return;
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

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    },
  };
}
