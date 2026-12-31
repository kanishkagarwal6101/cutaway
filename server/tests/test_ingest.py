from fastapi.testclient import TestClient

from app import RECEIVED_SPANS, app
from traces.store import STORE

client = TestClient(app)


def setup_function() -> None:
    STORE.reset()
    RECEIVED_SPANS.clear()


def _span(**overrides):
    span = {
        "traceId": "a" * 32,
        "spanId": "b" * 16,
        "parentSpanId": None,
        "nodeId": "app/main.py::ask",
        "name": "ask",
        "startMs": 10,
        "durationMs": 25,
        "status": "ok",
    }
    span.update(overrides)
    return span


def test_health() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ingest_accepts_a_span_batch() -> None:
    response = client.post("/ingest/spans", json={"spans": [_span()]})
    assert response.status_code == 200
    assert response.json() == {"accepted": 1}
    assert RECEIVED_SPANS[0]["nodeId"] == "app/main.py::ask"


def test_ingest_completes_a_trace_when_the_root_arrives(monkeypatch) -> None:
    monkeypatch.setattr("app.FLUSH_DELAY_S", 0)
    child = _span(
        spanId="c" * 16,
        parentSpanId="b" * 16,
        nodeId="app/synthesis/brief.py::build_briefing",
        name="build_briefing",
        startMs=12,
        durationMs=10,
    )
    response = client.post("/ingest/spans", json={"spans": [child, _span()]})
    assert response.status_code == 200
    assert STORE.completed
    assert STORE.completed[0]["path"] == [
        "app/main.py::ask",
        "app/synthesis/brief.py::build_briefing",
    ]
    assert STORE.completed[0]["spans"][0]["selfMs"] >= 0


def test_replay_missing_recording_is_404(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr("traces.store.RECORDINGS", tmp_path)
    response = client.post("/replay", json={"name": "latest.json"})
    assert response.status_code == 404
