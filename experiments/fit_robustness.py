"""Robustness checks for the peak-fitting objective (writes results/fit_robustness.json).

Usage:
    python -m experiments.fit_robustness

Five checks:

A. Outcome rates over the search box: for random control settings, how often the
   fit fails, how often no peak is detected, and how often a fitted parameter ends
   up on a bound. Also the relative error of J_hat for successful fits.

B. Empirical null distribution of the detection statistic Z = A_hat / SE(A_hat)
   on peak-free traces. Two reasons the nominal Gaussian tail (P(Z>5) ~ 3e-7) is
   not trustworthy:
     (i) look-elsewhere effect: the centre x0 and width Gamma are free, so the fit
         searches many candidate locations and shapes for the "best" bump;
     (ii) the amplitude is bounded at A >= 0, so Z is not even approximately
         normal under the null.
   The measured false-detection rate is what matters.

C. Calibration of the covariance-based standard errors. The covariance from
   curve_fit is a linearised (Gauss-Newton) approximation: it assumes the model is
   correct, the noise is Gaussian and constant, and the parameters are away from
   their bounds. We compare the mean reported SE(A_hat) and SE(Gamma_hat) with the
   empirical spread of A_hat and Gamma_hat over repeated noise draws.

D. Detection probability as a function of the true per-sample SNR A/sigma at
   a fixed width.

E. Sensitivity to the initial guess: refit each trace from several perturbed
   starting points and check whether a lower residual is found, i.e. whether
   the default fit stopped in a local minimum.
"""

from __future__ import annotations

import json
import warnings
from pathlib import Path

import numpy as np
from scipy.optimize import OptimizeWarning, curve_fit

from .provenance import manifest
from .objective import GAMMA_MAX, GAMMA_MIN, Z_DETECT, _initial_guess, _model, estimate_objective
from .signal_model import SCAN_X, SignalCharacteristics, controls_to_characteristics, generate_trace, true_objective

SEED = 777


def _fit_full(y, p0):
    lower = [0.0, SCAN_X[0], GAMMA_MIN, -np.inf, -np.inf, -np.inf]
    upper = [np.inf, SCAN_X[-1], GAMMA_MAX, np.inf, np.inf, np.inf]
    p0 = np.clip(np.asarray(p0, float), np.array(lower) + 1e-9, np.array(upper) - 1e-9)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", OptimizeWarning)
        popt, pcov = curve_fit(_model, SCAN_X, y, p0=p0, bounds=(lower, upper), method="trf", maxfev=5000)
    rss = float(np.sum((y - _model(SCAN_X, *popt)) ** 2))
    return popt, pcov, rss


def check_outcomes(rng, n=2000) -> dict:
    out = {}
    for dim in (2, 4):
        statuses, rel_err, at_gmax, at_edge = [], [], 0, 0
        for _ in range(n):
            ch = controls_to_characteristics(rng.random(dim))
            est = estimate_objective(generate_trace(ch, rng))
            statuses.append(est.status)
            if est.width is not None and est.width >= 0.99 * GAMMA_MAX:
                at_gmax += 1
            if est.center is not None and min(abs(est.center - SCAN_X[0]), abs(est.center - SCAN_X[-1])) < 0.05:
                at_edge += 1
            if est.status == "ok" and true_objective(ch) > 0:
                rel_err.append(est.value / true_objective(ch) - 1)
        rel_err = np.array(rel_err)
        out[f"{dim}d"] = {
            "n": n,
            "status_fraction": {s: statuses.count(s) / n for s in sorted(set(statuses))},
            "fraction_width_at_upper_bound": at_gmax / n,
            "fraction_centre_at_scan_edge": at_edge / n,
            "ok_fit_relative_error_of_J": {
                "median": float(np.median(rel_err)),
                "p05": float(np.percentile(rel_err, 5)),
                "p95": float(np.percentile(rel_err, 95)),
                "p99": float(np.percentile(rel_err, 99)),
            },
        }
    return out


def check_null(rng, n=3000) -> dict:
    ch = SignalCharacteristics(amplitude=0.0, width=1.0, center=0.0, b0=0.1, b1=0.004, b2=0.0003, sigma=0.02)
    zs, fails = [], 0
    for _ in range(n):
        est = estimate_objective(generate_trace(ch, rng))
        if est.amplitude_z is None:
            fails += 1
            continue
        zs.append(est.amplitude_z)
    zs = np.array(zs)
    return {
        "n": n,
        "fit_failed": fails,
        "false_detection_rate_at_Z_DETECT": float(np.mean(zs >= Z_DETECT)) if zs.size else None,
        "Z_DETECT": Z_DETECT,
        "z_quantiles": {q: float(np.percentile(zs, float(q))) for q in ("50", "90", "99", "99.9")},
        "fraction_z_ge_3": float(np.mean(zs >= 3)),
        "nominal_gaussian_tail_P(Z>=5)": 2.87e-7,
    }


