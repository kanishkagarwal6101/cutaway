from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

CUTAWAY_ROOT = Path(__file__).resolve().parents[2]
GAZETTE_SRC = Path("/Volumes/BatArchive/personal code/Gazette")
LOCAL_ROOT = CUTAWAY_ROOT / ".local"
COPY_ROOT = LOCAL_ROOT / "gazette"
WORKTREE_ROOT = LOCAL_ROOT / "worktrees"
SKIP_NAMES = {
    ".git",
    ".venv",
    ".env",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    "web/node_modules",
}


def _ignore(directory: str, names: list[str]) -> set[str]:
    skipped = set()
    for name in names:
        if name in SKIP_NAMES or name.startswith("._"):
            skipped.add(name)
    return skipped


def _remove_tree(path: Path) -> None:
    if not path.exists():
        return
    shutil.rmtree(path, ignore_errors=True)
    if path.exists():
        subprocess.run(["rm", "-rf", str(path)], check=False)
    if path.exists():
        raise RuntimeError(f"Could not remove {path}")


def ensure_copy(src: Path = GAZETTE_SRC, dest: Path = COPY_ROOT) -> Path:
    LOCAL_ROOT.mkdir(parents=True, exist_ok=True)
    if WORKTREE_ROOT.exists():
        _remove_tree(WORKTREE_ROOT)
    if dest.exists():
        _remove_tree(dest)
    shutil.copytree(src, dest, ignore=_ignore, dirs_exist_ok=False)
    env = dest / ".env"
    if env.exists():
        env.unlink()
    subprocess.run(["git", "init"], cwd=dest, check=True, capture_output=True)
    subprocess.run(["git", "add", "-A"], cwd=dest, check=True, capture_output=True)
    commit_all(dest, "Local Gazette copy")
    WORKTREE_ROOT.mkdir(parents=True, exist_ok=True)
    return dest


def commit_all(root: Path, message: str) -> None:
    subprocess.run(["git", "add", "-A"], cwd=root, check=True, capture_output=True)
    status = subprocess.run(
        ["git", "status", "--porcelain"],
        cwd=root,
        check=True,
        capture_output=True,
        text=True,
    )
    if not status.stdout.strip():
        return
    subprocess.run(
        [
            "git",
            "-c",
            "user.email=cutaway@local",
            "-c",
            "user.name=Cutaway",
            "commit",
            "-m",
            message,
        ],
        cwd=root,
        check=True,
        capture_output=True,
        env={
            **os.environ,
            "GIT_AUTHOR_DATE": "2026-01-01T00:00:00",
            "GIT_COMMITTER_DATE": "2026-01-01T00:00:00",
        },
    )
