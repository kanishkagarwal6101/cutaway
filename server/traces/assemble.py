from __future__ import annotations

from traces.self_time import self_ms

Span = dict[str, object]


def _children(span: Span, spans: list[Span]) -> list[Span]:
    span_id = span["spanId"]
    return [child for child in spans if child.get("parentSpanId") == span_id]


def _has_node(span: Span, spans: list[Span]) -> bool:
    if span.get("nodeId"):
        return True
    return any(_has_node(child, spans) for child in _children(span, spans))


def _ranges(spans: list[Span]) -> list[tuple[float, float]]:
    ranges: list[tuple[float, float]] = []
    for span in spans:
        start = float(span["startMs"])
        ranges.append((start, start + float(span["durationMs"])))
    return ranges


def heat_ms(span: Span, spans: list[Span]) -> float:
    """Time this node owns: self time plus children that have no graph node.

    Database and framework spans have nodeId null. Their time stays with the
    function that issued them, so a slow query still colours that function.
    """
    children = _children(span, spans)
    mapped = [child for child in children if _has_node(child, spans)]
    start = float(span["startMs"])
    duration = float(span["durationMs"])
    owned = self_ms(start, duration, _ranges(mapped))
    return max(owned, 0.0)


def finish_trace(spans: list[Span]) -> list[dict[str, object]]:
    """Attach selfMs to every span in a finished trace."""
    finished: list[dict[str, object]] = []
    for span in spans:
        children = _children(span, spans)
        start = float(span["startMs"])
        duration = float(span["durationMs"])
        event = {
            "traceId": span["traceId"],
            "spanId": span["spanId"],
            "parentSpanId": span.get("parentSpanId"),
            "nodeId": span.get("nodeId"),
            "name": span["name"],
            "startMs": start,
            "durationMs": duration,
            "selfMs": self_ms(start, duration, _ranges(children)),
            "heatMs": heat_ms(span, spans),
            "status": span.get("status", "ok"),
        }
        finished.append(event)
    finished.sort(key=lambda item: (float(item["startMs"]), str(item["spanId"])))
    return finished


def trace_is_complete(spans: list[Span]) -> bool:
    return any(span.get("parentSpanId") in (None, "") for span in spans)
