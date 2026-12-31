from __future__ import annotations

import json
from pathlib import Path

from analyzer.analyze import analyze_repo


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def edge_pairs(graph: dict) -> set[tuple[str, str]]:
    return {(edge["from"], edge["to"]) for edge in graph["edges"]}


def test_absolute_and_relative_imports(tmp_path: Path) -> None:
    write(tmp_path / "app" / "__init__.py", "")
    write(tmp_path / "app" / "models.py", "VALUE = 1\n")
    write(
        tmp_path / "app" / "service.py",
        "from app.models import VALUE\nfrom .models import VALUE as OTHER\n",
    )

    graph = analyze_repo(tmp_path)
    pairs = edge_pairs(graph)

    assert ("app/service.py", "app/models.py") in pairs
    assert all(edge["kind"] == "import" for edge in graph["edges"])
    assert all(edge["confidence"] == "certain" for edge in graph["edges"])


def test_reexport_through_init(tmp_path: Path) -> None:
    write(tmp_path / "app" / "__init__.py", "")
    write(tmp_path / "app" / "pkg" / "__init__.py", "from .impl import VALUE\n")
    write(tmp_path / "app" / "pkg" / "impl.py", "VALUE = 1\n")
    write(tmp_path / "app" / "main.py", "from app.pkg import VALUE\n")

    graph = analyze_repo(tmp_path)
    assert ("app/main.py", "app/pkg/impl.py") in edge_pairs(graph)


def test_skips_stdlib_third_party_and_ignored_dirs(tmp_path: Path) -> None:
    write(tmp_path / "app" / "__init__.py", "")
    write(
        tmp_path / "app" / "main.py",
        "import os\nimport fastapi\nfrom app import models\n",
    )
    write(tmp_path / "app" / "models.py", "VALUE = 1\n")
    write(tmp_path / ".venv" / "lib" / "skip.py", "import app.main\n")
    write(tmp_path / "web" / "ignore.py", "import app.main\n")
    write(tmp_path / "alembic" / "env.py", "import app.main\n")

    graph = analyze_repo(tmp_path)
    files = {node["id"] for node in graph["nodes"] if node["kind"] == "file"}
    pairs = edge_pairs(graph)

    assert files == {"app/__init__.py", "app/main.py", "app/models.py"}
    assert ("app/main.py", "app/models.py") in pairs
    assert not any(target.startswith("os") for _, target in pairs)


def test_parse_error_is_reported_and_analysis_continues(tmp_path: Path) -> None:
    write(tmp_path / "app" / "__init__.py", "")
    write(tmp_path / "app" / "good.py", "from app import bad\n")
    write(tmp_path / "app" / "bad.py", "def broken(\n")

    graph = analyze_repo(tmp_path)
    files = {node["id"] for node in graph["nodes"] if node["kind"] == "file"}

    assert "app/good.py" in files
    assert "app/bad.py" in files
    assert graph["errors"]
    assert graph["errors"][0]["path"] == "app/bad.py"


def test_emits_functions_classes_and_methods(tmp_path: Path) -> None:
    write(
        tmp_path / "app" / "service.py",
        "class Store:\n"
        "    def save(self):\n"
        "        return 1\n"
        "\n"
        "def rebuild():\n"
        "    def inner():\n"
        "        return 2\n"
        "    return inner()\n",
    )

    graph = analyze_repo(tmp_path)
    symbols = {
        node["id"]: node
        for node in graph["nodes"]
        if node["kind"] in {"function", "class"}
    }

    assert symbols["app/service.py::Store"]["kind"] == "class"
    assert symbols["app/service.py::Store"]["parentId"] == "app/service.py"
    assert symbols["app/service.py::Store.save"]["kind"] == "function"
    assert symbols["app/service.py::Store.save"]["parentId"] == "app/service.py::Store"
    assert symbols["app/service.py::rebuild"]["startLine"] == 5
    assert symbols["app/service.py::rebuild.inner"]["kind"] == "function"
    assert symbols["app/service.py::rebuild"]["linesOfCode"] >= 3


def test_cli_writes_json(tmp_path: Path) -> None:
    write(tmp_path / "app" / "__init__.py", "")
    write(tmp_path / "app" / "main.py", "VALUE = 1\n")
    out = tmp_path / "graph.json"

    from analyzer.__main__ import main
    import sys

    sys.argv = ["analyzer", str(tmp_path), "-o", str(out)]
    main()
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert any(node["id"] == "app/main.py" for node in payload["nodes"])
