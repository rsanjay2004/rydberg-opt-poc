"""Verify that the committed results were produced by the current source code.

Usage:
    python -m experiments.verify_provenance          # exit code 0 = all checks passed

Checks
  1. experiment source  vs  manifest recorded in results/raw_runs.json
  2. raw_runs.json       vs  input hash recorded in results/summary.json
  3. analysis source     vs  manifest recorded in results/summary.json
  4. summary.json can be regenerated exactly from raw_runs.json with the current analysis code
  5. robustness source   vs  manifest recorded in results/fit_robustness.json
  6. website data files are byte-identical copies of the results files
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from .analysis import summarise
from .provenance import compare, file_sha256, manifest

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "results"
WEB = ROOT / "frontend" / "src" / "data"


def main() -> int:
    ok = True

    def report(name: str, problems: list[str]) -> None:
        nonlocal ok
        ok &= not problems
        print(f"[{'PASS' if not problems else 'FAIL'}] {name}")
        for p in problems:
            print(f"        - {p}")

    raw = json.load(open(RES / "raw_runs.json"))
    summary = json.load(open(RES / "summary.json"))
    rob = json.load(open(RES / "fit_robustness.json"))

    rec = raw["meta"].get("provenance", {}).get("experiment_source")
    report("1. experiment source matches raw_runs.json",
           ["no provenance manifest recorded"] if rec is None else compare(rec, manifest("experiment")))

    raw_sha = file_sha256(RES / "raw_runs.json")
    ap = summary.get("analysis_provenance", {})
    report("2. summary.json was computed from this raw_runs.json",
           [] if ap.get("input_raw_runs_sha256") == raw_sha else [f"recorded {ap.get('input_raw_runs_sha256')} vs actual {raw_sha}"])
    report("3. analysis source matches summary.json",
           ["no manifest"] if "analysis_source" not in ap else compare(ap["analysis_source"], manifest("analysis")))

    regenerated = json.loads(json.dumps(summarise(raw, raw_sha)))
    report("4. summary.json regenerates exactly from raw_runs.json",
           [] if regenerated == summary else ["regenerated summary differs from results/summary.json"])

    rrec = rob.get("provenance", {}).get("robustness_source")
    report("5. robustness source matches fit_robustness.json",
           ["no manifest"] if rrec is None else compare(rrec, manifest("robustness")))

    pairs = [("summary.json", "results.json"), ("fit_robustness.json", "fit_robustness.json")]
    report("6. website data are copies of the results",
           [f"{a} != frontend/src/data/{b}" for a, b in pairs if file_sha256(RES / a) != file_sha256(WEB / b)]
           + ([] if file_sha256(ROOT / "references.json") == file_sha256(WEB / "references.json") else ["references.json differs"]))

    print("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
