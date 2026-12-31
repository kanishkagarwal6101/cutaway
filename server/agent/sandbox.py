from __future__ import annotations

import os
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any

from agent.patches import PATCHES, PatchError, validate_diff
from faults.local_copy import COPY_ROOT, CUTAWAY_ROOT, LOCAL_ROOT, WORKTREE_ROOT

IMAGE = "cutaway-gazette-sandbox"
DOCKERFILE = Path(__file__).with_name("Dockerfile.sandbox")
TEST_TIMEOUT_S = 120
MEMORY = "512m"
CPUS = "1"


class SandboxError(RuntimeError):
    pass


def _run(command: list[str], *, cwd: Path | None = None, timeout: int | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        command,
        cwd=cwd,
        check=False,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def ensure_image() -> None:
    inspect = _run(["docker", "image", "inspect", IMAGE])
    if inspect.returncode == 0:
        return
    context = LOCAL_ROOT / "sandbox-image"
    if context.exists():
        shutil.rmtree(context, ignore_errors=True)
    if context.exists():
        shutil.rmtree(context, ignore_errors=True)
    gazette_src = COPY_ROOT if COPY_ROOT.exists() else Path("/Volumes/BatArchive/personal code/Gazette")
    shutil.copytree(
        gazette_src / "app",
        context / "gazette" / "app",
        ignore=shutil.ignore_patterns("._*", "__pycache__"),
    )
    shutil.copy2(gazette_src / "pyproject.toml", context / "gazette" / "pyproject.toml")
    shutil.copytree(
        CUTAWAY_ROOT / "tracer" / "cutaway_tracer",
        context / "tracer" / "cutaway_tracer",
        ignore=shutil.ignore_patterns("._*", "__pycache__"),
    )
    shutil.copy2(CUTAWAY_ROOT / "tracer" / "pyproject.toml", context / "tracer" / "pyproject.toml")
    dockerfile = context / "Dockerfile"
    dockerfile.write_text(DOCKERFILE.read_text(encoding="utf-8"), encoding="utf-8")
    for sidecar in context.rglob("._*"):
        if sidecar.is_file():
            sidecar.unlink()
    built = subprocess.run(
        ["docker", "build", "-t", IMAGE, "-f", str(dockerfile), str(context)],
        check=False,
        capture_output=True,
        text=True,
    )
    if built.returncode != 0:
        raise SandboxError(built.stderr or built.stdout or "Sandbox image build failed.")


def create_worktree(copy_root: Path = COPY_ROOT) -> Path:
    if not (copy_root / ".git").exists():
        raise SandboxError("Local Gazette copy is not a git repo.")
    WORKTREE_ROOT.mkdir(parents=True, exist_ok=True)
    patch_id = uuid.uuid4().hex[:12]
    branch = f"cutaway-fix-{patch_id}"
    dest = WORKTREE_ROOT / patch_id
    added = _run(
        ["git", "worktree", "add", "-b", branch, str(dest), "HEAD"],
        cwd=copy_root,
    )
    if added.returncode != 0:
        raise SandboxError(added.stderr or "Could not create a worktree.")
    return dest


def apply_diff(worktree: Path, diff: str) -> None:
    validate_diff(diff)
    patch_file = worktree / ".cutaway.patch"
    patch_file.write_text(diff if diff.endswith("\n") else diff + "\n", encoding="utf-8")
    applied = _run(["git", "apply", "--whitespace=nowarn", str(patch_file)], cwd=worktree)
    patch_file.unlink(missing_ok=True)
    if applied.returncode != 0:
        raise SandboxError(applied.stderr or "Patch did not apply.")


def _scrub_appledouble(root: Path) -> None:
    for path in root.rglob("._*"):
        if path.is_file():
            path.unlink()


def run_tests(worktree: Path) -> dict[str, Any]:
    ensure_image()
    _scrub_appledouble(worktree)
    env_file = worktree / ".env"
    if env_file.exists():
        raise SandboxError("Sandbox worktree must not contain a .env file.")
    command = [
        "docker",
        "run",
        "--rm",
        "--network",
        "none",
        "--memory",
        MEMORY,
        "--cpus",
        CPUS,
        "--pids-limit",
        "256",
        "--security-opt",
        "no-new-privileges",
        "-v",
        f"{worktree}:/app",
        "-w",
        "/app",
        "-e",
        "PYTHONDONTWRITEBYTECODE=1",
        "-e",
        "PYTHONPATH=/app",
        IMAGE,
        "-m",
        "pytest",
        "-q",
        "--tb=line",
    ]
    try:
        result = subprocess.run(
            command,
            check=False,
            capture_output=True,
            text=True,
            timeout=TEST_TIMEOUT_S,
            env={k: v for k, v in os.environ.items() if k in {"PATH", "HOME", "DOCKER_HOST"}},
        )
    except subprocess.TimeoutExpired as exc:
        return {
            "ok": False,
            "timedOut": True,
            "returncode": None,
            "stdout": (exc.stdout or "")[-4000:],
            "stderr": "Tests exceeded the time limit.",
        }
    return {
        "ok": result.returncode == 0,
        "timedOut": False,
        "returncode": result.returncode,
        "stdout": (result.stdout or "")[-4000:],
        "stderr": (result.stderr or "")[-4000:],
    }


def propose_and_stage(diff: str, reason: str, run_id: str | None = None) -> dict[str, Any]:
    record = PATCHES.propose(diff, reason, run_id=run_id)
    return {
        "patchId": record["id"],
        "reason": reason,
        "paths": record["paths"],
        "status": "proposed",
        "applied": False,
        "note": "Nothing is applied until the user approves this patch.",
    }


def run_proposed_tests(patch_id: str) -> dict[str, Any]:
    record = PATCHES.get(patch_id)
    if record is None:
        return {"error": "Unknown patch."}
    worktree = create_worktree()
    try:
        apply_diff(worktree, record["diff"])
        tests = run_tests(worktree)
    except (PatchError, SandboxError) as exc:
        tests = {"ok": False, "error": str(exc)}
    record["tests"] = tests
    record["worktree"] = str(worktree)
    record["status"] = "tested"
    return {"patchId": patch_id, "tests": tests, "worktree": str(worktree), "appliedToCopy": False}


def approve_patch(patch_id: str) -> dict[str, Any]:
    record = PATCHES.get(patch_id)
    if record is None:
        raise SandboxError("Unknown patch.")
    if record.get("approved"):
        return record
    worktree = Path(record["worktree"]) if record.get("worktree") else create_worktree()
    if not record.get("worktree"):
        apply_diff(worktree, record["diff"])
    tests = record.get("tests") or run_tests(worktree)
    record["worktree"] = str(worktree)
    record["tests"] = tests
    record["approved"] = True
    record["status"] = "approved" if tests.get("ok") else "approved_tests_failed"
    return record
