// Sounds that play once: hits, gear changes, exhaust pops, items, start lights and the menu.
import { RATE, buffer, filter, level, mix, noise, shape } from './dsp.mjs';

const TAU = Math.PI * 2, once = { loop: false };
const hiss = (seconds, seed, kind, hz, q) => filter(noise(Math.round(seconds * RATE), seed), kind, hz, q, once);
const fade = (data, seconds, attack = .001) => shape(data, t => Math.min(1, t / attack) * Math.exp(-t / seconds));
/** A tone whose pitch can fall or rise while it rings. */
function ring(seconds, from, to = from, wave = Math.sin) { let phase = 0; return buffer(seconds).map((_, i) => { phase += TAU * (from + (to - from) * i / RATE / seconds) / RATE; return wave(phase); }); }
const square = p => Math.tanh(4 * Math.sin(p));
/** Every one ends in silence. */
const finish = (data, loudness, limit = .9) => { const out = level(data, loudness, limit), tail = Math.min(out.length, Math.round(.006 * RATE)); for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail; out[0] = 0; return out; };
const chime = (notes, gap, length = .5) => { const out = buffer(notes.length * gap + length); notes.forEach((hz, n) => fade(ring(length, hz), length / 4).forEach((v, i) => { out[Math.round(n * gap * RATE) + i] += v; })); return out; };

export const SHOTS = {
  click: () => finish(mix([fade(ring(.05, 1900, 1500), .008), 1], [fade(hiss(.05, 1, 'band', 4200, 1), .004), .6]), .1, .4),
  accept: () => finish(mix([fade(ring(.16, 620, 930), .04), 1], [fade(ring(.16, 1240, 1860), .03), .4]), .12, .45),
  back: () => finish(mix([fade(ring(.14, 760, 420), .035), 1], [fade(ring(.14, 1520, 840), .02), .3]), .12, .45),
  light: () => finish(shape(ring(.3, 440, 440, square), t => Math.min(1, t / .004) * Math.min(1, (.3 - t) / .05)), .16, .4),
  go: () => finish(shape(ring(.8, 880, 880, square), t => Math.min(1, t / .004) * Math.min(1, (.8 - t) / .3)), .18, .45),
  shift: () => finish(mix([fade(hiss(.09, 2, 'band', 1300, 1.2), .014), 1], [fade(ring(.09, 190, 90), .02), .8]), .16, .6),
  pop1: () => finish(mix([fade(hiss(.14, 3, 'low', 2600), .012, .0004), 1.2], [fade(ring(.14, 210, 80), .025), .7]), .2, .9),
  pop2: () => finish(mix([fade(hiss(.18, 4, 'low', 1700), .018, .0004), 1.2], [fade(ring(.18, 150, 60), .035), .8]), .2, .9),
  pop3: () => finish(mix([fade(hiss(.1, 5, 'band', 2400, .8), .007, .0003), 1.4], [fade(ring(.1, 280, 120), .015), .5]), .18, .8),
  // Air beating back through the compressor when the throttle closes.
  flutter: () => finish(shape(mix([hiss(.62, 6, 'band', 1500, 1.1), 1], [hiss(.62, 7, 'band', 3400, 1.6), .5]), t => { const beat = (t * (31 - 14 * t)) % 1; return Math.exp(-beat * 5) * Math.min(1, beat * 14) * Math.exp(-t * 3.2); }), .16, .7),
  thud: () => finish(mix([fade(ring(.3, 95, 45), .07), 1], [fade(hiss(.3, 8, 'low', 700), .03), 1.1]), .22, .9),
  metal: () => finish(mix([fade(hiss(.6, 9, 'band', 1900, 2), .05), 1.3], [fade(hiss(.6, 10, 'band', 3700, 4), .11), 1], ...[523, 811, 1370, 2210].map(hz => [fade(ring(.6, hz), .12), .12]), [fade(ring(.6, 110, 60), .05), .8]), .2, .9),
  land: () => finish(mix([fade(ring(.4, 70, 38), .09), 1.2], [fade(hiss(.4, 11, 'low', 420), .05), 1], [fade(hiss(.4, 12, 'band', 1500, .7), .09, .02), .25]), .22, .9),
  box: () => finish(chime([784, 1175, 1568], .06, .35), .12, .5),
  fire: () => finish(shape(mix([hiss(.7, 13, 'band', 900, .6), 1], [hiss(.7, 14, 'low', 260), .9]), t => Math.min(1, t / .03) * Math.exp(-t * 5)), .2, .8),
  egg: () => finish(mix([fade(ring(.25, 520, 170), .05), .7], [fade(hiss(.25, 15, 'low', 1300), .04), 1]), .18, .7),
  zap: () => finish(shape(mix([ring(.5, 1700, 260, square), .4], [hiss(.5, 16, 'high', 2500), .7]), (t, i) => Math.exp(-t * 7) * (Math.sin(i * .0131) * Math.sin(i * .0373) > -.25 ? 1 : .15)), .17, .7),
  ice: () => finish(mix(...[2093, 2637, 3136, 4186].map((hz, n) => [fade(ring(.6, hz * 1.01, hz), .09 + n * .02), .4]), [fade(hiss(.6, 17, 'high', 5000), .05), .5]), .13, .6),
  warning: () => finish(shape(ring(.36, 1150, 1150, square), t => Math.floor(t / .06) % 2 ? 0 : 1), .13, .4),
  lap: () => finish(chime([659, 988], .11, .5), .12, .5),
  finish: () => finish(chime([523, 659, 784, 1047], .13, .8), .14, .6),
  rescue: () => finish(shape(ring(.4, 300, 720), t => Math.sin(Math.PI * t / .4)), .12, .5)
};
