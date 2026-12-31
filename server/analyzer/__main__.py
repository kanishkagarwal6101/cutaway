from __future__ import annotations

import argparse
import json
from pathlib import Path

from .analyze import analyze_repo


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Analyze a Python repo into files, functions and import edges.",
    )
    parser.add_argument("root", type=Path, help="Path to the target repository")
    parser.add_argument(
        "-o",
        "--out",
        type=Path,
        help="Write graph JSON to this file. Defaults to stdout.",
    )
    args = parser.parse_args()

    graph = analyze_repo(args.root)
    payload = json.dumps(graph, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(payload + "\n", encoding="utf-8")
        file_count = sum(1 for node in graph["nodes"] if node["kind"] == "file")
        symbol_count = sum(
            1 for node in graph["nodes"] if node["kind"] in {"function", "class"}
        )
        print(
            f"Wrote {file_count} files, {symbol_count} functions and classes, "
            f"and {len(graph['edges'])} import edges to {args.out}"
        )
        if graph["errors"]:
            print(f"{len(graph['errors'])} file(s) failed to parse")
    else:
        print(payload)


if __name__ == "__main__":
    main()
