from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections.abc import Sequence

from opentelemetry.sdk.trace import ReadableSpan
from opentelemetry.sdk.trace.export import SpanExporter, SpanExportResult
from opentelemetry.trace import StatusCode

from cutaway_tracer.traced import NODE_ATTR

DEFAULT_INGEST_URL = "http://127.0.0.1:8002/ingest/spans"


def _hex_id(value: int, width: int) -> str:
    return format(value, f"0{width}x")


def span_to_event(span: ReadableSpan) -> dict[str, object]:
    context = span.context
    parent = span.parent
    start_ms = (span.start_time or 0) / 1_000_000
    end_ms = (span.end_time or span.start_time or 0) / 1_000_000
    node_id = None
    if span.attributes:
        raw = span.attributes.get(NODE_ATTR)
        if isinstance(raw, str):
            node_id = raw
    status = "error" if span.status.status_code is StatusCode.ERROR else "ok"
    return {
        "traceId": _hex_id(context.trace_id, 32) if context else "",
        "spanId": _hex_id(context.span_id, 16) if context else "",
        "parentSpanId": _hex_id(parent.span_id, 16) if parent else None,
        "nodeId": node_id,
        "name": span.name,
        "startMs": start_ms,
        "durationMs": max(end_ms - start_ms, 0),
        "status": status,
    }


class CutawaySpanExporter(SpanExporter):
    """POST finished spans to Cutaway. Drop them if Cutaway is down."""

    def __init__(self, ingest_url: str | None = None, timeout_s: float = 0.4) -> None:
        self.ingest_url = ingest_url or os.environ.get(
            "CUTAWAY_INGEST_URL", DEFAULT_INGEST_URL
        )
        self.timeout_s = timeout_s

    def export(self, spans: Sequence[ReadableSpan]) -> SpanExportResult:
        payload = json.dumps({"spans": [span_to_event(span) for span in spans]}).encode()
        request = urllib.request.Request(
            self.ingest_url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_s):
                return SpanExportResult.SUCCESS
        except (urllib.error.URLError, TimeoutError, OSError):
            return SpanExportResult.SUCCESS

    def shutdown(self) -> None:
        return None
