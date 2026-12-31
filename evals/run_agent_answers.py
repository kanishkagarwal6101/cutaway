from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from agent.graph import run_investigation  # noqa: E402
from agent.llm import missing_key_message, model_name  # noqa: E402
from analyzer.dependents import load_graph  # noqa: E402
from traces.store import STORE  # noqa: E402

QUESTIONS = Path(__file__).with_name("agent_answers.json")
OUT = Path(__file__).with_name("agent_answers_last_run.json")


def _evidence_blob(evidence: list[dict]) -> str:
    return json.dumps(evidence, default=str).lower()


def grade(item: dict, result: dict) -> dict:
    answer = str(result.get("answer") or "")
    lowered = answer.lower()
    missing = [needle for needle in item["must_include"] if needle.lower() not in lowered]
    evidence = _evidence_blob(result.get("evidence") or [])
    unsupported = []
    if "distance" in lowered and "dependents" not in evidence and "distance" not in evidence:
        unsupported.append("dependency claim without get_dependents evidence")
    if "self time" in lowered or " ms" in lowered:
        if "get_traces" not in evidence and "traces" not in evidence:
            unsupported.append("timing claim without get_traces evidence")
    return {
        "id": item["id"],
        "passed": not missing and not unsupported and not result.get("error"),
        "missing": missing,
        "unsupported": unsupported,
        "answer": answer,
        "error": result.get("error"),
    }


def main() -> None:
    problem = missing_key_message()
    if problem:
        print(problem)
        print("Agent answers eval was not run. No score is reported.")
        raise SystemExit(2)

    payload = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    graph = load_graph()
    rows = []
    tokens = 0
    print(f"Model {model_name()}")
    for item in payload["questions"]:
        try:
            result = run_investigation(item["question"], graph=graph, store=STORE)
        except Exception as exc:
            result = {
                "answer": "",
                "evidence": [],
                "tokens": 0,
                "error": str(exc),
            }
        used = int(result.get("tokens") or 0)
        tokens += used
        row = grade(item, result)
        row["tokens"] = used
        rows.append(row)
        print(item["id"], "pass" if row["passed"] else "fail", f"{used} tokens")

    passed = sum(1 for row in rows if row["passed"])
    report = {
        "ran": True,
        "model": model_name(),
        "questions": len(rows),
        "passed": passed,
        "accuracy": passed / len(rows) if rows else 0,
        "unsupported_claims": sum(len(row["unsupported"]) for row in rows),
        "tokens": tokens,
        "results": rows,
    }
    OUT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Accuracy {passed}/{len(rows)}. Unsupported claims: {report['unsupported_claims']}.")


if __name__ == "__main__":
    main()
