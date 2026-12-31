from __future__ import annotations

import uuid
from typing import Any


class RunStore:
    def __init__(self) -> None:
        self.runs: dict[str, dict[str, Any]] = {}

    def create(self, question: str, node_id: str | None) -> dict[str, Any]:
        run = {
            "id": uuid.uuid4().hex,
            "question": question,
            "nodeId": node_id,
            "status": "running",
            "answer": None,
            "looks": [],
            "evidence": [],
            "error": None,
            "events": [],
            "patchId": None,
            "proposal": None,
            "approval": None,
        }
        self.runs[run["id"]] = run
        return run

    def get(self, run_id: str) -> dict[str, Any] | None:
        return self.runs.get(run_id)

    def add_event(self, run_id: str, event: dict[str, Any]) -> None:
        run = self.runs[run_id]
        run["events"].append(event)
        if event.get("type") == "look" and event.get("nodeId"):
            run["looks"].append(event["nodeId"])

    def finish(self, run_id: str, result: dict[str, Any]) -> None:
        run = self.runs[run_id]
        run["status"] = "error" if result.get("error") else "done"
        run["answer"] = result.get("answer")
        run["evidence"] = result.get("evidence") or []
        run["looks"] = result.get("looks") or run["looks"]
        run["error"] = result.get("error")
        run["steps"] = result.get("steps")
        run["tokens"] = result.get("tokens")
        run["patchId"] = result.get("patchId")
        run["proposal"] = result.get("proposal")

    def fail(self, run_id: str, message: str) -> None:
        run = self.runs[run_id]
        run["status"] = "error"
        run["error"] = message
        run["answer"] = None


RUNS = RunStore()
