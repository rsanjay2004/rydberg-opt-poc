/** Number formatting helpers. All displayed results pass through these. */

export const f = (x: number | null | undefined, d = 3): string =>
  x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(d);

export const pct = (x: number | null | undefined, d = 0): string =>
  x === null || x === undefined || !Number.isFinite(x) ? "—" : `${(100 * x).toFixed(d)}%`;

export const pval = (p: number): string => (p < 0.001 ? "< 0.001" : p.toFixed(3));

export const secs = (x: number): string => {
  if (x < 1e-3) return `${(x * 1e6).toFixed(0)} µs`;
  if (x < 1) return `${(x * 1e3).toFixed(1)} ms`;
  if (x < 120) return `${x.toFixed(2)} s`;
  if (x < 7200) return `${(x / 60).toFixed(1)} min`;
  return `${(x / 3600).toFixed(1)} h`;
};

export const ci = (c: [number, number] | number[], d = 3): string => `[${f(c[0], d)}, ${f(c[1], d)}]`;
