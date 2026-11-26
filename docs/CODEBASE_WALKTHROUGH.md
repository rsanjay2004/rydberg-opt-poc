# Guided walkthrough of the codebase

Follow this in order; each step says what to open, what to look for, and something to try.

```
rydberg-opt-poc/
├── experiments/            Python: model, objective, methods, runner, analysis
│   ├── signal_model.py     controls → characteristics → trace; true J
│   ├── objective.py        fit → Ĵ, with safeguards
│   ├── evaluator.py        the ONLY gateway to a score: budget, shared noise, timing
│   ├── methods/            grid_search.py, random_search.py, space_filling.py, bayes_opt.py
│   ├── config.py           scenarios, budget, trials, method list (single source of truth)
│   ├── landscape.py        J* by dense search; landscape-structure statistics
│   ├── run_experiments.py  runs every (scenario, method, trial) in parallel → results/raw_runs.json
│   ├── analysis.py         statistics → results/summary.json
│   ├── fit_robustness.py   checks of the fitting procedure → results/fit_robustness.json
│   ├── make_figures.py     matplotlib figures → results/figures/
│   ├── report.py           Markdown tables → results/RESULTS.md
│   ├── provenance.py       source groups and SHA-256 manifests
│   ├── verify_provenance.py  checks results ↔ source ↔ website data
│   └── export_frontend.py  copies results into frontend/src/data and frontend/public/data
├── tests/                  pytest: model, objective, budget, numerical/statistical validation, provenance
├── results/                generated outputs (committed, so the site and README are reproducible)
├── references.json         verified references (used by the README and the site)
├── frontend/               Next.js static site
│   └── src/
│       ├── lib/signalModel.ts      TypeScript port (explorer only) + parity test
│       ├── lib/data.ts             typed access to the results JSON
│       ├── components/             explorer, landscape, charts, UI primitives
│       ├── sections/               the 8 numbered sections of the page
│       └── site.config.ts          title, author, repository URL
├── docs/PROVENANCE.md      how results are tied to source code
└── README.md
```

