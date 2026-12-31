from __future__ import annotations

import subprocess
from pathlib import Path

from agent.sandbox import create_worktree
from faults.inject import restore_index, restore_nplus1
from faults.local_copy import COPY_ROOT


def diff_from_restore(kind: str, copy_root: Path = COPY_ROOT) -> str:
    worktree = create_worktree(copy_root)
    if kind == "missing_index":
        restore_index(worktree)
    elif kind == "nplus1":
        restore_nplus1(worktree)
    else:
        raise ValueError(f"Unknown fault {kind}")
    result = subprocess.run(
        ["git", "diff", "--", "app"],
        cwd=worktree,
        check=True,
        capture_output=True,
        text=True,
    )
    subprocess.run(
        ["git", "worktree", "remove", "--force", str(worktree)],
        cwd=copy_root,
        check=False,
        capture_output=True,
    )
    diff = result.stdout
    if not diff.strip():
        raise RuntimeError(f"No diff produced for {kind} fix.")
    return diff
