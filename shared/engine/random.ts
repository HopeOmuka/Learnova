/**
 * Deterministic pseudo-random utilities shared by the evaluation, the
 * uncertainty sampler and the term simulation.
 *
 * Every experiment in Learnova is reproducible: the same seed always produces
 * the same run, and "common random numbers" are used where two policies are
 * compared so that the difference between them is not drowned by noise.
 */

/** Small, fast seeded PRNG (Mulberry32). Returns uniform values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Final avalanche step of a 32-bit integer hash. */
function mix32(value: number): number {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x21f0aaad);
  h ^= h >>> 15;
  h = Math.imul(h, 0xd35a2d97);
  h ^= h >>> 15;
  return h >>> 0;
}

/**
 * Stateless uniform value derived from a seed and integer coordinates.
 *
 * This is what makes paired policy comparisons fair: the k-th decision on day
 * d of student s uses the same random draw for every policy, so a difference
 * in outcomes comes from the policy, not from a different lucky stream.
 */
export function hashUniform(seed: number, ...coords: number[]): number {
  let h = seed >>> 0;
  for (const coord of coords) {
    h = mix32((h + Math.imul(coord | 0, 0x9e3779b1)) >>> 0);
  }
  return h / 4294967296;
}

/** One standard normal draw (Box-Muller). */
export function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Log-normal multiplier with median 1 and shape `sigma`. */
export function lognormal(rng: () => number, sigma: number): number {
  return Math.exp(sigma * gaussian(rng));
}

/** Linear-interpolation percentile over an ascending sorted array (0-1). */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  if (sorted.length === 1) return sorted[0];
  const rank = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  const fraction = rank - lower;
  return sorted[lower] * (1 - fraction) + sorted[upper] * fraction;
}
