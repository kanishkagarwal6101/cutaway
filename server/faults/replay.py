from __future__ import annotations

import json
import os
import signal
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from faults.db import fault_database_url
from faults.local_copy import COPY_ROOT, CUTAWAY_ROOT, LOCAL_ROOT

GAZETTE_PYTHON = Path("/Volumes/BatArchive/personal code/Gazette/.venv/bin/python")
FAULT_PORT = 8003
REQUESTS = [{"method": "GET", "path": "/claims"}]
INDEX_REQUESTS = [{"method": "GET", "path": "/claims?as_of=2026-07-01"}]
PID_FILE = LOCAL_ROOT / "fault-app.pid"


def save_request_set(path: Path | None = None) -> Path:
    dest = path or (CUTAWAY_ROOT / "recordings" / "fault-requests.json")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(
        json.dumps({"requests": REQUESTS, "indexRequests": INDEX_REQUESTS}, indent=2) + "\n",
        encoding="utf-8",
    )
    return dest


def _health(port: int = FAULT_PORT) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1) as response:
            return response.status == 200
    except (urllib.error.URLError, TimeoutError):
        return False


def stop_fault_app() -> None:
    if not PID_FILE.exists():
        return
    try:
        pid = int(PID_FILE.read_text(encoding="utf-8").strip())
    except ValueError:
        PID_FILE.unlink(missing_ok=True)
        return
    try:
        os.kill(pid, signal.SIGTERM)
    except OSError:
        pass
    PID_FILE.unlink(missing_ok=True)
    deadline = time.time() + 5
    while time.time() < deadline and _health():
        time.sleep(0.1)


def start_fault_app(root: Path = COPY_ROOT, port: int = FAULT_PORT) -> int:
    stop_fault_app()
    LOCAL_ROOT.mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env["DATABASE_URL"] = fault_database_url()
    env["CUTAWAY_INGEST_URL"] = "http://127.0.0.1:8002/ingest/spans"
    env["PYTHONPATH"] = str(CUTAWAY_ROOT / "tracer") + os.pathsep + env.get("PYTHONPATH", "")
    log = open(LOCAL_ROOT / "fault-app.log", "ab")
    process = subprocess.Popen(
        [
            str(GAZETTE_PYTHON),
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
        ],
        cwd=root,
        env=env,
        stdout=log,
        stderr=log,
        start_new_session=True,
    )
    PID_FILE.write_text(str(process.pid), encoding="utf-8")
    deadline = time.time() + 20
    while time.time() < deadline:
        if _health(port):
            return process.pid
        if process.poll() is not None:
            raise RuntimeError("Fault Gazette copy exited before becoming healthy.")
        time.sleep(0.2)
    raise RuntimeError("Fault Gazette copy did not become healthy.")


