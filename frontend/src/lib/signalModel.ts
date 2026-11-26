/**
 * TypeScript port of experiments/signal_model.py, used ONLY by the interactive
 * explorer (illustrative). Benchmark results are never computed in the browser.
 *
 * Parity with the Python model is checked by src/lib/signalModel.test.ts against
 * reference values exported from Python (src/data/parity_cases.json).
 */

export const SCAN = { xMin: -10, xMax: 10, n: 201 } as const;

export const scanX: number[] = Array.from(
  { length: SCAN.n },
  (_, i) => SCAN.xMin + (i * (SCAN.xMax - SCAN.xMin)) / (SCAN.n - 1),
);

export interface Characteristics {
  amplitude: number; // A
  width: number; // Gamma (FWHM)
  center: number; // x0
  b0: number;
  b1: number;
  b2: number;
  sigma: number;
}

/** Same constants as ModelConstants in signal_model.py. */
export const K = {
  aMax: 1.0,
  sSat: 0.35,
  cHalf: 0.15,
  gamma0: 0.6,
  sBroad: 0.25,
  cBroad: 0.45,
  sigma0: 0.02,
  sNoise: 0.7,
  alignOpt: 0.62,
  alignWidth: 0.2,
  avgGain: 9.0,
  avgBroad: 2.0,
  baseOffset: 0.1,
  baseSlope: 0.01,
  baseCurv: 0.002,
} as const;

export function controlsToCharacteristics(u: number[], noiseScale = 1): Characteristics {
  if (u.length !== 2 && u.length !== 4) throw new Error("controls must have 2 or 4 entries");
  const v = u.map((x) => Math.min(1, Math.max(0, x)));
  const [s, c] = v;
  let amplitude = K.aMax * (s ** 2 / (s ** 2 + K.sSat ** 2)) * (c / (c + K.cHalf));
  let width = K.gamma0 * Math.sqrt(1 + (s / K.sBroad) ** 2 + (c / K.cBroad) ** 2);
  let sigma = K.sigma0 * Math.sqrt(1 + (s / K.sNoise) ** 2);
  if (v.length === 4) {
    const [, , a, f] = v;
    amplitude *= Math.exp(-0.5 * ((a - K.alignOpt) / K.alignWidth) ** 2);
    sigma /= Math.sqrt(1 + K.avgGain * f);
    width = Math.sqrt(width ** 2 + (K.avgBroad * f) ** 2);
  }
  sigma *= noiseScale;
  return {
    amplitude: Number.isFinite(amplitude) ? amplitude : 0,
    width,
    center: 0,
    b0: K.baseOffset,
    b1: K.baseSlope * s,
    b2: K.baseCurv * s ** 2,
    sigma,
  };
}

export function lorentzian(x: number, center: number, width: number): number {
  const hw = 0.5 * width;
  return (hw * hw) / ((x - center) ** 2 + hw * hw);
}

export function baseline(ch: Characteristics, x: number): number {
  return ch.b0 + ch.b1 * x + ch.b2 * x * x;
}

export function noiselessTrace(ch: Characteristics, xs: number[] = scanX): number[] {
  return xs.map((x) => ch.amplitude * lorentzian(x, ch.center, ch.width) + baseline(ch, x));
}

export function trueObjective(ch: Characteristics): number {
  if (ch.amplitude <= 0) return 0;
  return ch.amplitude / (ch.width * ch.sigma);
}

/** Small seeded PRNG (mulberry32) + Box–Muller, for illustrative noise only. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u1 = uniform();
    while (u1 <= 1e-12) u1 = uniform();
    const u2 = uniform();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  return { uniform, normal };
}

export function noisyTrace(ch: Characteristics, seed: number, xs: number[] = scanX): number[] {
  const rng = makeRng(seed);
  return noiselessTrace(ch, xs).map((y) => y + ch.sigma * rng.normal());
}
