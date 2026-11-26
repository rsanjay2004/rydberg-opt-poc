"""Space-filling, non-adaptive designs: Latin hypercube sampling and scrambled Sobol.

Like grid and random search, both designs fix every point in advance and never
look at the scores. They differ in how evenly they cover the box:

* Latin hypercube (LHS): each control's range is split into n equal strata, and
  every stratum is hit exactly once. Each control's one-dimensional projection
  is therefore perfectly stratified (n distinct, evenly spread values), unlike a
  grid, which repeats k values. It works for any n, including n = 49. The rows are
  evaluated in the order generated, which is a random permutation. A prefix of an
  LHS design is NOT itself a Latin hypercube, so the early part of its
  convergence curve behaves like random sampling.

* Scrambled Sobol: a low-discrepancy sequence. Every prefix is evenly spread, so
  it is evaluated in sequence order. Its balance properties are exact only when n
  is a power of two (32, 64, ...). At n = 49 we take the first 49 points, which
  is slightly less balanced than 32 or 64 would be. This is documented, not
  hidden.

Both use the method RNG, so they are reproducible per trial.
"""

from __future__ import annotations

import warnings

import numpy as np
from scipy.stats import qmc


def run_lhs(evaluator, rng: np.random.Generator) -> dict:
    n = evaluator.remaining
    pts = qmc.LatinHypercube(d=evaluator.dim, rng=rng).random(n)
    for u in pts:
        evaluator(u)
    return {"design": "latin_hypercube", "n": int(n)}


def run_sobol(evaluator, rng: np.random.Generator) -> dict:
    n = evaluator.remaining
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)  # "balance properties ... power of 2"
        pts = qmc.Sobol(d=evaluator.dim, scramble=True, rng=rng).random(n)
    for u in pts:
        evaluator(u)
    return {"design": "scrambled_sobol", "n": int(n), "power_of_two": bool(n & (n - 1) == 0)}
