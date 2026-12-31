from __future__ import annotations

import json
from pathlib import Path

from traces.assemble import finish_trace, trace_is_complete
from traces.speed import SpeedBook

ROOT = Path(__file__).resolve().parents[2]
RECORDINGS = ROOT / "recordings"
LATEST = RECORDINGS / "latest.json"
MAX_SAVED_TRACES = 80


class TraceStore:
    def __init__(self) -> None:
        self.raw_spans: list[dict] = []
        self.pending: dict[str, list[dict]] = {}
        self.completed: list[dict] = []
        self.speeds = SpeedBook()
        self.recording = True

    def reset(self) -> None:
        self.raw_spans.clear()
        self.pending.clear()
        self.completed.clear()
        self.speeds = SpeedBook()
        self.recording = True

    def add_spans(self, spans: list[dict]) -> list[str]:
        ready: list[str] = []
        self.raw_spans.extend(spans)
        for span in spans:
            trace_id = str(span["traceId"])
            bucket = self.pending.setdefault(trace_id, [])
            if not any(item["spanId"] == span["spanId"] for item in bucket):
                bucket.append(span)
            if trace_is_complete(bucket) and trace_id not in ready:
                ready.append(trace_id)
        return ready

    def complete(self, trace_id: str, persist: bool = True) -> dict | None:
        spans = self.pending.pop(trace_id, None)
        if not spans:
            return None
        events = finish_trace(spans)
        nodes: dict[str, dict] = {}
        path: list[str] = []
        status = "ok"
        for event in events:
            if event["status"] == "error":
                status = "error"
            node_id = event.get("nodeId")
            if not isinstance(node_id, str) or not node_id:
                continue
            heat = float(event["heatMs"])
            nodes[node_id] = self.speeds.observe(node_id, heat)
            nodes[node_id]["status"] = event["status"]
            nodes[node_id]["selfMs"] = event["selfMs"]
            if not path or path[-1] != node_id:
                path.append(node_id)
        trace = {
            "traceId": trace_id,
            "status": status,
            "path": path,
            "nodes": nodes,
            "spans": events,
        }
        self.completed.append(trace)
        self.completed = self.completed[-MAX_SAVED_TRACES:]
        if persist and self.recording and path:
            self.save_latest()
        return trace

    def save_latest(self) -> None:
        RECORDINGS.mkdir(parents=True, exist_ok=True)
        payload = {
            "name": "latest",
            "traces": [
                {"traceId": trace["traceId"], "spans": trace["spans"]}
                for trace in self.completed
                if trace["path"]
            ],
        }
        LATEST.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def load_recording(self, name: str = "latest.json") -> list[dict]:
        path = RECORDINGS / name
        if not path.is_file():
            raise FileNotFoundError(name)
        payload = json.loads(path.read_text(encoding="utf-8"))
        traces = payload["traces"] if isinstance(payload, dict) else payload
        loaded: list[dict] = []
        for item in traces:
            spans = item["spans"] if isinstance(item, dict) else item
            raw = [
                {
                    "traceId": span["traceId"],
                    "spanId": span["spanId"],
                    "parentSpanId": span.get("parentSpanId"),
                    "nodeId": span.get("nodeId"),
                    "name": span["name"],
                    "startMs": span["startMs"],
                    "durationMs": span["durationMs"],
                    "status": span.get("status", "ok"),
                }
                for span in spans
            ]
            trace_id = str(raw[0]["traceId"]) if raw else ""
            self.pending[trace_id] = raw
            finished = self.complete(trace_id, persist=False)
            if finished:
                loaded.append(finished)
        return loaded


STORE = TraceStore()
