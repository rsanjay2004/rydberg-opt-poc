import numpy as np
import pytest

from experiments.objective import GAMMA_MIN, estimate_objective
from experiments.signal_model import (
    SCAN_X,
    SignalCharacteristics,
    controls_to_characteristics,
    generate_trace,
    noiseless_trace,
    true_objective,
)


def _ch(**kw):
    base = dict(amplitude=0.5, width=1.5, center=0.3, b0=0.1, b1=0.005, b2=0.0005, sigma=0.02)
    base.update(kw)
    return SignalCharacteristics(**base)


def test_recovers_parameters_from_low_noise_trace():
    ch = _ch(sigma=0.002)
    est = estimate_objective(generate_trace(ch, np.random.default_rng(0)))
    assert est.status == "ok"
    assert est.amplitude == pytest.approx(ch.amplitude, rel=0.02)
    assert est.width == pytest.approx(ch.width, rel=0.02)
    assert est.center == pytest.approx(ch.center, abs=0.02)
    assert est.sigma == pytest.approx(ch.sigma, rel=0.15)
    assert est.value == pytest.approx(true_objective(ch), rel=0.15)


def test_estimator_nearly_unbiased_at_typical_operating_point():
    ch = controls_to_characteristics(np.array([0.42, 0.49]))
    rng = np.random.default_rng(3)
    vals = np.array([estimate_objective(generate_trace(ch, rng)).value for _ in range(150)])
    assert vals.mean() == pytest.approx(true_objective(ch), rel=0.05)


def test_pure_noise_rarely_detected_as_peak():
    ch = _ch(amplitude=0.0)
    rng = np.random.default_rng(5)
    ests = [estimate_objective(generate_trace(ch, rng)) for _ in range(200)]
    false_detections = sum(e.status == "ok" for e in ests)
    assert false_detections <= 2  # Z_DETECT = 5 -> false positives should be very rare
    assert all(e.value == 0.0 for e in ests if e.status != "ok")


def test_noise_spike_cannot_produce_huge_score():
    """A single-sample spike must not be fitted as an ultra-narrow, high-J peak."""
    rng = np.random.default_rng(9)
    ch = _ch(amplitude=0.0)
    y = generate_trace(ch, rng)
    y[100] += 0.2  # 10-sigma single-sample spike
    est = estimate_objective(y)
    if est.status == "ok":
        assert est.width >= GAMMA_MIN
        assert np.isfinite(est.value)
    else:
        assert est.value == 0.0


def test_unresolved_peak_narrower_than_floor_is_flagged_or_bounded():
    ch = _ch(width=0.05, amplitude=0.5, sigma=0.01)
    est = estimate_objective(generate_trace(ch, np.random.default_rng(2)))
    assert np.isfinite(est.value)
    if est.width is not None:
        assert est.width >= GAMMA_MIN - 1e-12
    assert est.status in {"width_at_bound", "ok", "not_detected"}


def test_noise_free_trace_gives_finite_value_via_sigma_floor():
    est = estimate_objective(noiseless_trace(_ch()))
    assert np.isfinite(est.value)
    assert est.sigma > 0


def test_non_finite_trace_is_fit_failure():
    y = noiseless_trace(_ch())
    y[10] = np.nan
    est = estimate_objective(y)
    assert est.status == "fit_failed" and est.value == 0.0


def test_shape_mismatch_raises():
    with pytest.raises(ValueError):
        estimate_objective(np.zeros(SCAN_X.size - 1))


def test_score_never_negative():
    rng = np.random.default_rng(11)
    for u in rng.random((60, 2)):
        ch = controls_to_characteristics(u)
        assert estimate_objective(generate_trace(ch, rng)).value >= 0.0
