"""Source-code provenance for generated results.

Each output records hashes of exactly the source files that can affect it:

    experiment  -> results/raw_runs.json     (model, objective, evaluator, methods, config, runner)
    analysis    -> results/summary.json      (statistics; also depends on raw_runs.json, hashed separately)
    robustness  -> results/fit_robustness.json
    reporting   -> figures, RESULTS.md, frontend export (presentation only, never changes numbers)

A combined hash is SHA-256 over (relative path, file bytes) for the sorted file
list, so it changes if any listed file changes, a file is renamed, or the list
itself changes. Per-file hashes are stored as well, so a mismatch can be traced
to individual files.

History: before this module existed, run_experiments.py hashed *every* .py
file under experiments/ (including reporting scripts) and did so at the END of
the run. Reporting scripts edited after the run therefore changed the
"experiment" hash even though no result-generating code had changed. See
docs/PROVENANCE.md.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

GROUPS: dict[str, list[str]] = {
    "experiment": [
        "__init__.py",
        "config.py",
        "signal_model.py",
        "objective.py",
        "evaluator.py",
        "landscape.py",
        "run_experiments.py",
        "methods/__init__.py",
        "methods/grid_search.py",
        "methods/random_search.py",
        "methods/space_filling.py",
        "methods/bayes_opt.py",
    ],
    "analysis": ["analysis.py", "landscape.py", "signal_model.py"],
    "robustness": ["fit_robustness.py", "objective.py", "signal_model.py"],
    "reporting": ["make_figures.py", "report.py", "export_frontend.py", "verify_provenance.py"],
    "tooling": ["provenance.py"],
}


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def manifest(group: str) -> dict:
    files = sorted(GROUPS[group])
    combined = hashlib.sha256()
    per_file = {}
    for rel in files:
        data = (ROOT / rel).read_bytes()
        per_file[rel] = hashlib.sha256(data).hexdigest()
        combined.update(rel.encode())
        combined.update(b"\0")
        combined.update(data)
        combined.update(b"\0")
    return {"group": group, "combined_sha256": combined.hexdigest(), "files": per_file}


def compare(recorded: dict, current: dict) -> list[str]:
    """Return human-readable differences between two manifests (empty = identical)."""
    diffs = []
    rf, cf = recorded.get("files", {}), current.get("files", {})
    for rel in sorted(set(rf) | set(cf)):
        if rel not in cf:
            diffs.append(f"{rel}: listed in recorded manifest but not in current group")
        elif rel not in rf:
            diffs.append(f"{rel}: in current group but not in recorded manifest")
        elif rf[rel] != cf[rel]:
            diffs.append(f"{rel}: content changed")
    return diffs


def all_manifests() -> dict:
    return {g: manifest(g) for g in GROUPS}


if __name__ == "__main__":
    print(json.dumps({g: m["combined_sha256"] for g, m in all_manifests().items()}, indent=1))
