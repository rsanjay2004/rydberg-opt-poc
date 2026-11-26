"""Signal-quality objective estimated from a single noisy trace.

    J_hat = A_hat / (Gamma_hat * sigma_hat)

Estimation procedure
--------------------
1. Fit y(x) = A * L(x; x0, Gamma) + b0 + b1*x + b2*x^2 by bounded non-linear
   least squares (scipy.optimize.curve_fit, trust-region reflective).
2. A_hat, Gamma_hat: fitted amplitude and FWHM.
3. sigma_hat: residual standard deviation sqrt(RSS / (N - p)), p = 6 parameters.

Motivation
----------
For a peak of height A and FWHM Gamma the steepest slope of a Lorentzian is
|dy/dx|max = (3*sqrt(3)/4) * A / Gamma ~ 1.30 A / Gamma. A small shift of the
peak (or of x) is therefore converted into the largest output change when A/Gamma
is large. Dividing by the noise sigma gives a slope-to-noise ratio: how large that
change is relative to the measurement noise. The constant 1.30 is dropped because
it does not change where the maximum is.

Why not maximise A alone: in the synthetic model, raising the drive raises A but
also broadens the peak and adds noise. Maximising A pushes the drive to its upper
limit, where the peak is wide and noisy and the slope-to-noise ratio is poor.

This is a simplified signal-quality PROXY. It is not a validated sensitivity
measure for any real sensor.

Safeguards against numerical instability
----------------------------------------
* Gamma is bounded below by GAMMA_MIN = 3 sample spacings. A "peak" narrower
  than that is not resolved by the scan; without this bound a noise spike fitted
  as an ultra-narrow peak gives Gamma_hat -> 0 and J_hat -> infinity.
* sigma_hat is floored at SIGMA_FLOOR, so J_hat stays finite even if the residuals
  were (implausibly) almost exactly zero.
* Detection gate: the fitted amplitude must be statistically significant,
  A_hat / SE(A_hat) >= Z_DETECT, with SE taken from the fit covariance. Otherwise
  the trace is treated as "no peak detected" and J_hat = 0.
* A fit that fails to converge, or that has a singular covariance, scores
  J_hat = 0 and is flagged.
* If Gamma_hat sits on the lower bound the peak is unresolved: J_hat = 0, flagged.

These rules introduce a discontinuity (J_hat jumps to 0) that the optimisers have
to cope with. This is a deliberate, documented choice.
"""

from __future__ import annotations

import warnings
from dataclasses import asdict, dataclass

import numpy as np
from scipy.optimize import OptimizeWarning, curve_fit

from .signal_model import DX, SCAN_X, X_MAX, X_MIN

N_FIT_PARAMS = 6
GAMMA_MIN = 3.0 * DX
GAMMA_MAX = X_MAX - X_MIN  # a peak wider than the scan window cannot be characterised
SIGMA_FLOOR = 1e-6
Z_DETECT = 5.0
BOUND_TOL = 1.01  # Gamma_hat within 1 % of GAMMA_MIN counts as "at the bound"


@dataclass
class ObjectiveEstimate:
    value: float  # J_hat (0 if flagged)
    amplitude: float | None
    width: float | None
    center: float | None
    sigma: float | None
    amplitude_z: float | None
    status: str  # "ok", "fit_failed", "not_detected", "width_at_bound"

    def to_dict(self) -> dict:
        return asdict(self)


def _model(x, amp, x0, gamma, b0, b1, b2):
    hw = 0.5 * gamma
    return amp * hw**2 / ((x - x0) ** 2 + hw**2) + b0 + b1 * x + b2 * x**2


def _initial_guess(x: np.ndarray, y: np.ndarray) -> list[float]:
    # Remove a quadratic trend fitted to the outer 30 % of the scan (assumed mostly baseline).
    span = x[-1] - x[0]
    outer = (x < x[0] + 0.15 * span) | (x > x[-1] - 0.15 * span)
    b2, b1, b0 = np.polyfit(x[outer], y[outer], 2)
    resid = y - (b0 + b1 * x + b2 * x**2)
    # Light smoothing so a single noisy sample does not set the centre guess.
    kernel = np.ones(7) / 7.0
    smooth = np.convolve(resid, kernel, mode="same")
    i = int(np.argmax(smooth))
    amp = max(float(smooth[i]), 1e-3)
    # Width guess: count samples above half the smoothed peak height.
    above = np.count_nonzero(smooth > 0.5 * amp)
    gamma = float(np.clip(above * (x[1] - x[0]), 2 * GAMMA_MIN, 0.5 * GAMMA_MAX))
    return [amp, float(x[i]), gamma, float(b0), float(b1), float(b2)]


def estimate_objective(y: np.ndarray, x: np.ndarray = SCAN_X) -> ObjectiveEstimate:
    """Estimate J_hat = A_hat / (Gamma_hat * sigma_hat) from one noisy trace."""
    y = np.asarray(y, dtype=float)
    if y.shape != x.shape:
        raise ValueError("trace and scan axis must have the same shape")
    if not np.all(np.isfinite(y)):
        return ObjectiveEstimate(0.0, None, None, None, None, None, "fit_failed")

    p0 = _initial_guess(x, y)
    lower = [0.0, x[0], GAMMA_MIN, -np.inf, -np.inf, -np.inf]
    upper = [np.inf, x[-1], GAMMA_MAX, np.inf, np.inf, np.inf]
    p0[2] = float(np.clip(p0[2], GAMMA_MIN * 1.001, GAMMA_MAX * 0.999))
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", OptimizeWarning)
            popt, pcov = curve_fit(
                _model, x, y, p0=p0, bounds=(lower, upper), method="trf", maxfev=5000
            )
    except (RuntimeError, ValueError):
        return ObjectiveEstimate(0.0, None, None, None, None, None, "fit_failed")

    amp, x0, gamma, *_ = (float(v) for v in popt)
    resid = y - _model(x, *popt)
    dof = x.size - N_FIT_PARAMS
    sigma_hat = max(float(np.sqrt(np.sum(resid**2) / dof)), SIGMA_FLOOR)

    var_amp = float(pcov[0, 0]) if np.all(np.isfinite(pcov)) else np.inf
    if not np.isfinite(var_amp) or var_amp <= 0.0:
        return ObjectiveEstimate(0.0, amp, gamma, x0, sigma_hat, None, "fit_failed")
    z = amp / np.sqrt(var_amp)

    if z < Z_DETECT:
        return ObjectiveEstimate(0.0, amp, gamma, x0, sigma_hat, float(z), "not_detected")
    if gamma <= GAMMA_MIN * BOUND_TOL:
        return ObjectiveEstimate(0.0, amp, gamma, x0, sigma_hat, float(z), "width_at_bound")

    value = amp / (gamma * sigma_hat)
    return ObjectiveEstimate(float(value), amp, gamma, x0, sigma_hat, float(z), "ok")
