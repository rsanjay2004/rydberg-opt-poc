"""Optimisation methods. Each exposes ``run(evaluator, rng, **options) -> dict``.

Methods may only obtain scores by calling ``evaluator(u)``; they never see the
noise-free objective. The returned dict holds method-specific diagnostics only.
"""

from .bayes_opt import run as run_bayes_opt
from .grid_search import run as run_grid_search
from .random_search import run as run_random_search
from .space_filling import run_lhs, run_sobol

__all__ = ["run_bayes_opt", "run_grid_search", "run_lhs", "run_random_search", "run_sobol"]
