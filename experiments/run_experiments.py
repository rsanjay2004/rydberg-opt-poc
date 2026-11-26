"""Run every (scenario, method, trial) and write raw results to results/raw_runs.json.

Usage:
    python -m experiments.run_experiments            # full run (30 trials)
    python -m experiments.run_experiments --trials 3 --out results/smoke   # quick check

Seeding (fully deterministic):
    noise_seed(scenario, trial)          -- shared by ALL methods (common random numbers)
    method_seed(scenario, trial, method) -- method-internal randomness (order, samples, GP restarts)
    reeval_seed(scenario, trial)         -- fresh noise for re-scoring final picks, shared by all methods
"""

from __future__ import annotations

import argparse
import json
import sys
import os
import platform
import time
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import numpy as np  # noqa: E402
import scipy  # noqa: E402
import sklearn  # noqa: E402

from . import config  # noqa: E402
from .evaluator import Evaluator  # noqa: E402
from .landscape import find_true_optimum, landscape_structure, true_J  # noqa: E402
from .methods import run_bayes_opt, run_grid_search, run_lhs, run_random_search, run_sobol  # noqa: E402
from .methods.grid_search import build_grid  # noqa: E402
from .objective import estimate_objective  # noqa: E402
from .provenance import compare, manifest  # noqa: E402
from .signal_model import controls_to_characteristics, generate_trace  # noqa: E402

RUNNERS = {
    "grid": run_grid_search,
    "random": run_random_search,
    "lhs": run_lhs,
    "sobol": run_sobol,
    "bo": run_bayes_opt,
}
SCENARIO_IDS = {name: i for i, name in enumerate(config.SCENARIOS)}


def _seed(*keys: int) -> int:
    return int(np.random.SeedSequence([config.BASE_SEED, *keys]).generate_state(1)[0])


def noise_seed(scen: str, trial: int) -> int:
    return _seed(SCENARIO_IDS[scen], trial, 0)


def reeval_seed(scen: str, trial: int) -> int:
    return _seed(SCENARIO_IDS[scen], trial, 1)


def method_seed(scen: str, trial: int, method_idx: int) -> int:
    return _seed(SCENARIO_IDS[scen], trial, 2, method_idx)


def reevaluate(u: np.ndarray, noise_scale: float, seed: int, n: int) -> np.ndarray:
    """Score a fixed control setting on n fresh, independent noisy traces."""
    rng = np.random.default_rng(seed)
    ch = controls_to_characteristics(u, noise_scale=noise_scale)
    return np.array([estimate_objective(generate_trace(ch, rng)).value for _ in range(n)])


