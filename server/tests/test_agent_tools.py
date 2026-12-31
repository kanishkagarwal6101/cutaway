from analyzer.dependents import load_graph
from agent.tools import find_nodes, get_dependents, get_traces, read_source, run_tool
from traces.store import TraceStore


GRAPH = load_graph()


def test_find_nodes_locates_models() -> None:
    hits = find_nodes(GRAPH, "models.py")
    assert any(hit["id"] == "app/models.py" for hit in hits)


def test_find_nodes_matches_a_phrase_query() -> None:
    hits = find_nodes(GRAPH, "Claim SQLAlchemy model")
    assert hits[0]["id"] == "app/models.py::Claim"


def test_find_nodes_ranks_the_claims_handler() -> None:
    hits = find_nodes(GRAPH, "GET /claims")
    assert hits[0]["id"] == "app/main.py::claims"


def test_read_source_returns_claim_class() -> None:
    payload = read_source(GRAPH, "app/models.py::Claim")
    text = "\n".join(line["text"] for line in payload["lines"])
    assert "class Claim" in text
    assert payload["path"] == "app/models.py"


def test_read_source_caps_long_files() -> None:
    payload = read_source(GRAPH, "app/models.py")
    assert payload["truncated"] is True
    assert len(payload["lines"]) == 220
    assert payload["endLine"] == 220


def test_read_source_rejects_escape() -> None:
    payload = read_source(GRAPH, "../etc/passwd")
    assert "error" in payload


def test_get_dependents_uses_blast_radius() -> None:
    payload = get_dependents(GRAPH, "app/models.py")
    assert payload["dependents"]
    assert "app/models.py" not in payload["dependents"]
    assert min(payload["dependents"].values()) == 1


def test_get_traces_says_when_evidence_is_missing() -> None:
    store = TraceStore()
    payload = get_traces(store, "app/models.py")
    assert payload["traces"] == []
    assert "missing" in payload["note"]


def test_write_tools_are_rejected_in_read_only_mode() -> None:
    result = run_tool(
        "propose_patch",
        {"diff": "x", "reason": "y"},
        graph=GRAPH,
        store=TraceStore(),
        allow_fix=False,
    )
    assert "not available" in result["error"]


def test_propose_patch_rejects_test_edits() -> None:
    diff = """diff --git a/tests/test_health.py b/tests/test_health.py
--- a/tests/test_health.py
+++ b/tests/test_health.py
@@ -1,1 +1,1 @@
-from fastapi.testclient import TestClient
+from fastapi.testclient import TestClient as Client
"""
    result = run_tool(
        "propose_patch",
        {"diff": diff, "reason": "make tests pass"},
        graph=GRAPH,
        store=TraceStore(),
    )
    assert "tests" in result["error"]