## Step 1: set up and run the tests (10 min)

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest -v
```

Read the test names in `tests/`. They are the specification: each one states a property the code must have
(e.g. `test_evaluator_refuses_call_beyond_budget`, `test_pure_noise_rarely_detected_as_peak`).

## Step 2: the model (`signal_model.py`)

- `ModelConstants`: every invented constant in one place.
- `controls_to_characteristics(u, constants, noise_scale)`: the mapping. Note the input validation (shape, range).
- `generate_trace(ch, rng)`: the noise-free trace plus Gaussian noise drawn from the RNG passed in. There is no
  global randomness anywhere in the project.
- `true_objective(ch)`: J without noise. **Only the analysis uses it**; optimisers never do.

*Try:* `python -c "from experiments.signal_model import *; import numpy as np; print(controls_to_characteristics(np.array([0.42,0.49])))"`

## Step 3: the objective (`objective.py`)

Follow `estimate_objective`: initial guess → bounded `curve_fit` → σ̂ → detection gate → width check → Ĵ.
Every early `return` is a safeguard; each one returns a `status` string, so the outcomes can be counted later.

*Try:* set `Z_DETECT = 3`, run `pytest tests/test_objective.py`, then revert.

## Step 4: the evaluator (`evaluator.py`)

This is where fairness is enforced:

- the budget check (`BudgetExceededError`);
- one noise RNG per evaluator, seeded from (scenario, trial), so all methods share the same noise stream;
- `eval_time_s`, which separates measurement time from optimiser overhead;
- `history`, which stores the noise-free J for the analysis only (it is never returned to the optimiser).

## Step 5: the methods (`methods/`)

All have the signature `run(evaluator, rng, **options)`.

- `grid_search.py`: build the lattice, shuffle it, evaluate up to the budget.
- `random_search.py`: four lines.
- `space_filling.py`: `scipy.stats.qmc` LHS and Sobol.
- `bayes_opt.py`: read top to bottom. `make_gp` (kernel) → `_latent_predict` (removes the noise variance) →
  `expected_improvement` → `_propose` (candidates + L-BFGS-B) → `run` (the loop).

*Try:* run one BO trial and print the GP hyperparameters as they evolve:
```python
import numpy as np
from experiments.evaluator import Evaluator
from experiments.methods import run_bayes_opt
ev = Evaluator(dim=2, budget=20, noise_seed=1)
info = run_bayes_opt(ev, np.random.default_rng(0), n_init=5)
for h in info["hyperparameter_trace"]: print(h)
```

## Step 6: configuration and running (`config.py`, `run_experiments.py`)

- `SCENARIOS` lists each scenario's methods as `(key, runner, options, role)`. Role "primary" methods enter
  the corrected statistical family; "sensitivity" and "reference" methods are reported for context.
- **Append new methods at the end of a list.** The method's index is part of its seed, so inserting one in the
  middle would change the seeds, and therefore the results, of every method after it.
- Seeds: `noise_seed`, `method_seed` and `reeval_seed` all derive from `BASE_SEED` through `SeedSequence`.
- `run_one` runs one job, applies the shared selection rule (argmax of observed Ĵ) and re-measures the pick 50
  times.

*Try:* `python -m experiments.run_experiments --trials 2 --out /tmp/smoke` (about 1 minute).

## Step 7: analysis and reporting (`analysis.py`, `report.py`, `make_figures.py`)

- `incumbent_curve`: the noise-free quality of the current best-observed point, after each evaluation.
- `first_reach` vs `fraction_retained_at_end`: kept separate on purpose.
- `paired` + `holm`: Wilcoxon signed-rank on per-trial differences, with the Holm correction within each
  scenario.
- The runtime block projects the overhead share for hypothetical measurement times.

*Try:* `python -m experiments.analysis --raw /tmp/smoke/raw_runs.json --out /tmp/smoke/summary.json`

## Step 8: the robustness study (`fit_robustness.py`)

Five independent checks (A–E, described in the module docstring). Each writes plain numbers to JSON.
Section 5.9 of the website summarises them.

## Step 9: the website (`frontend/`)

- `npm ci && npm test` runs the TypeScript–Python parity test (38 cases) plus a noise-generator test.
- `npm run dev` serves the site at http://localhost:3000.
- `src/sections/*.tsx` hold the page content. Every number is read from `src/lib/data.ts`; search the code for
  a literal result number and you should not find one. The prose describing results is written around those
  values, so **after a rerun, reread Section 6 (Discussion)**: if a conclusion changes direction, the wording
  must change too.
- `components/LandscapeExplorer.tsx` fetches `public/data/trajectories_2d.json` lazily (~440 kB).
- `site.config.ts`: author and repository URL (`NEXT_PUBLIC_REPO_URL` overrides it).
- `src/lib/claims.test.ts` checks every qualitative statement in the Discussion against the results; if a rerun
  changes a conclusion, this test fails until the wording is revised.

## Common modifications

| Goal | Where | Then |
|---|---|---|
| Change the budget | `config.BUDGET` (the 2D grid needs levels² ≤ budget) | full rerun |
| More trials | `config.N_TRIALS` | full rerun |
| New scenario | add to `SCENARIOS` (new key at the end) | full rerun; add a label in `frontend/src/lib/methods.ts` |
| New baseline method | write `run(evaluator, rng)` in `methods/`, register it in `RUNNERS`, append it to the method lists | full rerun; add a style in `make_figures.py` and `frontend/src/lib/methods.ts` |
| Change model constants | `ModelConstants` **and** `frontend/src/lib/signalModel.ts` `K` | rerun; `npm test` must pass |
| Change the detection threshold | `objective.Z_DETECT` | rerun experiments and `fit_robustness` |

After any change, run the whole pipeline: run → analysis → fit_robustness → make_figures → report →
export_frontend → verify_provenance → `npm test && npm run build`. Then reread the README findings and the website discussion
against the new `results/RESULTS.md`. Those two texts are written by hand around the numbers and must be
updated if a conclusion changes.
