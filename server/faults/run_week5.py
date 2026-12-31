from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))

from agent.patches import PATCHES  # noqa: E402
from agent.sandbox import approve_patch, propose_and_stage, run_proposed_tests  # noqa: E402
from faults.db import (  # noqa: E402
    analyze_claims,
    clone_fault_database,
    create_published_at_index,
    drop_published_at_index,
    inflate_claims,
    live_index_present,
)
from faults.diffutil import diff_from_restore  # noqa: E402
from faults.inject import inject_missing_index, inject_nplus1  # noqa: E402
from faults.local_copy import COPY_ROOT, commit_all, ensure_copy  # noqa: E402
from faults.replay import (  # noqa: E402
    measure_claims_query,
    measure_list_claims,
    replay_requests,
    save_request_set,
    start_fault_app,
    stop_fault_app,
)

OUT = ROOT / "evals" / "week5_last_run.json"
GAZETTE = Path("/Volumes/BatArchive/personal code/Gazette")


def _gazette_models_text() -> str:
    return (GAZETTE / "app" / "models.py").read_text(encoding="utf-8")


def _gazette_api_text() -> str:
    return (GAZETTE / "app" / "api_read.py").read_text(encoding="utf-8")


def run_fault(kind: str) -> dict:
    ensure_copy()
    clone_fault_database()
    path = "/claims"
    as_of = None
    if kind == "missing_index":
        inflate_claims(500_000)
        inject_missing_index(COPY_ROOT)
        drop_published_at_index()
        analyze_claims()
        path = "/claims"
        as_of = None
    elif kind == "nplus1":
        inject_nplus1(COPY_ROOT)
    else:
        raise ValueError(kind)
    commit_all(COPY_ROOT, f"Injected {kind} on local copy")

    start_fault_app(COPY_ROOT)
    before = replay_requests(repeats=3, path=path)
    before_queries = measure_list_claims(COPY_ROOT, as_of=as_of)
    before_sql = measure_claims_query() if kind == "missing_index" else None
    stop_fault_app()

    diff = diff_from_restore(kind)
    proposal = propose_and_stage(diff, f"Repair {kind} on the local copy.")
    patch_id = proposal["patchId"]
    staged = PATCHES.get(patch_id)
    assert staged is not None
    assert staged["approved"] is False
    tested = run_proposed_tests(patch_id)
    approved = approve_patch(patch_id)
    worktree = Path(str(approved["worktree"]))
    if kind == "missing_index":
        create_published_at_index()

    if kind == "missing_index":
        analyze_claims()
    start_fault_app(worktree)
    after_runs = [replay_requests(repeats=1, path=path) for _ in range(3)]
    after_queries = measure_list_claims(worktree, as_of=as_of)
    after_sql = measure_claims_query() if kind == "missing_index" else None
    stop_fault_app()

    return {
        "fault": kind,
        "before": before,
        "beforeMeasure": before_queries,
        "beforeSql": before_sql,
        "requestPath": path,
        "proposal": {"patchId": patch_id, "paths": proposal["paths"]},
        "tests": tested.get("tests"),
        "approval": {
            "status": approved.get("status"),
            "worktree": approved.get("worktree"),
            "appliedToWorkingCopy": False,
        },
        "afterRuns": after_runs,
        "afterMeasure": after_queries,
        "afterSql": after_sql,
        "gazetteWorkingCopyUnchanged": {
            "indexStillDeclared": 'Index("ix_claims_published_at", "published_at")'
            in _gazette_models_text(),
            "nplus1Absent": "CUTAWAY_FAULT_NPLUS1" not in _gazette_api_text(),
            "liveIndexPresent": live_index_present(),
        },
    }


def main() -> None:
    save_request_set()
    report = {
        "ran": True,
        "faults": [run_fault("missing_index"), run_fault("nplus1")],
    }
    OUT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
