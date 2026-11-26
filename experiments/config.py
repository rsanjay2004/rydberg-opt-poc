"""Experiment configuration (single source of truth, exported verbatim to results/)."""

BASE_SEED = 20261126
N_TRIALS = 30
BUDGET = 49
N_REEVAL = 50  # fresh-noise re-evaluations of each method's final chosen point
REACH_THRESHOLDS = (0.90, 0.95)  # fractions of the true optimum J* for efficiency analysis

# Methods are appended (never inserted) so existing method indices -- and therefore
# their seeds and results -- stay unchanged when new baselines are added.
# Each method entry: (method_key, runner_name, options, role)
# role = "primary" (main comparison) or "sensitivity"/"reference" (secondary analysis)
SCENARIOS = {
    "2d_main": {
        "dim": 2,
        "noise_scale": 1.0,
        "description": "Primary scenario: 2 controls (drive, coupling), baseline noise level.",
        "methods": [
            ("grid", "grid", {"levels": 7, "placement": "inclusive"}, "primary"),
            ("random", "random", {}, "primary"),
            ("bo_init5", "bo", {"n_init": 5}, "primary"),
            ("bo_init10", "bo", {"n_init": 10}, "sensitivity"),
            ("grid_centred7", "grid", {"levels": 7, "placement": "centred"}, "reference"),
            ("lhs", "lhs", {}, "primary"),
            ("sobol", "sobol", {}, "reference"),
        ],
    },
    "2d_high_noise": {
        "dim": 2,
        "noise_scale": 3.0,
        "description": "Ablation: same 2D landscape with measurement noise tripled.",
        "methods": [
            ("grid", "grid", {"levels": 7, "placement": "inclusive"}, "primary"),
            ("random", "random", {}, "primary"),
            ("bo_init5", "bo", {"n_init": 5}, "primary"),
            ("bo_init10", "bo", {"n_init": 10}, "sensitivity"),
            ("grid_centred7", "grid", {"levels": 7, "placement": "centred"}, "reference"),
            ("lhs", "lhs", {}, "primary"),
            ("sobol", "sobol", {}, "reference"),
        ],
    },
    "4d_stress": {
        "dim": 4,
        "noise_scale": 1.0,
        "description": "A different, more challenging 4-control landscape (drive, coupling, alignment, averaging). Not a controlled test of dimensionality alone: the two extra controls also reshape the landscape.",
        "methods": [
            ("grid_trunc3", "grid", {"levels": 3, "placement": "inclusive"}, "primary"),
            ("grid_centred2", "grid", {"levels": 2, "placement": "centred"}, "reference"),
            ("random", "random", {}, "primary"),
            ("bo_init10", "bo", {"n_init": 10}, "primary"),
            ("bo_init5", "bo", {"n_init": 5}, "sensitivity"),
            ("grid_trunc3_centred", "grid", {"levels": 3, "placement": "centred"}, "reference"),
            ("lhs", "lhs", {}, "primary"),
            ("sobol", "sobol", {}, "reference"),
        ],
    },
}

METHOD_LABELS = {
    "grid": "Grid search (7x7)",
    "grid_trunc3": "Grid search (3^4 lattice, random 49)",
    "grid_centred2": "Grid search (2^4 cell-centred, 16 evals)",
    "grid_centred7": "Grid search (7x7 cell-centred)",
    "grid_trunc3_centred": "Grid search (3^4 cell-centred lattice, random 49)",
    "random": "Random search",
    "lhs": "Latin hypercube (49)",
    "sobol": "Scrambled Sobol (first 49)",
    "bo_init5": "Bayesian optimisation (5 initial)",
    "bo_init10": "Bayesian optimisation (10 initial)",
}
