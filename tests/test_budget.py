import numpy as np
import pytest

from experiments.evaluator import BudgetExceededError, Evaluator
from experiments.methods import run_bayes_opt, run_grid_search, run_random_search
from experiments.methods.grid_search import build_grid


def test_evaluator_refuses_call_beyond_budget():
    ev = Evaluator(dim=2, budget=3, noise_seed=0)
    for _ in range(3):
        ev(np.array([0.4, 0.5]))
    with pytest.raises(BudgetExceededError):
        ev(np.array([0.4, 0.5]))
    assert ev.used == 3


def test_evaluator_rejects_bad_budget_and_shape():
    with pytest.raises(ValueError):
        Evaluator(dim=2, budget=0, noise_seed=0)
    ev = Evaluator(dim=2, budget=5, noise_seed=0)
    with pytest.raises(ValueError):
        ev(np.array([0.1, 0.2, 0.3, 0.4]))


def test_common_random_numbers_same_seed_same_observation():
    a = Evaluator(dim=2, budget=2, noise_seed=77)
    b = Evaluator(dim=2, budget=2, noise_seed=77)
    u = np.array([0.4, 0.5])
    assert a(u) == b(u)


@pytest.mark.parametrize("dim,levels,expected", [(2, 7, 49), (4, 3, 49), (4, 2, 16)])
def test_grid_search_respects_budget(dim, levels, expected):
    ev = Evaluator(dim=dim, budget=49, noise_seed=1)
    info = run_grid_search(ev, np.random.default_rng(0), levels=levels)
    assert ev.used == expected <= 49
    assert info["truncated"] == (levels**dim > 49)


def test_truncated_grid_points_lie_on_lattice_without_repeats():
    ev = Evaluator(dim=4, budget=49, noise_seed=1)
    run_grid_search(ev, np.random.default_rng(0), levels=3)
    pts = ev.controls_array()
    lattice = {tuple(p) for p in build_grid(4, 3)}
    assert all(tuple(p) in lattice for p in pts)
    assert len({tuple(p) for p in pts}) == 49


@pytest.mark.parametrize("dim", [2, 4])
def test_random_search_uses_exact_budget(dim):
    ev = Evaluator(dim=dim, budget=49, noise_seed=2)
    run_random_search(ev, np.random.default_rng(0))
    assert ev.used == 49


@pytest.mark.parametrize("n_init", [5, 10])
def test_bayes_opt_uses_exact_budget_including_initial_points(n_init):
    ev = Evaluator(dim=2, budget=15, noise_seed=3)
    info = run_bayes_opt(ev, np.random.default_rng(0), n_init=n_init)
    assert ev.used == 15
    assert len(info["hyperparameter_trace"]) == 15 - n_init


def test_bayes_opt_rejects_n_init_larger_than_budget():
    ev = Evaluator(dim=2, budget=4, noise_seed=3)
    with pytest.raises(ValueError):
        run_bayes_opt(ev, np.random.default_rng(0), n_init=5)


def test_methods_are_reproducible_for_fixed_seeds():
    runs = []
    for _ in range(2):
        ev = Evaluator(dim=2, budget=12, noise_seed=4)
        run_bayes_opt(ev, np.random.default_rng(10), n_init=5)
        runs.append(ev.controls_array())
    np.testing.assert_allclose(runs[0], runs[1])


@pytest.mark.parametrize("runner", ["lhs", "sobol"])
@pytest.mark.parametrize("dim", [2, 4])
def test_space_filling_designs_use_exact_budget_inside_box(runner, dim):
    from experiments.methods import run_lhs, run_sobol

    ev = Evaluator(dim=dim, budget=49, noise_seed=5)
    (run_lhs if runner == "lhs" else run_sobol)(ev, np.random.default_rng(0))
    pts = ev.controls_array()
    assert ev.used == 49
    assert np.all((pts >= 0) & (pts <= 1))


def test_latin_hypercube_is_stratified_in_every_control():
    from experiments.methods import run_lhs

    ev = Evaluator(dim=4, budget=49, noise_seed=5)
    run_lhs(ev, np.random.default_rng(0))
    strata = np.floor(ev.controls_array() * 49).astype(int)
    for j in range(4):
        assert sorted(strata[:, j]) == list(range(49))  # each of the 49 strata hit exactly once
