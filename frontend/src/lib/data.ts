/**
 * Typed access to the exported experiment results (src/data/*.json).
 * These files are written by `python -m experiments.export_frontend`; the site
 * only reads and formats them.
 */
import resultsJson from "@/data/results.json";
import robustnessJson from "@/data/fit_robustness.json";
import referencesJson from "@/data/references.json";

export interface Describe {
  median: number;
  q25: number;
  q75: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  median_ci95: [number, number];
  mean_ci95: [number, number];
  values?: number[];
}

export interface Efficiency {
  fraction_first_attained: number;
  median_evals_to_first_attainment: number | null;
  fraction_retained_at_end: number;
  fraction_attained_then_lost: number;
  per_trial: (number | null)[];
}

export interface MethodResult {
  label: string;
  role: "primary" | "sensitivity" | "reference";
  n_trials: number;
  n_evals: number;
  convergence: {
    evaluation: number[];
    median: number[];
    q25: number[];
    q75: number[];
    best_true_seen_median: number[];
  };
  final_true_norm: Describe;
  final_reeval_norm: Describe;
  final_observed_norm: Describe;
  winners_curse_norm: Describe;
  efficiency: Record<string, Efficiency>;
  runtime: {
    wall_time_s: Describe;
    measurement_time_s: Describe;
    overhead_time_s: Describe;
    overhead_per_evaluation_s: Describe;
    measurement_time_per_evaluation_s: Describe;
    projected_total_time_s: Record<string, number>;
    projected_overhead_share: Record<string, number>;
  };
  evaluation_status_fraction: Record<string, number>;
  bo_posterior_recommendation_true_norm?: Describe;
  bo_final_length_scales_median?: number[];
  bo_final_noise_fraction?: Describe;
}

export interface Comparison {
  median_diff: number;
  mean_diff: number;
  mean_diff_ci95: [number, number];
  wins: number;
  ties: number;
  losses: number;
  wilcoxon_p: number;
  wilcoxon_p_holm?: number;
  family: "primary" | "sensitivity";
}

export interface ScenarioResult {
  dim: number;
  noise_scale: number;
  description: string;
  J_star: number;
  u_star: number[];
  grid_best_possible_norm: Record<string, number>;
  structure: Record<string, number>;
  methods: Record<string, MethodResult>;
  comparisons: Record<string, Comparison>;
}

export interface Results {
  meta: {
    config: {
      base_seed: number;
      n_trials: number;
      budget: number;
      n_reeval: number;
      reach_thresholds: number[];
      method_labels: Record<string, string>;
      selection_rule: string;
    };
    environment: Record<string, string>;
    total_wall_time_s: number;
    workers: number;
    provenance: { experiment_source: { combined_sha256: string; files: Record<string, string> }; captured: string };
  };
  analysis_provenance: { analysis_source: { combined_sha256: string }; input_raw_runs_sha256: string };
  scenarios: Record<string, ScenarioResult>;
}

export const results = resultsJson as unknown as Results;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const robustness = robustnessJson as any;

export interface Reference {
  key: string;
  authors: string;
  title: string;
  venue: string;
  year: number;
  doi: string | null;
  url: string;
  topic: string;
  relevance: string;
  verified_against: string;
}
export const references = referencesJson as unknown as { background: Reference[]; methods: Reference[] };

export const allRefs: Reference[] = [...references.background, ...references.methods];
export const refNumber = (key: string): number => allRefs.findIndex((r) => r.key === key) + 1;

export const sc = (k: string) => results.scenarios[k];
export const m = (scen: string, method: string) => results.scenarios[scen].methods[method];
