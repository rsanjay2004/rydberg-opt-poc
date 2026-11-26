/**
 * Every qualitative statement in the Discussion (src/sections/Discussion.tsx) and
 * the README findings is checked here against the exported results. Numbers are
 * inserted into the page from the JSON automatically, but wording such as
 * "not significant" or "slower at the start" is not; if a rerun changes a
 * conclusion, this test fails and the text must be revised.
 */
import { describe, expect, it } from "vitest";
import { m, robustness, sc } from "./data";

const ALPHA = 0.05;
const holm = (s: string, c: string) => sc(s).comparisons[c].wilcoxon_p_holm as number;
const raw = (s: string, c: string) => sc(s).comparisons[c].wilcoxon_p;
const med = (s: string, k: string) => m(s, k).final_true_norm.median;
const S2 = "2d_main", SH = "2d_high_noise", S4 = "4d_stress";

describe("6.1 2D main", () => {
  it("every primary method has a final median above 0.95 J*", () => {
    for (const k of ["grid", "random", "lhs", "bo_init5"]) expect(med(S2, k)).toBeGreaterThan(0.95);
  });
  it("BO has the highest primary median", () => {
    for (const k of ["grid", "random", "lhs"]) expect(med(S2, "bo_init5")).toBeGreaterThan(med(S2, k));
  });
  it("BO beats grid and random after Holm, but not the Latin hypercube", () => {
    expect(holm(S2, "grid_vs_bo_init5")).toBeLessThan(ALPHA);
    expect(holm(S2, "random_vs_bo_init5")).toBeLessThan(ALPHA);
    expect(holm(S2, "bo_init5_vs_lhs")).toBeGreaterThanOrEqual(ALPHA);
  });
  it("BO was slower to first reach 0.90 J* than grid and LHS", () => {
    const e = (k: string) => m(S2, k).efficiency["0.90"].median_evals_to_first_attainment as number;
    expect(e("bo_init5")).toBeGreaterThan(e("grid"));
    expect(e("bo_init5")).toBeGreaterThan(e("lhs"));
  });
});

describe("6.2 attainment vs retention, winner's curse, selection rule", () => {
  it("grid and random lose the 0.95 threshold more often than BO", () => {
    const lost = (s: string, k: string) => m(s, k).efficiency["0.95"].fraction_attained_then_lost;
    expect(lost(S2, "grid")).toBeGreaterThan(lost(S2, "bo_init5"));
    expect(lost(SH, "grid")).toBeGreaterThan(lost(SH, "bo_init5"));
    for (const k of ["grid", "random", "bo_init5"]) {
      const e = m(S2, k).efficiency["0.95"];
      expect(e.fraction_retained_at_end).toBeLessThanOrEqual(e.fraction_first_attained);
    }
  });
  it("the J-hat error distribution has a heavier upper than lower tail", () => {
    const r = robustness.A_outcomes_over_box["2d"].ok_fit_relative_error_of_J;
    expect(r.p99).toBeGreaterThan(Math.abs(r.p05));
  });
  it("BO's mean winner's curse is larger than the grid's in 2D main", () => {
    expect(m(S2, "bo_init5").winners_curse_norm.mean).toBeGreaterThan(m(S2, "grid").winners_curse_norm.mean);
  });
  it("posterior-mean selection: example median quoted is lower than argmax", () => {
    const mm = m(SH, "bo_init5");
    expect(mm.bo_posterior_recommendation_true_norm!.median).toBeLessThan(mm.final_true_norm.median);
  });
});

describe("6.3 high noise", () => {
  it("only BO vs random is significant after correction", () => {
    expect(holm(SH, "random_vs_bo_init5")).toBeLessThan(ALPHA);
    expect(holm(SH, "bo_init5_vs_lhs")).toBeGreaterThanOrEqual(ALPHA);
    expect(raw(SH, "bo_init5_vs_lhs")).toBeLessThan(ALPHA);
    expect(holm(SH, "grid_vs_bo_init5")).toBeGreaterThanOrEqual(ALPHA);
    const sig = Object.entries(sc(SH).comparisons).filter(([, c]) => c.family === "primary" && (c.wilcoxon_p_holm as number) < ALPHA);
    expect(sig.map(([k]) => k)).toEqual(["random_vs_bo_init5"]);
  });
  it("the GP's fitted noise fraction is larger than in 2D main", () => {
    expect(m(SH, "bo_init5").bo_final_noise_fraction!.median).toBeGreaterThan(m(S2, "bo_init5").bo_final_noise_fraction!.median);
  });
});

describe("6.4 4D", () => {
  it("BO has the highest median and beats LHS after correction", () => {
    for (const k of ["lhs", "random", "grid_trunc3"]) expect(med(S4, "bo_init10")).toBeGreaterThan(med(S4, k));
    expect(holm(S4, "bo_init10_vs_lhs")).toBeLessThan(ALPHA);
  });
  it("the truncated grid's median equals its ceiling", () => {
    expect(med(S4, "grid_trunc3")).toBeCloseTo(sc(S4).grid_best_possible_norm.grid_trunc3, 6);
  });
  it("LHS vs random is not significant", () => {
    expect(holm(S4, "random_vs_lhs")).toBeGreaterThanOrEqual(ALPHA);
  });
  it("the near-optimal volume is much smaller than in 2D", () => {
    expect(sc(S4).structure["volume_fraction_ge_0.95"]).toBeLessThan(sc(S2).structure["volume_fraction_ge_0.95"] / 5);
  });
});

describe("6.5 initial points", () => {
  it("no scenario shows a significant 5-vs-10 difference", () => {
    for (const s of [S2, SH, S4]) expect(sc(s).comparisons.bo_init5_vs_bo_init10.wilcoxon_p).toBeGreaterThanOrEqual(ALPHA);
  });
});

describe("6.6 runtime", () => {
  it("BO overhead per evaluation exceeds the synthetic measurement time", () => {
    expect(m(S2, "bo_init5").runtime.overhead_per_evaluation_s.median).toBeGreaterThan(
      m(S2, "random").runtime.measurement_time_per_evaluation_s.median,
    );
  });
});
