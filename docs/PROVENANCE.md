# Provenance of the results

This document explains how each results file is tied to the exact source code that produced it, describes a
provenance defect found during release review, and records how the results were regenerated.

## Current design

`experiments/provenance.py` assigns every Python file under `experiments/` to a group. A test
(`tests/test_provenance.py`) fails if any file is left unclassified.

| Group | Files | Recorded in |
|---|---|---|
| experiment | `config.py`, `signal_model.py`, `objective.py`, `evaluator.py`, `landscape.py`, `run_experiments.py`, `methods/*`, `__init__.py` | `results/raw_runs.json` → `meta.provenance.experiment_source` |
| analysis | `analysis.py`, `landscape.py`, `signal_model.py` | `results/summary.json` → `analysis_provenance.analysis_source` |
| robustness | `fit_robustness.py`, `objective.py`, `signal_model.py` | `results/fit_robustness.json` → `provenance.robustness_source` |
| reporting | `make_figures.py`, `report.py`, `export_frontend.py`, `verify_provenance.py` | not recorded (presentation only; these files never change a number) |
| tooling | `provenance.py` | — |

Each manifest stores a SHA-256 per file plus a combined hash over the sorted (path, contents) pairs. The runner
records the experiment manifest **before** any computation, recomputes it at the end, and refuses to write
results if anything changed. `summary.json` also stores the SHA-256 of the exact `raw_runs.json` it was computed
from.

`python -m experiments.verify_provenance` checks:

1. the experiment source against `raw_runs.json`;
2. `summary.json` against the raw file it was computed from;
3. the analysis source against `summary.json`;
4. that `summary.json` regenerates exactly from `raw_runs.json`;
5. the robustness source against `fit_robustness.json`;
6. that the website's data files are byte-identical copies of the results.

## Defect found in the Stage 2 results

`results/raw_runs.json` (Stage 2) recorded `source_sha256 = 5f28c02d…1d32`. That value could not be reproduced
from the source tree.

**Root cause.** The old function `run_experiments.source_hash()` had two problems:

1. It hashed **every** `.py` file under `experiments/`, including scripts that do not affect the raw results
   (`analysis.py`, `make_figures.py`, `report.py`, `export_frontend.py`, `fit_robustness.py`).
2. It was evaluated at the **end** of the run, when the metadata was assembled, not at the start.

During that session, `export_frontend.py`, `report.py` and `fit_robustness.py` were created while the 11-minute
run was in progress. `fit_robustness.py` (20:08:59) and `report.py` (20:10:30) were then edited after
`raw_runs.json` had been written (20:07:05). The recorded hash therefore describes an intermediate state of
those scripts that no longer exists, and the hash of the final tree differs.

**What changed and what did not.** Every result-generating file (the experiment group above) had a modification
time before the run started; only analysis, reporting and robustness scripts changed afterwards. File
timestamps are weak evidence on their own, so the stronger evidence is the regeneration below.

The recorded Stage 2 value was **not** overwritten to make it match. The Stage 2 files remain available in the
Git history (the first commit).

## Regeneration with the final implementation

The complete suite was rerun from a clean commit containing the final implementation: 660 runs, then analysis,
the robustness study, figures, the report and the website export. Recorded provenance:

- Result-generating source: `f4eef2a3d0bd4aa12eae714f92f76321e5e63ec98c040f77e79d2a4294aa1731`
- Analysis source: `6186616d7ea4b3e270b57ae8089e4be80090c79b687ab56493472c49db4083eb`
- `raw_runs.json`: `45ff7608eb8047b2ba7097bab6b7d940663b5390720948c52da2daf2a91993ae`
- Environment: Python 3.13.18, NumPy 2.5.3 (PCG64), SciPy 1.18.1, scikit-learn 1.9.1, Linux x86_64, 2 worker
  processes
- Seeds and configuration: base seed 20261126; 30 trials; budget 49; 50 re-measurements; the full scenario and
  method configuration is stored in `raw_runs.json` → `meta.config`.

`verify_provenance` passes all six checks.

### Comparison with the Stage 2 results

| Quantity | Result |
|---|---|
| Evaluated controls, observed Ĵ, noise-free J (660 runs × 49 evaluations) | identical. Stage 2 stored values rounded to 6 d.p.; the regenerated file stores full precision, and rounding it reproduces Stage 2 exactly |
| Final selected point (`pick_index`), observed value at the pick, fresh re-measurements | identical in all 660 runs |
| All final-quality statistics (median, IQR, mean, CI, min, max), winner's curse, first attainment and retention, paired tests | identical |
| `fit_robustness.json` | identical apart from the new provenance block |
| Wall-clock timings | differ by up to about 20% per configuration (e.g. 2D BO median 4.75 s → 4.97 s; whole suite 671 s → 687 s). Expected timing noise on a shared machine; runtime figures in the README were updated |

**Conclusion.** The provenance defect affected only the recorded hash, not the experiment. The published
numbers are reproduced by the final code.

### Other changes made at the same time (none affects results)

- Raw values are now stored at full precision. Previously they were rounded to 6 d.p. while selection used
  unrounded values; this was checked and never changed a selection.
- The 4D scenario's description now calls it a different, more challenging landscape rather than a stress test
  of dimensionality.
