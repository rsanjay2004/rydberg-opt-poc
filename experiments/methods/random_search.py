"""Random search: independent uniform samples from the box [0, 1]^d.

Each control is drawn independently from U(0, 1), and the whole budget is used.
The method makes no assumptions about the objective, keeps no memory and adapts
nothing. Its main property (Bergstra & Bengio, 2012) is that, unlike a grid, it
does not waste evaluations on repeated values of controls that turn out not to
matter. Every sample tries a new value of every control.
"""

from __future__ import annotations

import numpy as np


def run(evaluator, rng: np.random.Generator) -> dict:
    while evaluator.remaining > 0:
        evaluator(rng.uniform(0.0, 1.0, size=evaluator.dim))
    return {}
