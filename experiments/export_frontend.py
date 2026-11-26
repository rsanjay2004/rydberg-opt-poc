"""Export experiment outputs for the website. Nothing is computed for display only.

Usage:
    python -m experiments.export_frontend

Writes:
    frontend/src/data/results.json        summary.json (verbatim) -- imported at build time
    frontend/src/data/fit_robustness.json copy of results/fit_robustness.json
    frontend/src/data/references.json     copy of references.json
    frontend/src/data/parity_cases.json   Python reference values for the TypeScript port test
    frontend/public/data/trajectories_2d.json  per-trial sampled points (2D, primary methods),
                                          fetched lazily by the landscape explorer
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import numpy as np

from . import config
from .signal_model import SCAN_X, controls_to_characteristics, noiseless_trace, true_objective

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "frontend" / "src" / "data"
PUBLIC = ROOT / "frontend" / "public" / "data"


def parity_cases() -> dict:
    rng = np.random.default_rng(2024)
    cases = []
    controls = [np.array(u) for u in ([0.418, 0.486], [0.0, 0.5], [1.0, 1.0], [0.25, 0.75])]
    controls += [rng.random(2) for _ in range(6)] + [rng.random(4) for _ in range(8)]
    idx = [0, 50, 95, 100, 105, 150, 200]
    for u in controls:
        for ns in (1.0, 3.0):
            ch = controls_to_characteristics(u, noise_scale=ns)
            y = noiseless_trace(ch)
            cases.append(
                {
                    "controls": u.tolist(),
                    "noise_scale": ns,
                    "characteristics": ch.to_dict(),
                    "true_J": true_objective(ch),
                    "trace_index": idx,
                    "trace_x": SCAN_X[idx].tolist(),
                    "trace_y": y[idx].tolist(),
                }
            )
    return {"scan": {"x_min": float(SCAN_X[0]), "x_max": float(SCAN_X[-1]), "n": int(SCAN_X.size)}, "cases": cases}


def trajectories(raw: dict) -> dict:
    out = {}
    for scen in ("2d_main", "2d_high_noise"):
        j_star = raw["meta"]["optima"][scen]["J_star"]
        prim = [k for k, _, _, role in config.SCENARIOS[scen]["methods"] if role == "primary"]
        out[scen] = {}
        for k in prim:
            rs = sorted((r for r in raw["runs"] if r["scenario"] == scen and r["method"] == k), key=lambda r: r["trial"])
            out[scen][k] = [
                {
                    "u": np.round(r["controls"], 4).tolist(),
                    "obs": np.round(np.array(r["observed"]) / j_star, 4).tolist(),
                    "tru": np.round(np.array(r["true"]) / j_star, 4).tolist(),
                    "pick": r["pick_index"],
                }
                for r in rs
            ]
    return out


def main() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / "results" / "summary.json", DATA / "results.json")
    shutil.copy(ROOT / "results" / "fit_robustness.json", DATA / "fit_robustness.json")
    shutil.copy(ROOT / "references.json", DATA / "references.json")
    with open(DATA / "parity_cases.json", "w") as f:
        json.dump(parity_cases(), f)
    with open(ROOT / "results" / "raw_runs.json") as f:
        raw = json.load(f)
    summary = json.load(open(ROOT / "results" / "summary.json"))
    traj = {
        "landscape": {s: summary["scenarios"][s]["landscape"] for s in ("2d_main", "2d_high_noise")},
        "u_star": {s: summary["scenarios"][s]["u_star"] for s in ("2d_main", "2d_high_noise")},
        "trials": trajectories(raw),
    }
    with open(PUBLIC / "trajectories_2d.json", "w") as f:
        json.dump(traj, f, separators=(",", ":"))
    print("exported frontend data")


if __name__ == "__main__":
    main()