def run_one(job: tuple) -> dict:
    scen, trial, m_idx = job
    sc = config.SCENARIOS[scen]
    key, runner, opts, role = sc["methods"][m_idx]
    ev = Evaluator(dim=sc["dim"], budget=config.BUDGET, noise_seed=noise_seed(scen, trial), noise_scale=sc["noise_scale"])
    rng = np.random.default_rng(method_seed(scen, trial, m_idx))
    t0 = time.perf_counter()
    info = RUNNERS[runner](ev, rng, **opts)
    wall = time.perf_counter() - t0

    obs = ev.observed_values()
    pick = int(np.argmax(obs))  # selection rule, identical for all methods: best observed J_hat
    u_pick = ev.controls_array()[pick]
    re = reevaluate(u_pick, sc["noise_scale"], reeval_seed(scen, trial), config.N_REEVAL)
    out = {
        "scenario": scen,
        "method": key,
        "role": role,
        "trial": trial,
        "n_evals": ev.used,
        "wall_time_s": wall,
        "eval_time_s": ev.eval_time_s,
        "overhead_time_s": max(wall - ev.eval_time_s, 0.0),
        "controls": ev.controls_array().tolist(),
        "observed": obs.tolist(),
        "true": ev.true_values().tolist(),
        "status": [r.status for r in ev.history],
        "pick_index": pick,
        "pick_controls": u_pick.tolist(),
        "pick_observed": float(obs[pick]),
        "pick_true": float(ev.true_values()[pick]),
        "pick_reeval_mean": float(re.mean()),
        "pick_reeval_sd": float(re.std(ddof=1)),
    }
    if runner == "bo":
        r = info["posterior_mean_recommendation_index"]
        out["bo_posterior_rec_index"] = r
        out["bo_posterior_rec_true"] = float(ev.true_values()[r])
        out["bo_final_length_scales"] = info["hyperparameter_trace"][-1]["length_scales"]
        out["bo_final_noise_fraction"] = info["hyperparameter_trace"][-1]["noise_fraction"]
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--trials", type=int, default=config.N_TRIALS)
    ap.add_argument("--out", type=Path, default=Path("results"))
    ap.add_argument("--workers", type=int, default=os.cpu_count() or 1)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    # Provenance is captured BEFORE any computation and re-checked at the end.
    prov_start = manifest("experiment")

    optima = {}
    for scen, sc in config.SCENARIOS.items():
        u_star, j_star = find_true_optimum(sc["dim"], sc["noise_scale"])
        grid_best = {}
        for key, runner, opts, _ in sc["methods"]:
            if runner == "grid":
                G = build_grid(sc["dim"], opts["levels"], opts["placement"])
                vals = np.array([true_J(u, sc["noise_scale"]) for u in G])
                grid_best[key] = {"best_true": float(vals.max()), "best_point": G[np.argmax(vals)].tolist()}
        optima[scen] = {
            "u_star": u_star.tolist(),
            "J_star": j_star,
            "grid_best_possible": grid_best,
            "structure": landscape_structure(sc["dim"], sc["noise_scale"], j_star),
        }
        print(f"{scen}: J* = {j_star:.4f} at u* = {np.round(u_star, 4)}")

    jobs = [
        (scen, t, m)
        for scen, sc in config.SCENARIOS.items()
        for t in range(args.trials)
        for m in range(len(sc["methods"]))
    ]
    t0 = time.perf_counter()
    with Pool(args.workers) as pool:
        runs = []
        for i, r in enumerate(pool.imap_unordered(run_one, jobs, chunksize=1)):
            runs.append(r)
            if (i + 1) % 50 == 0:
                print(f"  {i + 1}/{len(jobs)} runs  ({time.perf_counter() - t0:.0f}s)")
    runs.sort(key=lambda r: (r["scenario"], r["method"], r["trial"]))

    prov_end = manifest("experiment")
    changed = compare(prov_start, prov_end)
    if changed:
        print("ERROR: experiment source changed during the run; results not written:", *changed, sep="\n  ")
        sys.exit(1)

    meta = {
        "config": {
            "base_seed": config.BASE_SEED,
            "n_trials": args.trials,
            "budget": config.BUDGET,
            "n_reeval": config.N_REEVAL,
            "reach_thresholds": list(config.REACH_THRESHOLDS),
            "scenarios": config.SCENARIOS,
            "method_labels": config.METHOD_LABELS,
            "selection_rule": "argmax of observed J_hat over the method's own evaluations",
        },
        "optima": optima,
        "environment": {
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "scikit_learn": sklearn.__version__,
            "numpy_bit_generator": "PCG64 (numpy.random.default_rng)",
            "platform": platform.platform(),
        },
        "total_wall_time_s": time.perf_counter() - t0,
        "workers": args.workers,
        "provenance": {
            "experiment_source": prov_start,
            "captured": "at start of run; verified unchanged at end of run",
        },
    }
    with open(args.out / "raw_runs.json", "w") as f:
        json.dump({"meta": meta, "runs": runs}, f)
    print(f"wrote {len(runs)} runs to {args.out / 'raw_runs.json'}")


if __name__ == "__main__":
    main()
