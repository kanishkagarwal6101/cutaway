from traces.assemble import finish_trace, heat_ms, trace_is_complete
from traces.speed import MIN_SAMPLES, SpeedBook
from traces.store import TraceStore


def _span(**overrides):
    span = {
        "traceId": "a" * 32,
        "spanId": "b" * 16,
        "parentSpanId": None,
        "nodeId": "app/main.py::ask",
        "name": "ask",
        "startMs": 0,
        "durationMs": 40,
        "status": "ok",
    }
    span.update(overrides)
    return span


def test_finish_trace_uses_self_time_not_child_sum() -> None:
    spans = [
        _span(spanId="1" * 16, nodeId="app/main.py::ask", startMs=0, durationMs=40),
        _span(
            spanId="2" * 16,
            parentSpanId="1" * 16,
            nodeId="app/synthesis/brief.py::build_briefing",
            name="build_briefing",
            startMs=10,
            durationMs=20,
        ),
    ]
    events = {event["spanId"]: event for event in finish_trace(spans)}
    assert events["1" * 16]["selfMs"] == 20
    assert events["2" * 16]["selfMs"] == 20


def test_heat_keeps_database_time_on_the_calling_function() -> None:
    spans = [
        _span(
            spanId="1" * 16,
            nodeId="app/retrieval/claims.py::retrieve_claims",
            startMs=0,
            durationMs=40,
        ),
        _span(
            spanId="2" * 16,
            parentSpanId="1" * 16,
            nodeId=None,
            name="SELECT",
            startMs=5,
            durationMs=30,
        ),
    ]
    assert heat_ms(spans[0], spans) == 40
    events = {event["spanId"]: event for event in finish_trace(spans)}
    assert events["1" * 16]["selfMs"] == 10
    assert events["1" * 16]["heatMs"] == 40


def test_trace_is_complete_when_the_root_span_is_present() -> None:
    child = _span(spanId="2" * 16, parentSpanId="1" * 16)
    root = _span(spanId="1" * 16, parentSpanId=None)
    assert trace_is_complete([child]) is False
    assert trace_is_complete([child, root]) is True


def test_speed_says_not_enough_data_until_twenty_samples() -> None:
    book = SpeedBook()
    result = None
    for _ in range(MIN_SAMPLES - 1):
        result = book.observe("app/main.py::ask", 10)
    assert result is not None
    assert result["speed"] == "unknown"
    result = book.observe("app/main.py::ask", 10)
    assert result["speed"] == "ok"
    slow = book.observe("app/main.py::ask", 40)
    assert slow["speed"] in {"slow", "very_slow"}


def test_store_completes_a_trace_and_records_a_path() -> None:
    store = TraceStore()
    store.recording = False
    child = _span(
        spanId="2" * 16,
        parentSpanId="1" * 16,
        nodeId="app/synthesis/brief.py::build_briefing",
        startMs=10,
        durationMs=20,
    )
    root = _span(spanId="1" * 16, parentSpanId=None, startMs=0, durationMs=40)
    assert store.add_spans([child]) == []
    ready = store.add_spans([root])
    assert ready == ["a" * 32]
    trace = store.complete("a" * 32)
    assert trace is not None
    assert trace["path"] == [
        "app/main.py::ask",
        "app/synthesis/brief.py::build_briefing",
    ]
