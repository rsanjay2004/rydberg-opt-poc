from experiments.provenance import GROUPS, ROOT, compare, manifest


def test_every_python_source_file_is_classified():
    on_disk = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*.py") if "__pycache__" not in p.parts}
    classified = {f for files in GROUPS.values() for f in files}
    assert on_disk == classified, f"unclassified: {on_disk - classified}, missing: {classified - on_disk}"


def test_reporting_files_do_not_affect_experiment_hash():
    assert not set(GROUPS["experiment"]) & set(GROUPS["reporting"])
    assert "analysis.py" not in GROUPS["experiment"]
    assert "fit_robustness.py" not in GROUPS["experiment"]


def test_manifest_is_deterministic_and_detects_changes():
    m1, m2 = manifest("experiment"), manifest("experiment")
    assert m1 == m2 and compare(m1, m2) == []
    altered = {**m1, "files": {**m1["files"], "config.py": "0" * 64}}
    assert compare(altered, m1) == ["config.py: content changed"]
