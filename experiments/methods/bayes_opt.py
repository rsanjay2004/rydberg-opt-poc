"""Bayesian optimisation with a Gaussian-process surrogate and Expected Improvement.

Written by hand on top of scikit-learn's GaussianProcessRegressor so every step is
visible.

Loop
----
1. Initial design: ``n_init`` uniform random points (these count towards the budget).
2. Repeat until the budget is used:
   a. Fit a GP to all (u_i, J_hat_i) observed so far. The GP hyperparameters
      (signal variance, one length scale per control, noise variance) are fitted
      by maximising the log marginal likelihood.
   b. Incumbent  mu* = max_i mu(u_i): the highest posterior mean at an
      already-evaluated point. We use the posterior mean rather than the raw best
      J_hat because J_hat is noisy; the raw best is biased upward (winner's curse).
   c. Expected Improvement over mu*:
          EI(u) = (mu(u) - mu* - xi) * Phi(z) + s(u) * phi(z),  z = (mu(u) - mu* - xi) / s(u)
      where mu, s are the posterior mean and standard deviation of the latent J.
      The first term rewards a high predicted value (exploitation); the second
      rewards uncertainty (exploration). xi > 0 adds a little extra exploration.
   d. Maximise EI: score ``n_candidates`` uniform random points, then refine the
      best ``n_refine`` with L-BFGS-B inside [0, 1]^d. Evaluate the winner.

Kernel
------
    k(u, u') = C * Matern_{nu=5/2}(u, u'; l_1..l_d) + noise * delta(u, u')

* Matern 5/2: twice-differentiable sample paths. This is a smoothness assumption
  less strict than the squared-exponential kernel and is a common default in
  BO practice.
* ARD length scales l_j: the GP learns how quickly J changes along each control.
  A large l_j means that control matters little.
* WhiteKernel: lets the GP attribute part of the scatter to measurement noise
  instead of forcing the surface through every noisy point.
* normalize_y=True: J values are standardised before fitting, so the kernel
  hyperparameter bounds are on a unit scale.

Known mismatch: the detection gate in the objective makes J_hat jump to 0 in
low-signal regions. A stationary GP models this jump only approximately.
"""

from __future__ import annotations

import warnings

import numpy as np
from scipy.optimize import minimize
from scipy.stats import norm
from sklearn.exceptions import ConvergenceWarning
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import ConstantKernel, Matern, WhiteKernel


def make_gp(dim: int, seed: int) -> GaussianProcessRegressor:
    kernel = ConstantKernel(1.0, (1e-2, 1e2)) * Matern(
        length_scale=np.full(dim, 0.3), length_scale_bounds=(0.03, 3.0), nu=2.5
    ) + WhiteKernel(noise_level=1e-2, noise_level_bounds=(1e-6, 1.0))
    return GaussianProcessRegressor(
        kernel=kernel, normalize_y=True, n_restarts_optimizer=2, random_state=seed
    )


def expected_improvement(mu: np.ndarray, sd: np.ndarray, best: float, xi: float) -> np.ndarray:
    sd = np.maximum(sd, 1e-12)
    imp = mu - best - xi
    z = imp / sd
    return imp * norm.cdf(z) + sd * norm.pdf(z)


def _latent_predict(gp: GaussianProcessRegressor, X: np.ndarray):
    """Posterior mean and SD of the latent (noise-free) J.

    sklearn's predict() includes the WhiteKernel noise in the returned SD. For EI
    we want uncertainty about the underlying function, so the fitted noise
    variance is subtracted.
    """
    mu, sd = gp.predict(X, return_std=True)
    noise_var = gp.kernel_.k2.noise_level * gp._y_train_std**2
    latent_var = np.maximum(sd**2 - noise_var, 1e-18)
    return mu, np.sqrt(latent_var)


def _propose(gp, rng, dim, best, xi, n_candidates, n_refine) -> np.ndarray:
    cand = rng.uniform(0.0, 1.0, size=(n_candidates, dim))
    mu, sd = _latent_predict(gp, cand)
    ei = expected_improvement(mu, sd, best, xi)
    starts = cand[np.argsort(ei)[-n_refine:]]

    def neg_ei(u):
        m, s = _latent_predict(gp, u.reshape(1, -1))
        return -float(expected_improvement(m, s, best, xi)[0])

    best_u, best_val = starts[-1], -ei.max()
    for u0 in starts:
        res = minimize(neg_ei, u0, method="L-BFGS-B", bounds=[(0.0, 1.0)] * dim)
        if res.success and res.fun < best_val:
            best_u, best_val = res.x, res.fun
    return np.clip(best_u, 0.0, 1.0)


def run(
    evaluator,
    rng: np.random.Generator,
    n_init: int,
    xi: float = 0.01,
    n_candidates: int | None = None,
    n_refine: int = 5,
) -> dict:
    dim = evaluator.dim
    if not 1 <= n_init <= evaluator.budget:
        raise ValueError("n_init must be between 1 and the budget")
    n_candidates = n_candidates or 1000 * dim

    for _ in range(n_init):
        evaluator(rng.uniform(0.0, 1.0, size=dim))

    hyper_trace = []
    gp = None
    while evaluator.remaining > 0:
        X = evaluator.controls_array()
        y = evaluator.observed_values()
        gp = make_gp(dim, seed=int(rng.integers(2**31 - 1)))
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", ConvergenceWarning)
            gp.fit(X, y)
        mu_train, _ = _latent_predict(gp, X)
        best = float(mu_train.max())
        # xi is given in units of the observed-J standard deviation.
        xi_abs = xi * float(np.std(y) if np.std(y) > 0 else 1.0)
        u_next = _propose(gp, rng, dim, best, xi_abs, n_candidates, n_refine)
        hyper_trace.append(
            {
                "n_obs": int(len(y)),
                "length_scales": [float(v) for v in np.atleast_1d(gp.kernel_.k1.k2.length_scale)],
                "noise_fraction": float(gp.kernel_.k2.noise_level),
            }
        )
        evaluator(u_next)

    # Secondary recommendation (reported separately): highest posterior mean
    # among evaluated points, using a GP refitted on all data.
    X = evaluator.controls_array()
    y = evaluator.observed_values()
    gp = make_gp(dim, seed=int(rng.integers(2**31 - 1)))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", ConvergenceWarning)
        gp.fit(X, y)
    mu_train, _ = _latent_predict(gp, X)
    rec = int(np.argmax(mu_train))
    return {
        "n_init": int(n_init),
        "posterior_mean_recommendation_index": rec,
        "hyperparameter_trace": hyper_trace,
    }
