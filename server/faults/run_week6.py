from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))

from faults.db import clone_fault_database  # noqa: E402
from faults.inject import (  # noqa: E402
    inject_empty_value,
    inject_pool,
    inject_slow_external,
)
from faults.local_copy import COPY_ROOT, commit_all, ensure_copy  # noqa: E402
from faults.replay import replay_requests, start_fault_app, stop_fault_app  # noqa: E402
from faults.slow_external import start_slow_server  # noqa: E402

OUT = ROOT / "evals" / "week6_restart_baseline.json"
GAZETTE = Path("/Volumes/BatArchive/personal code/Gazette")


def _problem(kind: str, sample: dict) -> bool:
    if kind == "empty_value":
        return sample.get("status") != 200
    if kind == "slow_external":
        return float(sample.get("durationMs") or 0) >= 1000
    if kind == "pool":
        return sample.get("status") != 200 or bool(sample.get("error"))
    return False


def run_restart_baseline(kind: str) -> dict:
    ensure_copy()
    clone_fault_database()
    if kind == "empty_value":
        inject_empty_value(COPY_ROOT)
        path = "/claims"
        timeout = 10
        warmup = 1
    elif kind == "slow_external":
        inject_slow_external(COPY_ROOT)
        path = "/claims"
        timeout = 10
        warmup = 1
    elif kind == "pool":
        inject_pool(COPY_ROOT)
        path = "/claims"
        timeout = 3
        warmup = 20
    else:
        raise ValueError(kind)
    commit_all(COPY_ROOT, f"Injected {kind} on local copy")

    start_fault_app(COPY_ROOT)
    before = replay_requests(repeats=warmup, path=path, timeout=timeout)
    stop_fault_app()
    start_fault_app(COPY_ROOT)
    after_restart = replay_requests(repeats=warmup, path=path, timeout=timeout)
    stop_fault_app()

    before_problem = any(_problem(kind, sample) for sample in before["samples"])
    restart_problem = any(_problem(kind, sample) for sample in after_restart["samples"])
    return {
        "fault": kind,
        "before": before,
        "afterRestart": after_restart,
        "problemBefore": before_problem,
        "problemAfterRestart": restart_problem,
        "restartCured": before_problem and not restart_problem,
        "gazetteWorkingCopyUnchanged": "CUTAWAY_FAULT_"
        not in (GAZETTE / "app" / "api_read.py").read_text(encoding="utf-8"),
    }


def main() -> None:
    slow = start_slow_server()
    try:
        report = {
            "ran": True,
            "note": "Restart is the only fix in this baseline. Agent fix rates were not measured.",
            "faults": [
                run_restart_baseline("empty_value"),
                run_restart_baseline("slow_external"),
                run_restart_baseline("pool"),
            ],
        }
    finally:
        slow.shutdown()
    OUT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
