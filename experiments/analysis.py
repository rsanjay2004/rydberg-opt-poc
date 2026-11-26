"""Aggregate raw runs into results/summary.json (the file the frontend reads).

Usage:
    python -m experiments.analysis [--raw results/raw_runs.json] [--out results/summary.json]

All values are normalised by the scenario's true optimum J* (1.0 = optimal).

Metrics
-------
* Incumbent curve: after i evaluations, the noise-free quality J(u_inc)/J* of the
  point the method would currently choose (u_inc = argmax of observed J_hat so
  far). This measures what you would actually get if you stopped at step i.
* Final quality: J(u_pick)/J* at the end of the budget (noise-free), plus the mean
  of N_REEVAL fresh noisy re-measurements at u_pick.
* Winner's curse: (observed J_hat at the pick - mean of fresh re-measurements)/J*.
  A positive value means the pick looked better than it really was.
* First attainment vs final retention (kept separate on purpose):
    - first attainment: the first i at which the incumbent curve reaches 0.90 or
      0.95 J*. Trials that never reach it are censored, i.e. treated as "> budget".
    - final retention: whether the point chosen at the END of the budget is still
      >= the threshold. The incumbent can get worse later: a lucky noisy reading
      at a poorer point can take over as the best observed value.
    - lost: attained at some point but not retained at the end.
* Runtime: wall time = measurement time (trace + fit inside the evaluator) +
  optimiser overhead (everything else: GP fitting, acquisition search, design
  generation). For BO the overhead also includes one final GP refit used only
  for the secondary posterior-mean recommendation. Runs execute in parallel
  worker processes, so timings include some contention. Projections replace the
  synthetic measurement time with a hypothetical per-measurement cost T to show
  when overhead stops mattering.
* Paired comparisons: all methods share the same noise seeds within a trial, so
  final qualities are compared pairwise across trials with the Wilcoxon
  signed-rank test (two-sided). A Holm-Bonferroni correction is applied within
  each scenario.
"""

from __future__ import annotations

import argparse
import itertools
import json
from pathlib import Path

import numpy as np
from scipy.stats import wilcoxon

from .landscape import landscape_2d
from .provenance import file_sha256, manifest

BOOT_N = 10_000
MEASUREMENT_COST_SCENARIOS_S = [0.1, 1.0, 10.0, 60.0]  # hypothetical seconds per physical measurement
BOOT_SEED = 12345


def boot_ci(x: np.ndarray, stat=np.median, n: int = BOOT_N, seed: int = BOOT_SEED) -> list[float]:
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(x), size=(n, len(x)))
    s = stat(x[idx], axis=1)
    return [float(np.percentile(s, 2.5)), float(np.percentile(s, 97.5))]


def describe(x) -> dict:
    x = np.asarray(x, float)
    return {
        "median": float(np.median(x)),
        "q25": float(np.percentile(x, 25)),
        "q75": float(np.percentile(x, 75)),
        "mean": float(x.mean()),
        "sd": float(x.std(ddof=1)) if len(x) > 1 else 0.0,
        "min": float(x.min()),
        "max": float(x.max()),
        "median_ci95": boot_ci(x, np.median),
        "mean_ci95": boot_ci(x, np.mean),
    }


def incumbent_curve(observed: list[float], true: list[float], budget: int) -> np.ndarray:
    obs, tru = np.asarray(observed), np.asarray(true)
    inc = np.array([int(np.argmax(obs[: i + 1])) for i in range(len(obs))])
    curve = tru[inc]
    if len(curve) < budget:  # methods that stop early (e.g. a 16-point grid) stay flat
        curve = np.concatenate([curve, np.full(budget - len(curve), curve[-1])])
    return curve


def first_reach(curve: np.ndarray, thr: float):
    hit = np.nonzero(curve >= thr)[0]
    return int(hit[0] + 1) if hit.size else None


def holm(pvals: list[float]) -> list[float]:
    m = len(pvals)
    order = np.argsort(pvals)
    adj = np.empty(m)
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, (m - rank) * pvals[i])
        adj[i] = min(1.0, running)
    return adj.tolist()


def paired(a: np.ndarray, b: np.ndarray) -> dict:
    d = a - b
    if np.allclose(d, 0):
        p = 1.0
    else:
        p = float(wilcoxon(a, b, zero_method="wilcox", alternative="two-sided").pvalue)
    return {
        "median_diff": float(np.median(d)),
        "mean_diff": float(d.mean()),
        "mean_diff_ci95": boot_ci(d, np.mean),
        "wins": int(np.sum(d > 1e-9)),
        "ties": int(np.sum(np.abs(d) <= 1e-9)),
        "losses": int(np.sum(d < -1e-9)),
        "wilcoxon_p": p,
    }


