import numpy as np
import pytest

from experiments.signal_model import (
    DEFAULT_CONSTANTS,
    SCAN_X,
    controls_to_characteristics,
    generate_trace,
    lorentzian,
    noiseless_trace,
    true_objective,
)


def test_lorentzian_peak_and_half_width():
    x = np.array([-1.0, 0.0, 1.0])
    y = lorentzian(x, center=0.0, width=2.0)  # FWHM 2 -> half maximum at +/-1
    assert y[1] == pytest.approx(1.0)
    assert y[0] == pytest.approx(0.5)
    assert y[2] == pytest.approx(0.5)


@pytest.mark.parametrize("bad", [[0.5], [0.5, 0.5, 0.5], [[0.5, 0.5]]])
def test_rejects_wrong_dimension(bad):
    with pytest.raises(ValueError):
        controls_to_characteristics(np.array(bad))


@pytest.mark.parametrize("bad", [[-0.1, 0.5], [0.5, 1.1]])
def test_rejects_out_of_range_controls(bad):
    with pytest.raises(ValueError):
        controls_to_characteristics(np.array(bad))


def test_zero_drive_or_coupling_gives_no_peak():
    assert controls_to_characteristics(np.array([0.0, 0.7])).amplitude == 0.0
    assert controls_to_characteristics(np.array([0.7, 0.0])).amplitude == 0.0
    assert true_objective(controls_to_characteristics(np.array([0.0, 0.7]))) == 0.0


def test_drive_tradeoff_amplitude_width_noise_all_increase():
    lo = controls_to_characteristics(np.array([0.2, 0.5]))
    hi = controls_to_characteristics(np.array([0.9, 0.5]))
    assert hi.amplitude > lo.amplitude
    assert hi.width > lo.width
    assert hi.sigma > lo.sigma


def test_width_never_below_intrinsic():
    rng = np.random.default_rng(0)
    for u in rng.random((200, 4)):
        assert controls_to_characteristics(u).width >= DEFAULT_CONSTANTS.gamma0 - 1e-12


def test_averaging_reduces_noise_and_broadens():
    a = controls_to_characteristics(np.array([0.5, 0.5, 0.6, 0.0]))
    b = controls_to_characteristics(np.array([0.5, 0.5, 0.6, 1.0]))
    assert b.sigma < a.sigma
    assert b.width > a.width


def test_noise_scale_multiplies_sigma_only():
    a = controls_to_characteristics(np.array([0.4, 0.5]))
    b = controls_to_characteristics(np.array([0.4, 0.5]), noise_scale=3.0)
    assert b.sigma == pytest.approx(3.0 * a.sigma)
    assert b.amplitude == a.amplitude and b.width == a.width


def test_optimum_is_interior_not_at_corners():
    g = np.linspace(0, 1, 21)
    J = np.array([[true_objective(controls_to_characteristics(np.array([s, c]))) for c in g] for s in g])
    i, j = np.unravel_index(np.argmax(J), J.shape)
    assert 0 < i < len(g) - 1 and 0 < j < len(g) - 1


def test_trace_is_reproducible_and_noise_has_correct_scale():
    ch = controls_to_characteristics(np.array([0.4, 0.5]))
    t1 = generate_trace(ch, np.random.default_rng(42))
    t2 = generate_trace(ch, np.random.default_rng(42))
    np.testing.assert_array_equal(t1, t2)
    rng = np.random.default_rng(1)
    resid = np.concatenate([generate_trace(ch, rng) - noiseless_trace(ch) for _ in range(200)])
    assert resid.mean() == pytest.approx(0.0, abs=4 * ch.sigma / np.sqrt(resid.size))
    assert resid.std() == pytest.approx(ch.sigma, rel=0.02)


def test_noiseless_trace_peak_height_above_baseline():
    ch = controls_to_characteristics(np.array([0.4, 0.5]))
    y = noiseless_trace(ch)
    i0 = np.argmin(np.abs(SCAN_X - ch.center))
    baseline = ch.b0 + ch.b1 * SCAN_X[i0] + ch.b2 * SCAN_X[i0] ** 2
    assert y[i0] - baseline == pytest.approx(ch.amplitude)
