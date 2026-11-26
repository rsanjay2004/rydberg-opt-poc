"""Grid search.

Builds a Cartesian grid with ``levels`` equally spaced values per control and
evaluates its points in a random order (the order is seeded per trial).

* If levels^d <= budget, every grid point is evaluated and any leftover budget is
  NOT used (a grid cannot place extra points without becoming a different
  design). The 2D main scenario uses 7^2 = 49 = budget exactly.
* If levels^d > budget (4D: 3^4 = 81 > 49), the grid is randomly permuted and
  truncated to the budget. This "truncated grid" visits a random 49 of the 81
  lattice points. It is documented as a compromise: under a 49-evaluation
  budget the only complete equal-resolution 4D grid is 2^4 = 16 points.

``placement``:
  "inclusive" -> levels = linspace(0, 1, k), includes the box edges.
  "centred"   -> levels = (i + 0.5) / k, the cell centres of a k-cell partition.

Why shuffle? The final selected point does not depend on the order, but the
convergence curve (best-so-far vs evaluations) does. A row-by-row sweep would
make grid search look artificially bad (or good) early on, depending on where
the optimum sits. Random order gives a fair, order-independent average curve.
"""

from __future__ import annotations

import itertools

import numpy as np


def grid_levels(levels: int, placement: str) -> np.ndarray:
    if levels < 1:
        raise ValueError("levels must be >= 1")
    if placement == "inclusive":
        return np.linspace(0.0, 1.0, levels) if levels > 1 else np.array([0.5])
    if placement == "centred":
        return (np.arange(levels) + 0.5) / levels
    raise ValueError(f"unknown placement {placement!r}")


def build_grid(dim: int, levels: int, placement: str = "inclusive") -> np.ndarray:
    axis = grid_levels(levels, placement)
    return np.array(list(itertools.product(axis, repeat=dim)), dtype=float)


def run(evaluator, rng: np.random.Generator, levels: int, placement: str = "inclusive") -> dict:
    grid = build_grid(evaluator.dim, levels, placement)
    order = rng.permutation(len(grid))
    n_eval = min(len(grid), evaluator.remaining)
    for idx in order[:n_eval]:
        evaluator(grid[idx])
    return {
        "grid_size": int(len(grid)),
        "levels": int(levels),
        "placement": placement,
        "evaluated": int(n_eval),
        "truncated": bool(len(grid) > n_eval),
    }
