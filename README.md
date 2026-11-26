# Optimising a Noisy Synthetic Resonance Signal

An independent, small-scale computational proof of concept that compares **grid search, random search,
space-filling designs (Latin hypercube, scrambled Sobol) and Gaussian-process Bayesian optimisation (BO)**
for maximising a signal-quality proxy of a noisy synthetic resonance-like signal under a fixed budget of
49 evaluations.

> **Scope.** The signal is a deliberately simplified, generic abstraction: a Lorentzian peak on a quadratic
> baseline with white Gaussian noise. It exists to study optimisation *methodology*. It is **not** a
> simulation of a Rydberg-atom RF sensor or of electromagnetically induced transparency (EIT). None of its
> constants are calibrated to any instrument, and no result here is a statement about real sensor performance.

Author: Rajkumar Sanjay (Computer Engineering, National University of Singapore). Developed with AI assistance; see [Disclosure](#disclosure-of-ai-assisted-development).

Website source: [`frontend/`](frontend). Results tables: [`results/RESULTS.md`](results/RESULTS.md).

---

## 1. Research question

Given 49 noisy evaluations, how close to the true optimum is the setting each method finally selects? How do
the answers change with (a) three times more measurement noise and (b) a 4-control problem? How often does
noise make a method pick a point that only *looked* good (the winner's curse)? What does BO's adaptivity cost
in computation?

Background reading (each entry in [`references.json`](references.json) records the title, authors, venue, DOI and what it was checked against): Rydberg-atom microwave electrometry
via EIT (Sedlacek et al., *Nat. Phys.* 2012, doi:10.1038/nphys2423); the EIT review by Fleischhauer, Imamoglu &
Marangos (*Rev. Mod. Phys.* 2005, doi:10.1103/RevModPhys.77.633); the review of atom-based RF sensing by Fan
et al. (*J. Phys. B* 2015, doi:10.1088/0953-4075/48/20/202001); and GP-based online optimisation of a
cold-atom experiment by Wigley et al. (*Sci. Rep.* 2016, doi:10.1038/srep25890). These provide context only;
none validates the model or objective used here.

## 2. Mathematical model and assumptions

**Two separate layers.** Optimisers set *control parameters* `u ∈ [0,1]^d`. These determine *hidden
signal characteristics* (A, Γ, b₀, b₁, b₂, σ). The optimiser only sees a noisy trace and the score estimated
from it.

**Measured trace** (201 points, x ∈ [−10, 10], arbitrary units):

```
y(x) = A · (Γ/2)² / ((x − x₀)² + (Γ/2)²) + b₀ + b₁x + b₂x² + ε,   ε ~ N(0, σ²) i.i.d.,  x₀ = 0
```

**Control → characteristic mapping (invented, not physics):**

```
A = s²/(s² + 0.35²) · c/(c + 0.15)
Γ = 0.6 · sqrt(1 + (s/0.25)² + (c/0.45)²)
σ = 0.02 · sqrt(1 + (s/0.7)²)               (× 3 in the high-noise scenario)
b₀ = 0.1, b₁ = 0.01 s, b₂ = 0.002 s²
4D adds: A ×= exp(−½((a − 0.62)/0.2)²);  σ /= sqrt(1 + 9f);  Γ → sqrt(Γ² + (2f)²)
```

Driving harder raises A but broadens the peak and adds noise, so the optimum is inside the box. In 2D it is at
(s, c) ≈ (0.418, 0.486).

**Objective (signal-quality proxy):** `J = A / (Γ σ)`. The steepest slope of a Lorentzian is ≈ 1.30 A/Γ, so J is
proportional to the largest output change per unit shift of the resonance, measured in noise standard
deviations. Maximising A alone would push s, c → 1, where the peak is broad and noisy. **J is a simplified
proxy, not a validated sensor-sensitivity measure.**

**Estimation:** each evaluation fits the 6-parameter model with bounded trust-region least squares
(`scipy.optimize.curve_fit`) and computes `Ĵ = Â/(Γ̂·σ̂)` with σ̂ = sqrt(RSS/(N−6)). Safeguards:

- Γ̂ ≥ 3Δx (an unresolved spike cannot send Ĵ → ∞);
- σ̂ ≥ 10⁻⁶;
- detection gate Â/SE(Â) ≥ 5, otherwise Ĵ = 0;
- failed fits, singular covariances and a width on the lower bound also score 0.

## 3. Implementation

| Component | File |
|---|---|
| Signal model, true J | `experiments/signal_model.py` |
| Fitted objective Ĵ + safeguards | `experiments/objective.py` |
| Budget-enforcing evaluator (common random numbers, timing) | `experiments/evaluator.py` |
| Grid search (inclusive / cell-centred; truncated lattice in 4D) | `experiments/methods/grid_search.py` |
| Random search | `experiments/methods/random_search.py` |
| Latin hypercube, scrambled Sobol | `experiments/methods/space_filling.py` |
| GP-EI Bayesian optimisation (hand-written on scikit-learn) | `experiments/methods/bayes_opt.py` |
| Scenarios, budget, seeds, method list | `experiments/config.py` |
| Run all trials → `results/raw_runs.json` | `experiments/run_experiments.py` |
| Statistics → `results/summary.json` | `experiments/analysis.py` |
| Peak-fit robustness study → `results/fit_robustness.json` | `experiments/fit_robustness.py` |
| Figures → `results/figures/` | `experiments/make_figures.py` |
| Tables → `results/RESULTS.md` | `experiments/report.py` |
| Copy results into the website | `experiments/export_frontend.py` |
| Unit tests | `tests/` |
| Static website (Next.js, TypeScript, Tailwind, Observable Plot, KaTeX) | `frontend/` |

**Fairness rules:**

- Every method gets exactly 49 evaluations through the same evaluator, except the 2⁴ reference grid (16).
- Within each trial, every method draws measurement noise from the same stream (common random numbers).
- Every method uses the same final selection rule: best *observed* Ĵ.
- Each final choice is re-measured on 50 fresh noisy traces, and scored on the noise-free J/J*.
- There are 30 seeded trials per scenario × method.
- The 4D grid baseline is the 3⁴ = 81-point lattice, randomly permuted and cut off at 49. No complete
  equal-resolution 4D grid fits 49 except 2⁴ = 16, which is also reported. Each grid's **ceiling** (its best
  lattice point) is reported, so grid results are not misread.

See [`docs/CODEBASE_WALKTHROUGH.md`](docs/CODEBASE_WALKTHROUGH.md) for a guided tour of the code and
[`docs/PROVENANCE.md`](docs/PROVENANCE.md) for how results are tied to source code.

## 4. Dependencies

Python 3.13 with pinned versions in `requirements.txt` (NumPy 2.5.3, SciPy 1.18.1, scikit-learn 1.9.1,
Matplotlib 3.11.2, pytest 9.1.1). Frontend: Node 22, with exact versions in `frontend/package-lock.json`. No paid
APIs, external AI APIs, authentication or databases.

## 5. Reproduction

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest                                     # Python unit and validation tests
python -m experiments.run_experiments      # ~11 min on 2 cores -> results/raw_runs.json
python -m experiments.analysis             # -> results/summary.json
python -m experiments.fit_robustness       # -> results/fit_robustness.json
python -m experiments.make_figures         # -> results/figures/*.png
python -m experiments.report               # -> results/RESULTS.md
python -m experiments.export_frontend      # copy results into frontend/
python -m experiments.verify_provenance    # results <-> source code <-> website data
cd frontend && npm ci && npm run lint && npm test && npm run build   # static site in frontend/out
```

Quick smoke run: `python -m experiments.run_experiments --trials 2 --out /tmp/smoke`.

**Determinism.**

- All seeds derive from `BASE_SEED = 20261126` via `numpy.random.SeedSequence`. Measurement noise is seeded by
  (scenario, trial) and is shared across methods; each method's own randomness is seeded by
  (scenario, trial, method index).
- New methods are *appended* to `config.py`, so existing seeds never change. Adding the reference and
  space-filling baselines reproduced every earlier run bit-for-bit.
- `results/raw_runs.json` records the library versions, seeds, configuration and a per-file SHA-256 manifest of
  the result-generating source (captured before the run and verified unchanged at the end).
  `results/summary.json` records the analysis-code manifest and the SHA-256 of the raw file it was computed
  from. `python -m experiments.verify_provenance` checks the whole chain (see `docs/PROVENANCE.md`).
- On a different CPU/BLAS or library version, the last digits of GP fits can differ and change BO's proposals.
  Summary statistics should agree closely but not exactly.

**Deploying the website (Vercel).** Import the repository and set the project's Root Directory to `frontend`.
`frontend/vercel.json` sets the framework (Next.js), install command (`npm ci`) and build command
(`npm run build`); `frontend/package.json` pins Node 22.x. The site is a fully static export with precomputed
results (no backend, database or API keys). Optionally set
`NEXT_PUBLIC_REPO_URL=https://github.com/rsanjay2004/rydberg-opt-poc`.

## 6. Findings (all numbers from `results/RESULTS.md`)

Final quality = noise-free J of the selected point / J*, median over 30 trials (IQR in brackets).

| Scenario | Grid | Random | Latin hypercube | BO (primary) |
|---|---|---|---|---|
| 2D main | 0.956 [0.941, 0.969] | 0.956 [0.926, 0.987] | 0.962 [0.938, 0.985] | 0.977 [0.965, 0.989] (n₀=5) |
| 2D, 3× noise | 0.938 [0.921, 0.952] | 0.878 [0.789, 0.947] | 0.905 [0.807, 0.955] | 0.959 [0.906, 0.977] (n₀=5) |
| 4D (different, harder landscape) | 0.809 [0.786, 0.809] (ceiling 0.809) | 0.879 [0.855, 0.928] | 0.915 [0.864, 0.955] | 0.971 [0.961, 0.980] (n₀=10) |

- **2D:** BO beats grid and random search after the Holm correction (p = 0.005, 0.033), but **not** the Latin
  hypercube (Holm p = 0.368). About 15% of the 2D box is within 10% of the optimum, so even coverage is
  almost enough.
- **BO was slower at the start:** the median trial first reached 0.90 J* after 4.5 (grid) and 5.0 (LHS)
  evaluations, versus 9.0 for BO.
- **First attainment ≠ retention:** the grid's choice reached 0.95 J* in 90% of 2D trials but kept it in only
  73% (BO: 90% → 83%). The cause is a heavy upper tail of Ĵ at low signal (99th-percentile relative error
  +63%), so lucky readings at mediocre points win the argmax.
- **High noise:** after correction only BO vs random search is significant (Holm p = 0.002). BO vs LHS: raw
  p = 0.011, Holm 0.057.
- **4D:** a different and more challenging landscape, not a controlled test of dimensionality (two extra
  controls with their own trade-offs; near-optimal volume 0.43% vs 7.0% of the box at 0.95 J*). BO beats
  LHS in 22/30 paired trials (Holm p < 0.001). The grid's result equals its lattice ceiling (0.809).
- **5 vs 10 initial points:** no significant difference in any scenario (p = 0.584, 0.871, 0.135).
  Inconclusive.
- **Runtime** (timings vary by a few to ~20% between runs): BO adds ~98 ms (2D) to ~184 ms (4D) per evaluation
  against ~3.7 ms per synthetic measurement. That overhead would be about 16% of total time at 1 s per real
  measurement and 0.3% at 60 s.

## 7. Limitations (details in the website, Section 7)

- **Signal model:** a single symmetric Lorentzian with a fixed centre, matched exactly by the fit model, and
  i.i.d. Gaussian noise with no drift.
- **Mapping and objective:** the control mapping is invented, and J is a proxy.
- **Detection gate:** Z ≥ 5 is a heuristic, justified only by an empirical null on this model. The fit
  covariance understates the spread of Γ̂ by ~28% at the detection threshold.
- **GP assumptions:** a stationary, smooth (Matérn-5/2) model with constant noise, while the real
  measurement error depends on the signal level and jumps to zero at the gate.
- **Experimental design:** 30 trials; equal cost per evaluation even though averaging would lengthen
  measurements; comparisons at equal evaluation counts, not equal time; a single final-selection rule.
- **Future work:** separate dimension from landscape structure, cost-aware BO, replicated final selection,
  noise-aware acquisition, literature-based lineshapes, validation on real spectra.

## Disclosure of AI-assisted development

This project was initiated and directed by Rajkumar Sanjay. Claude (Anthropic) assisted substantially with the
implementation, documentation and visualisation. ChatGPT (OpenAI) assisted with methodology suggestions,
technical review and release preparation. All reported numbers are produced by the code in this repository.
