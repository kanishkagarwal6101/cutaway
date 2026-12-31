from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Any

TEST_PATH = re.compile(r"(^|/)(tests/|test_[^/]+\.py$|conftest\.py$)")
FORBIDDEN_NAMES = {".env", ".env.local", ".env.production"}
PATH_LINE = re.compile(r"^(?:---|\+\+\+) (?:a/|b/)?(.+)$")


class PatchError(ValueError):
    pass


def diff_paths(diff: str) -> list[str]:
    paths: list[str] = []
    for line in diff.splitlines():
        match = PATH_LINE.match(line)
        if not match:
            continue
        raw = match.group(1).strip()
        if raw in {"/dev/null", "dev/null"}:
            continue
        paths.append(raw)
    return paths


def validate_diff(diff: str) -> list[str]:
    text = diff.strip()
    if not text:
        raise PatchError("Patch is empty.")
    if "GIT binary patch" in text:
        raise PatchError("Binary patches are not allowed.")
    paths = diff_paths(text)
    if not paths:
        raise PatchError("Patch does not name any files.")
    cleaned: list[str] = []
    seen: set[str] = set()
    for path in paths:
        relative = Path(path)
        if relative.is_absolute() or ".." in relative.parts:
            raise PatchError(f"Patch path {path} is not allowed.")
        if relative.name in FORBIDDEN_NAMES or relative.name.startswith(".env"):
            raise PatchError("Patches may not touch environment files.")
        posix = relative.as_posix()
        if TEST_PATH.search(posix):
            raise PatchError("The agent may not edit or delete tests.")
        if posix not in seen:
            seen.add(posix)
            cleaned.append(posix)
    return cleaned


class PatchBook:
    def __init__(self) -> None:
        self.patches: dict[str, dict[str, Any]] = {}

    def propose(self, diff: str, reason: str, run_id: str | None = None) -> dict[str, Any]:
        paths = validate_diff(diff)
        patch_id = uuid.uuid4().hex
        record = {
            "id": patch_id,
            "diff": diff,
            "reason": reason,
            "paths": paths,
            "runId": run_id,
            "status": "proposed",
            "approved": False,
            "tests": None,
            "worktree": None,
        }
        self.patches[patch_id] = record
        return record

    def get(self, patch_id: str) -> dict[str, Any] | None:
        return self.patches.get(patch_id)

    def for_run(self, run_id: str) -> dict[str, Any] | None:
        matches = [item for item in self.patches.values() if item.get("runId") == run_id]
        return matches[-1] if matches else None


PATCHES = PatchBook()
