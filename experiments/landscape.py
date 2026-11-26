"""Noise-free landscape utilities: the true optimum J* used to normalise results.

J* is found by evaluating the noise-free objective on a dense design, then
polishing the best candidates with L-BFGS-B. This is only possible because the
model is synthetic. In a real experiment J* is unknown.
"""

from __future__ import annotations

import numpy as np
from scipy.optimize import minimize

from .signal_model import controls_to_characteristics, true_objective


def true_J(u, noise_scale: float = 1.0) -> float:
    return true_objective(controls_to_characteristics(np.clip(np.asarray(u, float), 0, 1), noise_scale=noise_scale))


def find_true_optimum(dim: int, noise_scale: float = 1.0, seed: int = 0) -> tuple[np.ndarray, float]:
    rng = np.random.default_rng(seed)
    if dim == 2:
        g = np.linspace(0, 1, 101)
        cand = np.array([[a, b] for a in g for b in g])
    else:
        cand = rng.random((200_000, dim))
    vals = np.array([true_J(u, noise_scale) for u in cand])
    best_u, best_v = cand[np.argmax(vals)], vals.max()
    for u0 in cand[np.argsort(vals)[-10:]]:
        res = minimize(lambda u: -true_J(u, noise_scale), u0, method="L-BFGS-B", bounds=[(0, 1)] * dim)
        if -res.fun > best_v:
            best_u, best_v = res.x, -res.fun
    return np.clip(best_u, 0, 1), float(best_v)


def landscape_2d(noise_scale: float = 1.0, n: int = 101) -> dict:
    g = np.linspace(0, 1, n)
    J = np.array([[true_J([s, c], noise_scale) for s in g] for c in g])  # rows = coupling, cols = drive
    return {"axis": g.tolist(), "J": J.tolist()}


def landscape_structure(dim: int, noise_scale: float, j_star: float, n: int = 100_000, seed: int = 1) -> dict:
    """Describe how hard the landscape is, independently of any optimiser.

    Monte Carlo estimate (uniform samples over the box) of the fraction of the
    search volume whose noise-free J reaches a given fraction of J*. A smaller
    near-optimal volume means a harder target for non-adaptive designs. The 4D
    scenario differs from 2D in BOTH dimension and landscape shape (two extra
    controls with their own trade-offs), and these fractions make that visible.
    """
    rng = np.random.default_rng(seed)
    U = rng.random((n, dim))
    J = np.array([true_J(u, noise_scale) for u in U]) / j_star
    return {
        "n_samples": n,
        "volume_fraction_ge_0.90": float(np.mean(J >= 0.90)),
        "volume_fraction_ge_0.95": float(np.mean(J >= 0.95)),
        "volume_fraction_lt_0.10": float(np.mean(J < 0.10)),
        "median_J_norm": float(np.median(J)),
    }