def replay_requests(
    port: int = FAULT_PORT,
    repeats: int = 1,
    path: str = "/claims",
    timeout: float = 60,
) -> dict[str, Any]:
    samples: list[dict[str, Any]] = []
    for _ in range(repeats):
        started = time.perf_counter()
        status = 0
        claim_count = 0
        error = None
        try:
            with urllib.request.urlopen(
                f"http://127.0.0.1:{port}{path}", timeout=timeout
            ) as response:
                payload = json.loads(response.read().decode("utf-8"))
                status = response.status
                claim_count = len(payload.get("claims") or [])
        except Exception as exc:
            error = str(exc)
            if hasattr(exc, "code"):
                status = int(getattr(exc, "code"))
        duration_ms = (time.perf_counter() - started) * 1000
        samples.append(
            {
                "status": status,
                "durationMs": round(duration_ms, 2),
                "claimCount": claim_count,
                "path": path,
                "error": error,
            }
        )
    durations = [item["durationMs"] for item in samples]
    return {
        "samples": samples,
        "medianMs": sorted(durations)[len(durations) // 2],
        "maxMs": max(durations),
        "claimCount": samples[-1]["claimCount"] if samples else 0,
    }


def measure_claims_query() -> dict[str, Any]:
    env = os.environ.copy()
    env["DATABASE_URL"] = fault_database_url()
    script = r"""
from time import perf_counter
from sqlalchemy import text
from app.db import engine

sql = '''
SELECT c.id
FROM claims c
JOIN articles a ON a.id = c.article_id
JOIN sources s ON s.id = a.source_id
WHERE c.extraction_version = 'extract-v2'
  AND c.published_at <= NOW()
ORDER BY c.published_at DESC, c.id DESC
'''
with engine.connect() as conn:
    started = perf_counter()
    rows = conn.execute(text(sql)).all()
    elapsed = (perf_counter() - started) * 1000
    plan = "\n".join(row[0] for row in conn.execute(text("EXPLAIN (ANALYZE, FORMAT TEXT) " + sql)))
print(round(elapsed, 3), len(rows))
print(plan)
"""
    result = subprocess.run(
        [str(GAZETTE_PYTHON), "-c", script],
        cwd=COPY_ROOT,
        env=env,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr or "Could not measure the claims query.")
    first, *plan_lines = result.stdout.splitlines()
    elapsed, rows = first.split()
    plan = "\n".join(plan_lines)
    return {
        "durationMs": float(elapsed),
        "rows": int(rows),
        "usedPublishedAtIndex": "ix_claims_published_at" in plan,
        "seqScanOnClaims": "Seq Scan on claims" in plan,
        "plan": plan[-1500:],
    }


def measure_list_claims(root: Path = COPY_ROOT, as_of: str | None = None) -> dict[str, Any]:
    env = os.environ.copy()
    env["DATABASE_URL"] = fault_database_url()
    env["PYTHONPATH"] = str(root) + os.pathsep + str(CUTAWAY_ROOT / "tracer")
    as_of_literal = "None" if as_of is None else repr(as_of)
    script = f"""
from datetime import datetime, timezone
from time import perf_counter
from sqlalchemy import event
from app.db import engine, SessionLocal
from app.api_read import list_claims, parse_as_of_param

count = {{"n": 0}}

@event.listens_for(engine, "before_cursor_execute")
def _count(*_args, **_kwargs):
    count["n"] += 1

clock = parse_as_of_param({as_of_literal}) if {as_of_literal} is not None else datetime.now(timezone.utc)
with SessionLocal() as session:
    started = perf_counter()
    rows = list_claims(session, as_of=clock)
    elapsed = (perf_counter() - started) * 1000
print(count["n"], len(rows), round(elapsed, 3))
"""
    result = subprocess.run(
        [str(GAZETTE_PYTHON), "-c", script],
        cwd=root,
        env=env,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr or "Could not measure list_claims.")
    queries, rows, elapsed = result.stdout.strip().split()
    return {"queries": int(queries), "rows": int(rows), "durationMs": float(elapsed)}


def count_list_claims_queries(root: Path = COPY_ROOT) -> dict[str, Any]:
    env = os.environ.copy()
    env["DATABASE_URL"] = fault_database_url()
    env["PYTHONPATH"] = str(root) + os.pathsep + str(CUTAWAY_ROOT / "tracer")
    script = r"""
from datetime import datetime, timezone
from sqlalchemy import event
from app.db import engine, SessionLocal
from app.api_read import list_claims

count = {"n": 0}

@event.listens_for(engine, "before_cursor_execute")
def _count(*_args, **_kwargs):
    count["n"] += 1

clock = datetime.now(timezone.utc)
with SessionLocal() as session:
    rows = list_claims(session, as_of=clock)
print(count["n"], len(rows))
"""
    result = subprocess.run(
        [str(GAZETTE_PYTHON), "-c", script],
        cwd=root,
        env=env,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr or "Could not count list_claims queries.")
    queries, rows = result.stdout.strip().split()
    return {"queries": int(queries), "rows": int(rows)}