def check_covariance(rng, n=400) -> dict:
    points = {
        "near_detection_threshold": None,  # A/sigma = 3, built directly below
        "low_signal": [0.20, 0.30],
        "moderate": [0.30, 0.40],
        "near_optimum": [0.42, 0.49],
        "high_drive": [0.90, 0.80],
    }
    out = {}
    for name, u in points.items():
        if u is None:
            ch = SignalCharacteristics(amplitude=0.06, width=1.0, center=0.0, b0=0.1, b1=0.004, b2=0.0003, sigma=0.02)
        else:
            ch = controls_to_characteristics(np.array(u))
        A, G, seA, seG = [], [], [], []
        for _ in range(n):
            y = generate_trace(ch, rng)
            try:
                popt, pcov, _ = _fit_full(y, _initial_guess(SCAN_X, y))
            except (RuntimeError, ValueError):
                continue
            if not np.all(np.isfinite(np.diag(pcov))):
                continue
            A.append(popt[0]); G.append(popt[2])
            seA.append(np.sqrt(pcov[0, 0])); seG.append(np.sqrt(pcov[2, 2]))
        A, G = np.array(A), np.array(G)
        out[name] = {
            "controls": u if u is not None else "direct: A=0.06, Gamma=1.0, sigma=0.02",
            "true_A": ch.amplitude, "true_Gamma": ch.width, "per_sample_snr": ch.amplitude / ch.sigma,
            "n_fits": int(len(A)),
            "A_bias_rel": float(A.mean() / ch.amplitude - 1),
            "Gamma_bias_rel": float(G.mean() / ch.width - 1),
            "SE_A_reported_mean": float(np.mean(seA)), "SD_A_empirical": float(A.std(ddof=1)),
            "SE_ratio_A": float(np.mean(seA) / A.std(ddof=1)),
            "SE_Gamma_reported_mean": float(np.mean(seG)), "SD_Gamma_empirical": float(G.std(ddof=1)),
            "SE_ratio_Gamma": float(np.mean(seG) / G.std(ddof=1)),
        }
    return out


def check_detection_curve(rng, n=300) -> dict:
    snrs = [0.5, 1.0, 1.5, 2.0, 3.0, 4.0]
    sigma, width = 0.02, 1.0
    rows = []
    for snr in snrs:
        ch = SignalCharacteristics(amplitude=snr * sigma, width=width, center=0.0, b0=0.1, b1=0.004, b2=0.0003, sigma=sigma)
        det = [estimate_objective(generate_trace(ch, rng)).status == "ok" for _ in range(n)]
        rows.append({"per_sample_snr": snr, "detection_probability": float(np.mean(det))})
    return {"width": width, "n_per_point": n, "curve": rows}


def _status_from_fit(popt, pcov, y):
    """Apply the same detection rules as estimate_objective to a given fit."""
    from .objective import BOUND_TOL, N_FIT_PARAMS, SIGMA_FLOOR

    resid = y - _model(SCAN_X, *popt)
    sig = max(float(np.sqrt(np.sum(resid**2) / (SCAN_X.size - N_FIT_PARAMS))), SIGMA_FLOOR)
    var = pcov[0, 0]
    if not np.isfinite(var) or var <= 0:
        return "fit_failed", 0.0
    if popt[0] / np.sqrt(var) < Z_DETECT:
        return "not_detected", 0.0
    if popt[2] <= GAMMA_MIN * BOUND_TOL:
        return "width_at_bound", 0.0
    return "ok", popt[0] / (popt[2] * sig)


def check_multistart(rng, n=300, n_starts=6) -> dict:
    improved, j_changes = 0, []
    improved_cases = []
    for _ in range(n):
        ch = controls_to_characteristics(rng.random(2))
        y = generate_trace(ch, rng)
        p0 = _initial_guess(SCAN_X, y)
        try:
            popt0, _, rss0 = _fit_full(y, p0)
        except (RuntimeError, ValueError):
            continue
        best = rss0
        best_p = popt0
        best_cov = None
        for _ in range(n_starts - 1):
            p = list(p0)
            p[0] = abs(p0[0]) * rng.uniform(0.3, 3.0) + 1e-3
            p[1] = rng.uniform(SCAN_X[0] + 1, SCAN_X[-1] - 1)
            p[2] = rng.uniform(2 * GAMMA_MIN, 6.0)
            try:
                pp, _, rss = _fit_full(y, p)
            except (RuntimeError, ValueError):
                continue
            if rss < best:
                best, best_p = rss, pp
                best_cov = _
        if best < rss0 * (1 - 1e-4):
            improved += 1
            j_changes.append(abs(best_p[0] / best_p[2] - popt0[0] / popt0[2]) / max(popt0[0] / popt0[2], 1e-9))
            _, pcov0, _ = _fit_full(y, p0)
            st0, J0 = _status_from_fit(popt0, pcov0, y)
            st1, J1 = _status_from_fit(best_p, best_cov, y) if best_cov is not None else ("unknown", float("nan"))
            improved_cases.append(
                {"true_A_over_sigma": ch.amplitude / ch.sigma, "default_status": st0, "multistart_status": st1,
                 "default_J": float(J0), "multistart_J": float(J1), "true_J": true_objective(ch)}
            )
    return {
        "n": n,
        "n_starts": n_starts,
        "fraction_default_fit_not_best": improved / n,
        "median_rel_change_in_A_over_Gamma_when_improved": float(np.median(j_changes)) if j_changes else 0.0,
        "improved_cases": improved_cases,
        "improved_cases_where_reported_J_changes": int(sum(abs(c["default_J"] - c["multistart_J"]) > 1e-6 for c in improved_cases)),
    }


def main() -> None:
    rng = np.random.default_rng(SEED)
    res = {
        "seed": SEED,
        "provenance": {"robustness_source": manifest("robustness")},
        "A_outcomes_over_box": check_outcomes(rng),
        "B_null_distribution": check_null(rng),
        "C_covariance_calibration": check_covariance(rng),
        "D_detection_curve": check_detection_curve(rng),
        "E_initial_guess_sensitivity": check_multistart(rng),
    }
    Path("results").mkdir(exist_ok=True)
    with open("results/fit_robustness.json", "w") as f:
        json.dump(res, f, indent=1)
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
