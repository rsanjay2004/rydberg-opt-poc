import { describe, expect, it } from "vitest";
import parity from "../data/parity_cases.json";
import {
  SCAN,
  controlsToCharacteristics,
  makeRng,
  noiselessTrace,
  scanX,
  trueObjective,
} from "./signalModel";

describe("TypeScript signal model matches the Python reference", () => {
  it("uses the same scan axis", () => {
    expect(SCAN.xMin).toBe(parity.scan.x_min);
    expect(SCAN.xMax).toBe(parity.scan.x_max);
    expect(SCAN.n).toBe(parity.scan.n);
  });

  for (const [i, c] of parity.cases.entries()) {
    it(`case ${i}: controls ${c.controls.map((v) => v.toFixed(3)).join(", ")} (noise x${c.noise_scale})`, () => {
      const ch = controlsToCharacteristics(c.controls, c.noise_scale);
      const ref = c.characteristics;
      for (const key of ["amplitude", "width", "center", "b0", "b1", "b2", "sigma"] as const) {
        expect(ch[key]).toBeCloseTo(ref[key], 12);
      }
      expect(trueObjective(ch)).toBeCloseTo(c.true_J, 9);
      const y = noiselessTrace(ch);
      c.trace_index.forEach((idx, j) => {
        expect(scanX[idx]).toBeCloseTo(c.trace_x[j], 12);
        expect(y[idx]).toBeCloseTo(c.trace_y[j], 12);
      });
    });
  }
});

describe("illustrative noise generator", () => {
  it("is reproducible and has roughly unit variance", () => {
    const a = makeRng(7);
    const b = makeRng(7);
    const xs = Array.from({ length: 20000 }, () => a.normal());
    expect(makeRng(7).normal()).toBe(b.normal());
    const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
    const varr = xs.reduce((s, v) => s + (v - mean) ** 2, 0) / xs.length;
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(varr - 1)).toBeLessThan(0.05);
  });
});
