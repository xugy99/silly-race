// Small signal tools. Loops are filtered in a circle, so their end always meets their start.
export const RATE = 48000;
const TAU = Math.PI * 2;

export function randomSource(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
}
export const buffer = seconds => new Float64Array(Math.round(seconds * RATE));
export function noise(length, seed) { const random = randomSource(seed); return Float64Array.from({ length }, random); }
export const mix = (...parts) => parts[0][0].map((_, i) => parts.reduce((sum, [data, gain]) => sum + data[i] * gain, 0));
export const shape = (data, gain) => data.map((v, i) => v * gain(i / RATE, i));

/** Second-order filter: kind is low, high, band or peak. Set loop for a sound that repeats. */
export function filter(data, kind, hz, q = .707, { loop = true, db = 0 } = {}) {
  const w = TAU * Math.min(hz, RATE * .47) / RATE, c = Math.cos(w), s = Math.sin(w) / (2 * q), A = 10 ** (db / 40);
  const [b0, b1, b2, a0, a1, a2] = {
    low: [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + s, -2 * c, 1 - s],
    high: [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + s, -2 * c, 1 - s],
    band: [s, 0, -s, 1 + s, -2 * c, 1 - s],
    peak: [1 + s * A, -2 * c, 1 - s * A, 1 + s / A, -2 * c, 1 - s / A]
  }[kind];
  const out = new Float64Array(data.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  // The first turn only fills the filter's memory.
  for (let turn = loop ? 0 : 1; turn < 2; turn++) for (let i = 0; i < data.length; i++) {
    const x = data[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}
/** A pipe: the sound comes back from its open end, a little duller each time. */
export function pipe(data, seconds, reflection, dullness = .5) {
  const delay = Math.max(1, Math.round(seconds * RATE)), n = data.length, out = Float64Array.from(data); let held = 0;
  for (let turn = 0; turn < 4; turn++) for (let i = 0; i < n; i++) {
    held += (out[((i - delay) % n + n) % n] - held) * (1 - dullness); out[i] = data[i] + reflection * held;
  }
  return out;
}
export const rms = data => Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
export const peak = data => data.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
/** Level by loudness, but never above the given peak. */
export function level(data, target, limit = .95) {
  const mean = data.reduce((sum, v) => sum + v, 0) / data.length, centred = data.map(v => v - mean);
  const gain = Math.min(target / Math.max(1e-9, rms(centred)), limit / Math.max(1e-9, peak(centred))); return centred.map(v => v * gain);
}
export function wavFile(data) {
  const file = Buffer.alloc(44 + data.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + data.length * 2, 4); file.write('WAVEfmt ', 8); file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(RATE, 24); file.writeUInt32LE(RATE * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(data.length * 2, 40);
  data.forEach((v, i) => file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)); return file;
}
