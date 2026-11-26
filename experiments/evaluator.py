"""Budget-enforcing evaluator: the ONLY way an optimiser can obtain a score.

Each call:
  controls u -> signal characteristics -> one noisy trace -> J_hat.

The evaluator
* counts calls and raises BudgetExceededError if a method asks for more than its
  budget (so no method can quietly use extra evaluations);
* draws measurement noise from its own RNG stream. Every method gets an
  evaluator built from the same noise seed, so the i-th evaluation of every
  method uses the same noise stream (common random numbers). This removes
  variability between methods that is caused only by noise luck;
* records a history that includes the noise-free J at each point. That value is
  used only for analysis and is never returned to the optimiser.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

import numpy as np

from .objective import estimate_objective
from .signal_model import (
    DEFAULT_CONSTANTS,
    ModelConstants,
    controls_to_characteristics,
    generate_trace,
    true_objective,
)


class BudgetExceededError(RuntimeError):
    """Raised when an optimiser requests more evaluations than allowed."""


@dataclass
class EvaluationRecord:
    index: int
    controls: list[float]
    observed: float  # J_hat, what the optimiser sees
    true: float  # noise-free J, hidden from the optimiser
    status: str


@dataclass
class Evaluator:
    dim: int
    budget: int
    noise_seed: int
    noise_scale: float = 1.0
    constants: ModelConstants = DEFAULT_CONSTANTS
    history: list[EvaluationRecord] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.budget <= 0:
            raise ValueError("budget must be positive")
        self._rng = np.random.default_rng(self.noise_seed)
        self.eval_time_s = 0.0  # time spent "measuring" (trace + fit), excludes optimiser overhead

    @property
    def used(self) -> int:
        return len(self.history)

    @property
    def remaining(self) -> int:
        return self.budget - self.used

    def __call__(self, u) -> float:
        if self.used >= self.budget:
            raise BudgetExceededError(
                f"evaluation budget of {self.budget} exhausted; refusing call {self.used + 1}"
            )
        u = np.asarray(u, dtype=float)
        if u.shape != (self.dim,):
            raise ValueError(f"expected control vector of shape ({self.dim},), got {u.shape}")
        t0 = time.perf_counter()
        ch = controls_to_characteristics(u, self.constants, self.noise_scale)
        est = estimate_objective(generate_trace(ch, self._rng))
        self.eval_time_s += time.perf_counter() - t0
        self.history.append(
            EvaluationRecord(
                index=self.used,
                controls=[float(v) for v in u],
                observed=est.value,
                true=true_objective(ch),
                status=est.status,
            )
        )
        return est.value

    # ---- helpers used by the analysis (not by optimisers) ------------------
    def observed_values(self) -> np.ndarray:
        return np.array([r.observed for r in self.history])

    def true_values(self) -> np.ndarray:
        return np.array([r.true for r in self.history])

    def controls_array(self) -> np.ndarray:
        return np.array([r.controls for r in self.history])
