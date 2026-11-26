"""Numerical and methodological validation of the pipeline.

Covers what the original unit tests did not: GP posterior and Expected
Improvement against independent computations, unbiasedness of the noise
estimate, the information boundary between optimisers and the ground truth,
Sobol balance, fresh-noise re-evaluation, and the statistics in analysis.py.
"""

import warnings

import numpy as np
import pytest
from scipy.stats import wilcoxon

from experiments import config
from experiments.analysis import boot_ci, first_reach, holm, incumbent_curve, paired
from experiments.evaluator import Evaluator
from experiments.methods import run_bayes_opt, run_grid_search, run_lhs, run_random_search, run_sobol
from experiments.methods.bayes_opt import _latent_predict, expected_improvement, make_gp
from experiments.objective import estimate_objective
from experiments.run_experiments import method_seed, noise_seed, reeval_seed, reevaluate, run_one
from experiments.signal_model import SignalCharacteristics, controls_to_characteristics, generate_trace


# --------------------------------------------------------------------------- fitting
def test_noise_estimate_is_unbiased_for_variance():
    """sigma_hat^2 = RSS/(N-6) should be unbiased for sigma^2 when the model is correct."""
    ch = controls_to_characteristics(np.array([0.42, 0.49]))
    rng = np.random.default_rng(21)
    s2 = np.array([estimate_objective(generate_trace(ch, rng)).sigma ** 2 for _ in range(300)])
    assert s2.mean() == pytest.approx(ch.sigma**2, rel=0.02)


def test_objective_finite_and_nonnegative_across_extreme_settings():
    rng = np.random.default_rng(3)
    corners = [np.array(c, float) for c in ([0, 0], [1, 1], [0, 1], [1, 0], [1e-3, 1e-3])]
    for u in corners + list(rng.random((150, 2))) + list(rng.random((150, 4))):
        for ns in (1.0, 3.0):
            v = estimate_objective(generate_trace(controls_to_characteristics(u, noise_scale=ns), rng)).value
            assert np.isfinite(v) and v >= 0.0


# --------------------------------------------------------------------------- GP and EI
def test_latent_posterior_matches_manual_gp_algebra():
    rng = np.random.default_rng(0)
    X = rng.random((15, 2))
    y = np.sin(3 * X[:, 0]) + X[:, 1] ** 2 + 0.05 * rng.normal(size=15)
    gp = make_gp(2, 0)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        gp.fit(X, y)
    Xs = rng.random((6, 2))
    mu, sd = _latent_predict(gp, Xs)
    kf, noise = gp.kernel_.k1, gp.kernel_.k2.noise_level
    ym, ys = gp._y_train_mean, gp._y_train_std
    K = kf(X) + noise * np.eye(len(X))
    Ks = kf(Xs, X)
    mu_m = Ks @ np.linalg.solve(K, (y - ym) / ys) * ys + ym
    var_m = (np.diag(kf(Xs)) - np.einsum("ij,ji->i", Ks, np.linalg.solve(K, Ks.T))) * ys**2
    np.testing.assert_allclose(mu, mu_m, atol=1e-7)
    np.testing.assert_allclose(sd, np.sqrt(var_m), atol=1e-7)  # noise variance excluded


@pytest.mark.parametrize("mu,sd,best,xi", [(0.2, 0.5, 0.4, 0.01), (1.0, 0.1, 0.5, 0.0), (-1.0, 2.0, 0.0, 0.1)])
def test_expected_improvement_matches_monte_carlo(mu, sd, best, xi):
    z = np.random.default_rng(1).normal(mu, sd, 1_000_000)
    mc = np.maximum(z - best - xi, 0).mean()
    assert expected_improvement(np.array([mu]), np.array([sd]), best, xi)[0] == pytest.approx(mc, abs=3e-3)


def test_expected_improvement_properties():
    mu = np.linspace(-1, 1, 21)
    ei_lo = expected_improvement(mu, np.full_like(mu, 0.1), 0.0, 0.0)
    ei_hi = expected_improvement(mu, np.full_like(mu, 0.5), 0.0, 0.0)
    assert np.all(ei_lo >= 0) and np.all(np.diff(ei_lo) > 0)  # increases with predicted mean
    assert np.all(ei_hi >= ei_lo - 1e-12)  # increases with uncertainty
    # zero uncertainty -> improvement is max(mu - best, 0)
    np.testing.assert_allclose(expected_improvement(mu, np.zeros_like(mu), 0.0, 0.0), np.maximum(mu, 0), atol=1e-9)


