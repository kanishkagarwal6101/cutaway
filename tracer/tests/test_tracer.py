from __future__ import annotations

from cutaway_tracer.exporter import CutawaySpanExporter, span_to_event
from cutaway_tracer.traced import traced

from conftest import EXPORTER


def _memory_tracer():
    EXPORTER.clear()
    return EXPORTER


def test_traced_attaches_the_graph_node_id() -> None:
    exporter = _memory_tracer()

    @traced("app/synthesis/brief.py::build_briefing")
    def build_briefing() -> str:
        return "ok"

    assert build_briefing() == "ok"
    spans = exporter.get_finished_spans()
    assert len(spans) == 1
    event = span_to_event(spans[0])
    assert event["nodeId"] == "app/synthesis/brief.py::build_briefing"
    assert event["name"].endswith("build_briefing")
    assert event["status"] == "ok"
    assert event["durationMs"] >= 0


def test_traced_marks_errors_and_still_raises() -> None:
    exporter = _memory_tracer()

    @traced("app/main.py::ask")
    def ask() -> None:
        raise RuntimeError("boom")

    try:
        ask()
    except RuntimeError:
        pass
    else:
        raise AssertionError("ask should still raise")

    event = span_to_event(exporter.get_finished_spans()[0])
    assert event["status"] == "error"
    assert event["nodeId"] == "app/main.py::ask"


def test_exporter_drops_spans_when_cutaway_is_down() -> None:
    exporter = CutawaySpanExporter("http://127.0.0.1:9/ingest/spans", timeout_s=0.1)
    memory = _memory_tracer()

    @traced("app/main.py::health")
    def health() -> str:
        return "ok"

    health()
    result = exporter.export(memory.get_finished_spans())
    assert result.name == "SUCCESS"
