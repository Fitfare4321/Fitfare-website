/** Repeatable random numbers, so each card keeps the same snow every time it is drawn. */
export function seededRandom(seed: number) {
  let state = (seed + 1) * 0x9e3779b1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth, bumpy curve between 0 and 1. */
export function smoothNoise(random: () => number) {
  const values = Array.from({ length: 64 }, random);
  return (x: number) => {
    const i = Math.floor(x);
    const t = x - i;
    const ease = t * t * (3 - 2 * t);
    const a = values[((i % 64) + 64) % 64];
    const b = values[(((i + 1) % 64) + 64) % 64];
    return a + (b - a) * ease;
  };
}
