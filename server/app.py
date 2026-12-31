from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agent.graph import run_investigation
from agent.llm import missing_key_message
from agent.patches import PATCHES
from agent.runs import RUNS
from agent.sandbox import SandboxError, approve_patch
from faults.db import FAULT_DB, create_published_at_index, published_at_index_present
from faults.inject import INDEX_LINE
from analyzer.dependents import blast_scope, dependents_for, load_graph
from traces.store import STORE

app = FastAPI(title="Cutaway", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# Finished spans from the target app. Kept for ingest tests.
RECEIVED_SPANS = STORE.raw_spans
FLUSH_DELAY_S = 0.12


class SpanIn(BaseModel):
    traceId: str
    spanId: str
    parentSpanId: str | None = None
    nodeId: str | None = None
    name: str
    startMs: float
    durationMs: float
    status: str = Field(pattern="^(ok|error)$")


class SpanBatch(BaseModel):
    spans: list[SpanIn]


class ReplayIn(BaseModel):
    name: str = "latest.json"


class AgentAsk(BaseModel):
    question: str = Field(min_length=1)
    nodeId: str | None = None


class LiveHub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.clients.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self.clients.discard(websocket)

    async def broadcast(self, message: dict[str, Any]) -> None:
        stale: list[WebSocket] = []
        for client in list(self.clients):
            try:
                await client.send_json(message)
            except Exception:
                stale.append(client)
        for client in stale:
            self.disconnect(client)


HUB = LiveHub()
GRAPH = load_graph()
_flush_tasks: dict[str, asyncio.Task[None]] = {}


async def _flush_later(trace_id: str) -> None:
    try:
        await asyncio.sleep(FLUSH_DELAY_S)
        trace = STORE.complete(trace_id)
        if trace and trace["path"]:
            await HUB.broadcast({"type": "trace", "trace": _public_trace(trace)})
    except asyncio.CancelledError:
        return
    finally:
        current = _flush_tasks.get(trace_id)
        if current is asyncio.current_task():
            _flush_tasks.pop(trace_id, None)


def _public_trace(trace: dict[str, Any]) -> dict[str, Any]:
    return {
        "traceId": trace["traceId"],
        "status": trace["status"],
        "path": trace["path"],
        "nodes": trace["nodes"],
        "spans": trace["spans"],
    }


def _schedule_flush(trace_id: str) -> None:
    previous = _flush_tasks.get(trace_id)
    if previous:
        previous.cancel()
    _flush_tasks[trace_id] = asyncio.create_task(_flush_later(trace_id))


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/nodes/{node_id:path}/dependents")
def node_dependents(node_id: str) -> dict[str, object]:
    return {
        "nodeId": node_id,
        "scopeId": blast_scope(GRAPH, node_id),
        "dependents": dependents_for(GRAPH, node_id),
    }


@app.post("/ingest/spans")
async def ingest_spans(batch: SpanBatch) -> dict[str, int]:
    spans = [span.model_dump() for span in batch.spans]
    for trace_id in STORE.add_spans(spans):
        if FLUSH_DELAY_S <= 0:
            trace = STORE.complete(trace_id)
            if trace and trace["path"]:
                await HUB.broadcast({"type": "trace", "trace": _public_trace(trace)})
        else:
            _schedule_flush(trace_id)
    return {"accepted": len(batch.spans)}


@app.post("/replay")
async def replay(body: ReplayIn | None = None) -> dict[str, int]:
    name = body.name if body else "latest.json"
    try:
        traces = STORE.load_recording(name)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Recording not found.") from exc
    for trace in traces:
        if trace["path"]:
            await HUB.broadcast({"type": "trace", "trace": _public_trace(trace)})
            await asyncio.sleep(0.35)
    return {"replayed": len(traces)}


@app.post("/agent/runs")
async def start_agent_run(body: AgentAsk) -> dict[str, object]:
    problem = missing_key_message()
    if problem:
        raise HTTPException(status_code=503, detail=problem)
    run = RUNS.create(body.question, body.nodeId)

    async def execute() -> None:
        loop = asyncio.get_running_loop()

        def on_activity(event: dict[str, Any]) -> None:
            RUNS.add_event(run["id"], event)
            asyncio.run_coroutine_threadsafe(
                HUB.broadcast({"type": "agent", "runId": run["id"], **event}),
                loop,
            )

        try:
            result = await asyncio.to_thread(
                run_investigation,
                body.question,
                graph=GRAPH,
                store=STORE,
                node_id=body.nodeId,
                on_activity=on_activity,
                run_id=run["id"],
            )
            RUNS.finish(run["id"], result)
            await HUB.broadcast(
                {
                    "type": "agent",
                    "runId": run["id"],
                    "type_detail": "done",
                    "status": "done",
                    "answer": result.get("answer"),
                    "looks": result.get("looks"),
                    "patchId": result.get("patchId"),
                    "proposal": result.get("proposal"),
                }
            )
        except Exception as exc:
            RUNS.fail(run["id"], str(exc))
            await HUB.broadcast(
                {
                    "type": "agent",
                    "runId": run["id"],
                    "status": "error",
                    "error": str(exc),
                }
            )

    asyncio.create_task(execute())
    return {"id": run["id"], "status": "running"}


@app.get("/agent/runs/{run_id}")
def get_agent_run(run_id: str) -> dict[str, object]:
    run = RUNS.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Unknown agent run.")
    if run.get("patchId"):
        run["proposal"] = PATCHES.get(str(run["patchId"]))
    return run


def _sync_fault_index(worktree: str | None) -> None:
    if not worktree:
        return
    models = Path(worktree) / "app" / "models.py"
    if not models.is_file():
        return
    text = models.read_text(encoding="utf-8")
    if INDEX_LINE.strip() in text and not published_at_index_present():
        create_published_at_index()


@app.post("/agent/runs/{run_id}/approve")
def approve_agent_run(run_id: str) -> dict[str, object]:
    run = RUNS.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Unknown agent run.")
    patch_id = run.get("patchId")
    if not patch_id:
        raise HTTPException(status_code=400, detail="This run has no proposed patch.")
    try:
        approved = approve_patch(str(patch_id))
    except SandboxError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if approved.get("tests", {}).get("ok"):
        try:
            _sync_fault_index(approved.get("worktree"))
        except Exception:
            pass
    run["approval"] = {
        "patchId": patch_id,
        "status": approved.get("status"),
        "worktree": approved.get("worktree"),
        "tests": approved.get("tests"),
        "appliedToWorkingCopy": False,
        "faultDatabase": FAULT_DB,
    }
    run["proposal"] = PATCHES.get(str(patch_id))
    return run["approval"]


@app.websocket("/live")
async def live(websocket: WebSocket) -> None:
    await HUB.connect(websocket)
    try:
        await websocket.send_json({"type": "hello", "ok": True})
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        HUB.disconnect(websocket)
