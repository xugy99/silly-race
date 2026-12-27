// Engine loops from first principles: every cylinder sends a pressure pulse into its exhaust pipe, the pipes ring at their
// own length, and the intake hisses with every breath. The numbers are chosen by ear and by the engine's layout; they are not recordings.
import { RATE, buffer, filter, level, mix, noise, pipe, randomSource, shape } from './dsp.mjs';

/** fire: firing points in the four-stroke cycle, 0..1, one list per exhaust bank. pipes: seconds there and back. */
const even = (count, offset = 0) => Array.from({ length: count }, (_, i) => i / count + offset);
export const ENGINES = {
  // Flat-plane V8 of a supercar: two banks of four, half a beat apart.
  v8: { layers: [1000, 1800, 2700, 3700, 4800, 6000, 7200, 8400], redline: 8500, banks: [even(4), even(4, 1 / 8)], pipes: [.0041, .0046], muffler: 4600, body: [[165, 1.1, 6], [420, 1.3, 5], [1150, 1.3, 9], [2300, .9, 13]], uneven: .05, pulse: .0008, breath: .16, valves: .05, rasp: .5 },
  // Small road engine behind two silencers.
  road: { layers: [750, 1300, 2000, 2800, 3700, 4700, 5700, 6500], redline: 6500, banks: [even(4)], pipes: [.0128], muffler: 1050, body: [[88, 1.2, 8], [210, 1.2, 5], [540, 1.2, 8], [1300, 1, 7]], uneven: .04, pulse: .0019, breath: .12, valves: .09, rasp: .12 },
  // Turbo four with a nearly open exhaust and hard internals.
  rally: { layers: [1250, 1900, 2700, 3600, 4500, 5400, 6300, 7400], redline: 7500, banks: [even(4)], pipes: [.0079], muffler: 4200, body: [[120, 1.1, 6], [255, 1.2, 4], [780, 1.1, 10], [1750, .8, 16]], uneven: .13, pulse: .0009, breath: .3, valves: .16, rasp: .75 },
  // High-revving two-stroke twin: one bang per turn of the crank from each cylinder.
  kart: { layers: [1800, 3200, 4800, 6500, 8300, 10200, 12200, 14200], redline: 14500, banks: [[...even(2), ...even(2, 1 / 4)]], pipes: [.0032], muffler: 5200, body: [[310, 1.3, 9], [860, 1.6, 9], [2100, 1.8, 8], [3900, 1.4, 5]], uneven: .07, pulse: .0007, breath: .14, valves: .04, rasp: .85 }
};

/** One loop of whole engine cycles. The native speed is exact for its rounded length, so the pitch is right. */
export function engineLoop(e, rpm, load) {
  const cycles = Math.max(8, Math.round(.9 * rpm / 120)), length = Math.round(cycles * 120 / rpm * RATE), nativeRpm = cycles * 120 * RATE / length;
  const seconds = length / RATE, cycle = seconds / cycles, random = randomSource(Math.round(rpm * 7 + load * 100)), air = noise(length, Math.round(rpm + load * 991));
  const sides = e.banks.map((points, bank) => {
    const flow = buffer(seconds), sizes = points.map(() => 1 + e.uneven * random()), shifts = points.map(() => e.uneven * .01 * random());
    for (let c = 0; c < cycles; c++) points.forEach((point, i) => {
      // No two bangs are the same, most of all with a closed throttle.
      const at = (c + point + shifts[i] + .0012 * random()) * cycle * RATE, size = sizes[i] * (1 + (.05 + .16 * (1 - load)) * random()), width = e.pulse * (1.5 - .5 * load) * RATE, reach = Math.ceil(width * 9);
      for (let j = 0; j < reach; j++) {
        const t = (j + 1 - at % 1) / width, k = (Math.floor(at) + j) % length;
        flow[k] += size * (t * Math.exp(1 - t) + e.rasp * (.25 + load) * .5 * air[k] * Math.exp(-t * .8));
      }
    });
    return pipe(flow, e.pipes[bank], -.62, .35);
  });
  let exhaust = sides.length > 1 ? mix([sides[0], .8], [sides[1], .8]) : sides[0];
  for (const [hz, q, db] of e.body) exhaust = filter(exhaust, 'peak', hz, q, { db });
  exhaust = level(filter(filter(exhaust, 'low', e.muffler * (.55 + .45 * load)), 'high', 45), 1, 9);
  const beats = e.banks.flat().length, beat = i => .5 + .5 * Math.cos(2 * Math.PI * (i / length * cycles * beats % 1));
  const intake = level(shape(filter(filter(air, 'band', 620 + rpm * .05, .8), 'low', 4200), (_, i) => .35 + beat(i)), e.breath * (.25 + .75 * load), 9);
  const ticks = level(shape(filter(air, 'band', 3600, 1.4), (_, i) => beat(i + length / cycles / beats * .4) ** 6), e.valves, 9);
  const samples = level(mix([exhaust, 1], [intake, 1], [ticks, 1]), .24, .92), revs = rpm / e.redline;
  return { samples, nativeRpm, gain: (.42 + .5 * revs) * (.3 + .7 * load) };
}
