// Loops that the game raises and lowers: tyres, ground, air, water, machinery and the places themselves.
import { RATE, buffer, filter, level, mix, noise, randomSource, shape } from './dsp.mjs';

const TAU = Math.PI * 2;
/** Slow random movement that repeats with the loop. */
function sway(seconds, seed, speeds = [1, 2, 3, 5]) {
  const random = randomSource(seed), waves = speeds.map(n => [n, Math.PI * random(), .5 + .5 * Math.abs(random())]);
  return t => waves.reduce((sum, [n, phase, size]) => sum + size * Math.sin(TAU * n * t / seconds + phase), 0) / speeds.length;
}
const bed = (seconds, seed, ...filters) => filters.reduce((data, [kind, hz, q]) => filter(data, kind, hz, q), noise(Math.round(seconds * RATE), seed));
/** Tones that fit a whole number of waves into the loop. */
function tones(seconds, list) {
  const parts = list.map(([hz, gain]) => [Math.round(hz * seconds) / seconds, gain]);
  return buffer(seconds).map((_, i) => parts.reduce((sum, [hz, gain]) => sum + gain * Math.sin(TAU * hz * i / RATE), 0));
}
/** Short sounds dropped at random places; one that crosses the end continues at the start. */
function scatter(seconds, count, seed, make) {
  const out = buffer(seconds), random = randomSource(seed);
  for (let n = 0; n < count; n++) { const at = Math.floor((random() * .5 + .5) * out.length), gain = .35 + .65 * Math.abs(random()); make(random, n).forEach((v, i) => { out[(at + i) % out.length] += v * gain; }); }
  return out;
}
/** A whistled note that slides from one pitch to another. */
function chirp(seconds, from, to, wobble = 0, rate = 30) {
  let phase = 0; return buffer(seconds).map((_, i) => { const t = i / RATE / seconds, hz = from + (to - from) * t + wobble * Math.sin(TAU * rate * t * seconds); phase += TAU * hz / RATE; return Math.sin(phase) * Math.sin(Math.PI * t) ** .7; });
}
const song = (notes, gap) => { const out = buffer(notes.length * gap + .2); notes.forEach((note, n) => note.forEach((v, i) => { const k = Math.round(n * gap * RATE) + i; if (k < out.length) out[k] += v; })); return out; };
const grain = (random, hz, seconds) => { const f = hz * (1 + .4 * random()); return buffer(seconds).map((_, i) => Math.sin(TAU * f * i / RATE) * Math.exp(-i / RATE / seconds * 6) * (1 + .4 * random())); };

const breeze = (seconds, seed, hz, depth = .5) => { const move = sway(seconds, seed); return shape(bed(seconds, seed, ['band', hz, .5], ['low', hz * 3]), t => 1 + depth * 1.6 * move(t)); };
const birds = (seconds, count, seed, low = 2600) => scatter(seconds, count, seed, random => {
  const hz = low * (1.2 + .5 * random()), notes = 2 + Math.floor(3 * Math.abs(random())); return song(Array.from({ length: notes }, (_, i) => chirp(.09 + .05 * Math.abs(random()), hz * (1 + .15 * random()), hz * (1 + .3 * random()), i % 2 ? 180 : 0)), .15);
});

