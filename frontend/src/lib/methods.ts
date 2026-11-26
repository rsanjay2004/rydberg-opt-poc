/**
 * Visual encoding of methods. Colour = method family (validated for colour-vision
 * deficiency across all pairs); variants within a family differ by dash pattern
 * and marker, so identity never depends on colour alone. Same mapping as
 * experiments/make_figures.py.
 */
export const FAMILY_COLOR = {
  grid: "#9a6fd0",
  random: "#f47230",
  space: "#00a888",
  bo: "#1757ac",
} as const;

export interface MethodStyle {
  family: keyof typeof FAMILY_COLOR;
  color: string;
  dash: string; // SVG stroke-dasharray ("" = solid)
  symbol: string; // Observable Plot symbol name
  short: string;
}

const s = (family: MethodStyle["family"], dash: string, symbol: string, short: string): MethodStyle => ({
  family,
  color: FAMILY_COLOR[family],
  dash,
  symbol,
  short,
});

export const METHOD_STYLE: Record<string, MethodStyle> = {
  grid: s("grid", "", "square", "Grid 7×7"),
  grid_centred7: s("grid", "2,3", "diamond", "Grid 7×7 (centred)"),
  grid_trunc3: s("grid", "", "square", "Grid 3⁴ (49 of 81)"),
  grid_trunc3_centred: s("grid", "2,3", "diamond", "Grid 3⁴ centred (49 of 81)"),
  grid_centred2: s("grid", "1,4", "diamond2", "Grid 2⁴ centred (16)"),
  random: s("random", "6,3", "circle", "Random"),
  lhs: s("space", "", "plus", "Latin hypercube"),
  sobol: s("space", "2,3", "times", "Sobol (first 49)"),
  bo_init5: s("bo", "", "triangle", "BO (5 initial)"),
  bo_init10: s("bo", "8,3,2,3", "triangle2", "BO (10 initial)"),
};

export const SCENARIO_LABEL: Record<string, string> = {
  "2d_main": "2D main (baseline noise)",
  "2d_high_noise": "2D high noise (3× σ)",
  "4d_stress": "4D (different, harder landscape)",
};

export const SCENARIOS = ["2d_main", "2d_high_noise", "4d_stress"] as const;
export type ScenarioKey = (typeof SCENARIOS)[number];