def summarise(raw: dict, raw_sha256: str | None = None) -> dict:
    meta, runs = raw["meta"], raw["runs"]
    cfg = meta["config"]
    budget = cfg["budget"]
    out = {
        "meta": meta,
        "analysis_provenance": {"analysis_source": manifest("analysis"), "input_raw_runs_sha256": raw_sha256},
        "scenarios": {},
    }

    for scen, sc in cfg["scenarios"].items():
        J_star = meta["optima"][scen]["J_star"]
        s_out = {
            "dim": sc["dim"],
            "noise_scale": sc["noise_scale"],
            "description": sc["description"],
            "J_star": J_star,
            "u_star": meta["optima"][scen]["u_star"],
            "grid_best_possible_norm": {
                k: v["best_true"] / J_star for k, v in meta["optima"][scen]["grid_best_possible"].items()
            },
            "structure": meta["optima"][scen]["structure"],
            "methods": {},
            "comparisons": {},
        }
        finals = {}
        for key, _runner, _opts, role in sc["methods"]:
            rs = sorted((r for r in runs if r["scenario"] == scen and r["method"] == key), key=lambda r: r["trial"])
            if not rs:
                continue
            curves = np.array([incumbent_curve(r["observed"], r["true"], budget) for r in rs]) / J_star
            best_seen = np.array(
                [np.maximum.accumulate(np.pad(r["true"], (0, budget - len(r["true"])), mode="edge")) for r in rs]
            ) / J_star
            pick_true = np.array([r["pick_true"] for r in rs]) / J_star
            pick_obs = np.array([r["pick_observed"] for r in rs]) / J_star
            pick_re = np.array([r["pick_reeval_mean"] for r in rs]) / J_star
            finals[key] = pick_true
            statuses = [s for r in rs for s in r["status"]]
            m = {
                "label": cfg["method_labels"][key],
                "role": role,
                "n_trials": len(rs),
                "n_evals": int(rs[0]["n_evals"]),
                "convergence": {
                    "evaluation": list(range(1, budget + 1)),
                    "median": np.median(curves, 0).tolist(),
                    "q25": np.percentile(curves, 25, 0).tolist(),
                    "q75": np.percentile(curves, 75, 0).tolist(),
                    "best_true_seen_median": np.median(best_seen, 0).tolist(),
                },
                "final_true_norm": {**describe(pick_true), "values": pick_true.tolist()},
                "final_reeval_norm": {**describe(pick_re), "values": pick_re.tolist()},
                "final_observed_norm": {**describe(pick_obs), "values": pick_obs.tolist()},
                "winners_curse_norm": describe(pick_obs - pick_re),
                "efficiency": {},
                "evaluation_status_fraction": {s: statuses.count(s) / len(statuses) for s in sorted(set(statuses))},
            }
            for thr in cfg["reach_thresholds"]:
                hits = [first_reach(c, thr) for c in curves]
                reached = [h for h in hits if h is not None]
                censored = np.array([h if h is not None else np.inf for h in hits], float)
                med = float(np.median(censored))
                final_ok = curves[:, -1] >= thr
                ever = np.array([h is not None for h in hits])
                m["efficiency"][f"{thr:.2f}"] = {
                    "fraction_first_attained": len(reached) / len(hits),
                    "median_evals_to_first_attainment": med if np.isfinite(med) else None,  # None => median trial never reached
                    "fraction_retained_at_end": float(final_ok.mean()),
                    "fraction_attained_then_lost": float(np.mean(ever & ~final_ok)),
                    "per_trial": hits,
                }
            wall = np.array([r["wall_time_s"] for r in rs])
            ev_t = np.array([r["eval_time_s"] for r in rs])
            ovh = np.array([r["overhead_time_s"] for r in rs])
            n_ev = np.array([r["n_evals"] for r in rs])
            m["runtime"] = {
                "wall_time_s": describe(wall),
                "measurement_time_s": describe(ev_t),
                "overhead_time_s": describe(ovh),
                "overhead_per_evaluation_s": describe(ovh / n_ev),
                "measurement_time_per_evaluation_s": describe(ev_t / n_ev),
                "projected_total_time_s": {
                    f"{T:g}": float(np.median(n_ev * T + ovh)) for T in MEASUREMENT_COST_SCENARIOS_S
                },
                "projected_overhead_share": {
                    f"{T:g}": float(np.median(ovh / (n_ev * T + ovh))) for T in MEASUREMENT_COST_SCENARIOS_S
                },
            }
            if "bo_posterior_rec_true" in rs[0]:
                rec = np.array([r["bo_posterior_rec_true"] for r in rs]) / J_star
                m["bo_posterior_recommendation_true_norm"] = {**describe(rec), "values": rec.tolist()}
                ls = np.array([r["bo_final_length_scales"] for r in rs])
                m["bo_final_length_scales_median"] = np.median(ls, 0).tolist()
                m["bo_final_noise_fraction"] = describe([r["bo_final_noise_fraction"] for r in rs])
            if sc["dim"] == 2:
                r0 = rs[0]
                m["example_trial"] = {
                    "trial": r0["trial"],
                    "controls": r0["controls"],
                    "observed_norm": (np.array(r0["observed"]) / J_star).tolist(),
                    "pick_index": r0["pick_index"],
                }
            s_out["methods"][key] = m

        primary = [k for k, _, _, role in sc["methods"] if role == "primary"]
        pairs = list(itertools.combinations(primary, 2))
        comps = {f"{a}_vs_{b}": paired(finals[a], finals[b]) for a, b in pairs}
        adj = holm([c["wilcoxon_p"] for c in comps.values()])
        for c, p in zip(comps.values(), adj):
            c["wilcoxon_p_holm"] = p
        # Sensitivity comparison, reported separately and NOT part of the Holm family.
        if "bo_init5" in finals and "bo_init10" in finals:
            comps["bo_init5_vs_bo_init10"] = {**paired(finals["bo_init5"], finals["bo_init10"]), "family": "sensitivity"}
        for c in comps.values():
            c.setdefault("family", "primary")
        s_out["comparisons"] = comps

        if sc["dim"] == 2:
            land = landscape_2d(sc["noise_scale"], n=81)
            land["J_norm"] = (np.array(land.pop("J")) / J_star).round(5).tolist()
            s_out["landscape"] = land
        out["scenarios"][scen] = s_out
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", type=Path, default=Path("results/raw_runs.json"))
    ap.add_argument("--out", type=Path, default=Path("results/summary.json"))
    args = ap.parse_args()
    with open(args.raw) as f:
        raw = json.load(f)
    summary = summarise(raw, file_sha256(args.raw))
    with open(args.out, "w") as f:
        json.dump(summary, f)
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