export const BEDS = {
  // Rubber: a howl with a few close notes over a hiss.
  squeal: () => { const move = sway(3, 5, [7, 11, 17, 23]); let phase = 0; const howl = buffer(3).map((_, i) => { phase += TAU * 940 * (1 + .012 * move(i / RATE)) / RATE; return Math.sin(phase) + .5 * Math.sin(phase * 2.02 + .4) + .25 * Math.sin(phase * 3.05); });
    const blend = Math.round(.12 * RATE); for (let i = 0; i < blend; i++) { const k = i / blend; howl[i] = howl[i] * Math.sqrt(k) + howl[howl.length - blend + i] * Math.sqrt(1 - k); }
    const loop = howl.slice(0, howl.length - blend); return level(mix([loop, .55], [filter(noise(loop.length, 9), 'band', 1050, 3), 2.2], [filter(noise(loop.length, 10), 'band', 2300, 1.2), .5]), .2); },
  scrub: () => level(bed(2.5, 21, ['band', 820, .8], ['low', 4200]), .2),
  road: () => level(bed(3, 22, ['band', 210, .5], ['low', 1500]), .2),
  gravel: () => level(mix([bed(3, 23, ['band', 460, .7]), 1.3], [scatter(3, 1100, 24, random => grain(random, 1900, .006)), .55], [scatter(3, 90, 25, random => grain(random, 640, .02)), .8]), .2),
  snow: () => level(mix([bed(3, 26, ['band', 300, .6], ['low', 1800]), 1], [scatter(3, 500, 27, random => grain(random, 1100, .012)), .12]), .2),
  wind: () => { const move = sway(5, 28, [3, 7, 11, 19]); return level(shape(bed(5, 28, ['band', 620, .5], ['low', 2600]), t => 1 + .35 * move(t)), .2); },
  rain: () => level(mix([bed(4, 29, ['high', 1400, .6], ['low', 9000]), .55], [scatter(4, 700, 30, random => grain(random, 2600, .005)), .5], [bed(4, 31, ['band', 420, .6]), .3]), .2),
  spray: () => level(bed(2.5, 32, ['band', 2100, .5], ['low', 6500]), .2),
  scrape: () => level(mix([bed(2, 33, ['band', 1700, 3]), 1], [bed(2, 34, ['band', 3100, 5]), .9], [bed(2, 35, ['band', 480, 1]), .7]), .2),
  // Ten ridges a loop, so the game can set the beat by speed.
  kerb: () => level(shape(bed(1, 36, ['band', 130, .8], ['low', 900]), t => Math.exp(-(t * 10 % 1) * 5) * Math.min(1, (t * 10 % 1) * 15)), .22),
  turbo: () => level(mix([tones(2, [[4200, 1], [4263, .5], [8400, .18]]), 1], [bed(2, 37, ['band', 4300, 4]), 1.1]), .16),
  whine: () => level(tones(2, [[1000, 1], [2000, .42], [3000, .2], [1040, .22], [960, .22]]), .16),
  electric: () => level(tones(2, [[1500, 1], [2250, .35], [3010, .3], [6000, .1]]), .14),
  jet: () => level(mix([bed(2, 38, ['low', 380]), 1.4], [bed(2, 39, ['band', 1300, .5]), .7]), .24),
  // Twenty links and twenty ratchet clicks a second at normal speed.
  chain: () => level(mix([scatterEven(1, 20, 40, random => grain(random, 2400, .011)), 1], [bed(1, 41, ['band', 1500, .8]), .06]), .1),
  freewheel: () => level(scatterEven(1, 20, 42, random => grain(random, 4300, .007)), .09),
  lake: () => level(mix([breeze(12, 50, 420), .5], [shape(bed(12, 51, ['band', 760, .7]), t => Math.max(0, .35 + sway12(t))), .7], [birds(12, 7, 52), .16]), .12),
  coast: () => level(mix([shape(bed(12, 53, ['low', 1500]), t => .3 + Math.max(0, Math.sin(TAU * t / 6)) ** 2), 1], [breeze(12, 54, 500), .6], [scatter(12, 5, 55, random => song([0, 1, 2].map(() => chirp(.28, 1500 + 200 * random(), 980, 90, 40)), .33)), .2]), .13),
  spring: () => level(mix([breeze(12, 56, 480), .45], [birds(12, 20, 57), .2], [birds(12, 8, 58, 1900), .16]), .11),
  pines: () => level(mix([breeze(12, 59, 700, .6), 1], [birds(12, 9, 60, 2200), .2]), .11),
  desert: () => level(mix([breeze(12, 61, 330, .7), 1], [shape(tones(12, [[4650, 1], [4705, .8]]), t => Math.max(0, Math.sin(TAU * t * 14)) * .5 * (1 + Math.sin(TAU * t / 6))), .03]), .11),
  alpine: () => level(mix([breeze(12, 62, 520, .8), 1], [shape(bed(12, 63, ['band', 1100, 9]), t => Math.max(0, sway12(t + 4))), 1.2]), .12),
  city: () => level(mix([bed(12, 64, ['low', 240]), 1.3], [breeze(12, 65, 640, .7), .35], [tones(12, [[100, .4], [200, .15]]), .05]), .11),
  neon: () => level(mix([bed(12, 66, ['low', 200]), 1], [tones(12, [[100, 1], [150, .4], [200, .7], [300, .3]]), .09], [breeze(12, 67, 900, .5), .2]), .11),
  space: () => level(mix([bed(12, 68, ['low', 160]), 1.3], [tones(12, [[55, 1], [82.5, .6], [110.2, .4]]), .13], [bed(12, 69, ['band', 2600, .8]), .06]), .12)
};
const sway12 = sway(12, 77, [2, 3, 5, 7]);
/** Evenly spaced small sounds, each a little different. */
function scatterEven(seconds, count, seed, make) {
  const out = buffer(seconds), random = randomSource(seed);
  for (let n = 0; n < count; n++) { const at = Math.round(n * out.length / count), gain = 1 + .25 * random(); make(random).forEach((v, i) => { out[(at + i) % out.length] += v * gain; }); }
  return out;
}
