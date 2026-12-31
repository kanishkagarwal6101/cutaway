from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from analyzer.dependents import dependents_for, load_graph
from traces.store import STORE

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "web" / "public"
GRAPH_PATH = PUBLIC / "graph.json"
SOURCE_DIR = PUBLIC / "repo-source"


def main() -> None:
    graph = load_graph(GRAPH_PATH)
    dependents = {
        node["id"]: dependents_for(graph, node["id"])
        for node in graph.get("nodes", [])
    }
    (PUBLIC / "dependents.json").write_text(
        json.dumps(dependents, indent=2) + "\n",
        encoding="utf-8",
    )

    traces = STORE.load_recording("latest.json")
    (PUBLIC / "demo-traces.json").write_text(
        json.dumps({"name": "latest", "traces": traces}, indent=2) + "\n",
        encoding="utf-8",
    )

    repo_root = Path(str(graph.get("root") or ""))
    if SOURCE_DIR.exists():
        shutil.rmtree(SOURCE_DIR, ignore_errors=True)
        if SOURCE_DIR.exists():
            subprocess.run(["rm", "-rf", str(SOURCE_DIR)], check=False)
    copied = 0
    for node in graph.get("nodes", []):
        if node.get("kind") != "file":
            continue
        rel = str(node.get("path") or "")
        source = repo_root / rel
        if not rel or not source.is_file():
            continue
        target = SOURCE_DIR / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        copied += 1

    print(
        f"Wrote dependents for {len(dependents)} nodes, "
        f"{len(traces)} assembled traces, and {copied} source files."
    )


if __name__ == "__main__":
    main()
