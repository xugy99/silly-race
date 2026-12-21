const capacity = 900;
const ticksPerSample = 4;

// The driver publishes immutable snapshots. Retain only the latest 900,
// sampling executed racing ticks independently of the render frame rate.
export function createTelemetryHistory() {
  const samples = new Array(capacity);
  let next = 0, size = 0, lastTick = 0;

  function record(tick, telemetry) {
    if (tick <= lastTick || tick % ticksPerSample !== 0) return false;
    samples[next] = Object.freeze({ tick, time: tick / 120, telemetry });
    next = (next + 1) % capacity;
    size = Math.min(capacity, size + 1);
    lastTick = tick;
    return true;
  }

  function at(index) {
    if (index < 0 || index >= size) return undefined;
    return samples[(next - size + index + capacity) % capacity];
  }

  return {
    record,
    at,
    forEach(visit) {
      for (let i = 0; i < size; i++) visit(at(i), i);
    },
    reset() {
      samples.fill(undefined);
      next = size = lastTick = 0;
    },
    get status() {
      return { size, capacity, first: at(0)??null, last: at(size-1)??null };
    }
  };
}
