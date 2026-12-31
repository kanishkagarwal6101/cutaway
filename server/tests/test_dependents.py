from fastapi.testclient import TestClient

from analyzer.dependents import dependents_for, load_graph
from app import app

client = TestClient(app)


def test_file_dependents_match_blast_radius() -> None:
    graph = load_graph()
    response = client.get("/nodes/app/models.py/dependents")
    assert response.status_code == 200
    payload = response.json()
    assert payload["scopeId"] == "app/models.py"
    assert payload["dependents"] == dependents_for(graph, "app/models.py")
    assert payload["dependents"]
    assert "app/models.py" not in payload["dependents"]
    assert min(payload["dependents"].values()) == 1


def test_function_dependents_use_the_parent_file() -> None:
    response = client.get("/nodes/app/main.py::ask/dependents")
    assert response.status_code == 200
    payload = response.json()
    assert payload["scopeId"] == "app/main.py"
    file_payload = client.get("/nodes/app/main.py/dependents").json()
    assert payload["dependents"] == file_payload["dependents"]


def test_unknown_node_has_no_dependents() -> None:
    response = client.get("/nodes/app/missing.py/dependents")
    assert response.status_code == 200
    assert response.json()["dependents"] == {}


def test_folder_dependents_include_nested_files() -> None:
    graph = {
        "nodes": [
            {"id": "app", "kind": "folder", "parentId": None, "path": "app"},
            {"id": "app/pkg", "kind": "folder", "parentId": "app", "path": "app/pkg"},
            {
                "id": "app/pkg/models.py",
                "kind": "file",
                "parentId": "app/pkg",
                "path": "app/pkg/models.py",
            },
            {
                "id": "app/pkg/service.py",
                "kind": "file",
                "parentId": "app/pkg",
                "path": "app/pkg/service.py",
            },
            {
                "id": "tests/test_service.py",
                "kind": "file",
                "parentId": "tests",
                "path": "tests/test_service.py",
            },
        ],
        "edges": [
            {
                "from": "app/pkg/service.py",
                "to": "app/pkg/models.py",
                "kind": "import",
                "confidence": "certain",
            },
            {
                "from": "tests/test_service.py",
                "to": "app/pkg/service.py",
                "kind": "import",
                "confidence": "certain",
            },
        ],
    }
    assert dependents_for(graph, "app") == {"tests/test_service.py": 1}
    assert dependents_for(graph, "app/pkg") == {"tests/test_service.py": 1}


def test_gazette_app_folder_includes_nested_files() -> None:
    graph = load_graph()
    nested = dependents_for(graph, "app/collectors")
    folder = dependents_for(graph, "app")
    assert nested
    assert set(nested).issubset(folder)
    assert all(not node_id.startswith("app/") for node_id in folder)
