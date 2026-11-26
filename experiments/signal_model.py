"""Generic synthetic signal model.

Two layers are kept strictly separate:

1. Control parameters ``u`` -- what an optimiser is allowed to set. Every
   control lives in [0, 1]. They are abstract "knobs" (e.g. an excitation
   strength), not physical quantities.

2. Signal characteristics -- what those knobs *produce*: peak amplitude A,
   peak width Gamma (FWHM), baseline coefficients and noise level sigma.
   Optimisers never see these directly; they only see a noisy measured trace
   (and a score computed from it).

The mapping between the two layers is INVENTED for this study. It encodes a
generic trade-off that is common in many measurement systems -- driving a
system harder raises the signal but also broadens it and adds noise -- so that
the optimum lies inside the search box rather than at a corner. It is not
derived from atomic physics, and none of its constants are calibrated to any
real instrument.

Measured trace (scan axis x in arbitrary units):

    y(x) = A * L(x; x0, Gamma) + b0 + b1*x + b2*x^2 + eps,   eps ~ N(0, sigma^2)

    L(x; x0, Gamma) = (Gamma/2)^2 / ((x - x0)^2 + (Gamma/2)^2)   (unit-height Lorentzian)
"""

from __future__ import annotations

from dataclasses import asdict, dataclass

import numpy as np

# --------------------------------------------------------------------------
# Scan axis (fixed for every evaluation)
# --------------------------------------------------------------------------
X_MIN, X_MAX, N_POINTS = -10.0, 10.0, 201
SCAN_X = np.linspace(X_MIN, X_MAX, N_POINTS)
DX = float(SCAN_X[1] - SCAN_X[0])


@dataclass(frozen=True)
class SignalCharacteristics:
    """Hidden properties of the signal produced by a control setting."""

    amplitude: float  # A, peak height above baseline (a.u.)
    width: float  # Gamma, full width at half maximum (a.u. of x)
    center: float  # x0, peak centre (a.u. of x)
    b0: float  # baseline offset
    b1: float  # baseline slope
    b2: float  # baseline curvature
    sigma: float  # standard deviation of white Gaussian measurement noise

    def to_dict(self) -> dict:
        return asdict(self)


# --------------------------------------------------------------------------
# Model constants (all invented, documented in README)
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class ModelConstants:
    a_max: float = 1.0  # amplitude ceiling
    s_sat: float = 0.35  # drive at which amplitude reaches half its ceiling
    c_half: float = 0.15  # coupling at which coupling factor reaches 1/2
    gamma0: float = 0.6  # intrinsic (minimum) width
    s_broad: float = 0.25  # drive scale for broadening
    c_broad: float = 0.45  # coupling scale for broadening
    sigma0: float = 0.02  # base noise level (2 % of a_max)
    s_noise: float = 0.7  # drive scale for drive-dependent excess noise
    # 4D-only controls
    align_opt: float = 0.62  # alignment control value giving maximum amplitude
    align_width: float = 0.2  # tolerance of the alignment factor
    avg_gain: float = 9.0  # noise reduction strength of the averaging control
    avg_broad: float = 2.0  # width added by the averaging control at f = 1
    # baseline variation
    base_offset: float = 0.1
    base_slope: float = 0.01  # per unit x, scaled by drive
    base_curv: float = 0.002  # per unit x^2, scaled by drive^2


DEFAULT_CONSTANTS = ModelConstants()

CONTROL_NAMES = {
    2: ["drive", "coupling"],
    4: ["drive", "coupling", "alignment", "averaging"],
}


def controls_to_characteristics(
    u: np.ndarray, constants: ModelConstants = DEFAULT_CONSTANTS, noise_scale: float = 1.0
) -> SignalCharacteristics:
    """Map a control vector u in [0, 1]^d (d = 2 or 4) to signal characteristics.

    d = 2: u = (drive s, coupling c)
    d = 4: u = (drive s, coupling c, alignment a, averaging f)

    ``noise_scale`` multiplies the noise level (used by the high-noise scenario).
    """
    u = np.asarray(u, dtype=float)
    if u.ndim != 1 or u.size not in (2, 4):
        raise ValueError(f"control vector must have 2 or 4 entries, got shape {u.shape}")
    if np.any(u < -1e-12) or np.any(u > 1 + 1e-12):
        raise ValueError(f"controls must lie in [0, 1], got {u}")
    u = np.clip(u, 0.0, 1.0)
    k = constants
    s, c = u[0], u[1]

    # Amplitude: saturates with drive, rises then saturates with coupling.
    amplitude = k.a_max * (s**2 / (s**2 + k.s_sat**2)) * (c / (c + k.c_half))
    # Width: intrinsic width broadened by drive and coupling (non-separable).
    width = k.gamma0 * np.sqrt(1.0 + (s / k.s_broad) ** 2 + (c / k.c_broad) ** 2)
    # Noise: base level plus drive-dependent excess noise.
    sigma = k.sigma0 * np.sqrt(1.0 + (s / k.s_noise) ** 2)

    if u.size == 4:
        a, f = u[2], u[3]
        # Alignment: Gaussian tolerance around an (unknown to the optimiser) best value.
        amplitude *= np.exp(-0.5 * ((a - k.align_opt) / k.align_width) ** 2)
        # Averaging: reduces noise but adds width (quadrature broadening).
        sigma /= np.sqrt(1.0 + k.avg_gain * f)
        width = np.sqrt(width**2 + (k.avg_broad * f) ** 2)

    sigma *= noise_scale
    return SignalCharacteristics(
        amplitude=float(amplitude),
        width=float(width),
        center=0.0,
        b0=k.base_offset,
        b1=k.base_slope * s,
        b2=k.base_curv * s**2,
        sigma=float(sigma),
    )


def lorentzian(x: np.ndarray, center: float, width: float) -> np.ndarray:
    """Unit-height Lorentzian with full width at half maximum ``width``."""
    hw = 0.5 * width
    return hw**2 / ((x - center) ** 2 + hw**2)


def noiseless_trace(ch: SignalCharacteristics, x: np.ndarray = SCAN_X) -> np.ndarray:
    baseline = ch.b0 + ch.b1 * x + ch.b2 * x**2
    return ch.amplitude * lorentzian(x, ch.center, ch.width) + baseline


def generate_trace(
    ch: SignalCharacteristics, rng: np.random.Generator, x: np.ndarray = SCAN_X
) -> np.ndarray:
    """One noisy synthetic measurement."""
    return noiseless_trace(ch, x) + rng.normal(0.0, ch.sigma, size=x.shape)


def true_objective(ch: SignalCharacteristics) -> float:
    """Noise-free value of the signal-quality proxy J = A / (Gamma * sigma).

    Used only for *evaluation* (regret, re-scoring of chosen points). The
    optimisers never call this.
    """
    if ch.amplitude <= 0.0:
        return 0.0
    return ch.amplitude / (ch.width * ch.sigma)