# --------------------------------------------------------------------------- information boundary
class GuardedEvaluator:
    """Exposes only what an optimiser may legitimately use. Any access to the
    hidden noise-free values (history[].true, true_values, ...) raises."""

    ALLOWED = {"dim", "budget", "used", "remaining", "controls_array", "observed_values"}

    def __init__(self, ev):
        object.__setattr__(self, "_ev", ev)

    def __call__(self, u):
        return self._ev(u)

    def __getattr__(self, name):
        if name not in GuardedEvaluator.ALLOWED:
            raise AttributeError(f"optimiser tried to access '{name}'")
        return getattr(self._ev, name)


@pytest.mark.parametrize(
    "runner,kw",
    [(run_grid_search, {"levels": 7}), (run_random_search, {}), (run_lhs, {}), (run_sobol, {}), (run_bayes_opt, {"n_init": 5})],
)
def test_optimisers_never_access_ground_truth_and_behave_identically(runner, kw):
    budget = 15
    plain = Evaluator(dim=2, budget=budget, noise_seed=9)
    runner(plain, np.random.default_rng(4), **kw)
    inner = Evaluator(dim=2, budget=budget, noise_seed=9)
    runner(GuardedEvaluator(inner), np.random.default_rng(4), **kw)
    np.testing.assert_array_equal(plain.controls_array(), inner.controls_array())


# --------------------------------------------------------------------------- designs
def test_sobol_balance_at_power_of_two():
    ev = Evaluator(dim=4, budget=32, noise_seed=1)
    run_sobol(ev, np.random.default_rng(0))
    strata = np.floor(ev.controls_array() * 32).astype(int)
    for j in range(4):
        assert sorted(strata[:, j]) == list(range(32))


# --------------------------------------------------------------------------- seeds, re-evaluation, runtime
def test_seed_streams_are_distinct_and_shared_correctly():
    for scen in config.SCENARIOS:
        seeds = {noise_seed(scen, 0), reeval_seed(scen, 0), method_seed(scen, 0, 0), method_seed(scen, 0, 1)}
        assert len(seeds) == 4
        assert noise_seed(scen, 0) != noise_seed(scen, 1)


def test_reevaluation_is_reproducible_and_independent_of_search_noise():
    u = np.array([0.42, 0.49])
    a = reevaluate(u, 1.0, 123, 20)
    b = reevaluate(u, 1.0, 123, 20)
    c = reevaluate(u, 1.0, 124, 20)
    np.testing.assert_array_equal(a, b)
    assert not np.array_equal(a, c)


def test_run_one_is_deterministic_and_timing_is_consistent():
    job = ("2d_main", 0, 1)  # random search: fast
    r1, r2 = run_one(job), run_one(job)
    assert r1["controls"] == r2["controls"] and r1["observed"] == r2["observed"]
    assert r1["pick_reeval_mean"] == r2["pick_reeval_mean"]
    assert 0 < r1["eval_time_s"] <= r1["wall_time_s"]
    assert r1["overhead_time_s"] == pytest.approx(r1["wall_time_s"] - r1["eval_time_s"])
    assert r1["pick_observed"] == max(r1["observed"])  # stored at full precision
    assert run_one(("2d_main", 1, 1))["controls"] != r1["controls"]


# --------------------------------------------------------------------------- analysis
def test_incumbent_curve_uses_observed_values_and_pads():
    observed = [1.0, 3.0, 2.0, 5.0]
    true = [0.9, 0.5, 0.8, 0.7]  # lucky reading at index 1 and 3
    np.testing.assert_allclose(incumbent_curve(observed, true, 6), [0.9, 0.5, 0.5, 0.7, 0.7, 0.7])


def test_first_reach_is_one_based_and_none_when_never_reached():
    assert first_reach(np.array([0.1, 0.96, 0.5]), 0.95) == 2
    assert first_reach(np.array([0.1, 0.5]), 0.95) is None


def test_holm_matches_textbook_example():
    np.testing.assert_allclose(holm([0.01, 0.04, 0.03]), [0.03, 0.06, 0.06])
    np.testing.assert_allclose(holm([0.5, 0.001]), [0.5, 0.002])


def test_bootstrap_ci_contains_estimate_and_is_reproducible():
    x = np.random.default_rng(0).normal(size=30)
    lo, hi = boot_ci(x)
    assert lo <= np.median(x) <= hi
    assert boot_ci(x) == [lo, hi]


def test_paired_comparison_counts_and_pvalue():
    a = np.array([0.9, 0.8, 0.95, 0.7, 0.85, 0.9])
    b = np.array([0.8, 0.8, 0.90, 0.75, 0.80, 0.7])
    r = paired(a, b)
    assert (r["wins"], r["ties"], r["losses"]) == (4, 1, 1)
    assert r["wilcoxon_p"] == pytest.approx(wilcoxon(a, b, zero_method="wilcox").pvalue)
    assert r["mean_diff"] == pytest.approx((a - b).mean())
