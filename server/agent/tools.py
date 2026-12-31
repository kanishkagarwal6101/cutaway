from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Callable

from agent.patches import PATCHES, PatchError
from agent.sandbox import propose_and_stage, run_proposed_tests
from analyzer.dependents import blast_scope, dependents_for

Activity = Callable[[dict[str, Any]], None]

READ_ONLY_TOOLS = ("find_nodes", "read_source", "get_dependents", "get_traces")
FIX_TOOLS = READ_ONLY_TOOLS + ("propose_patch", "run_tests")
MAX_SOURCE_LINES = 220


def _nodes(graph: dict[str, Any]) -> list[dict[str, Any]]:
    return list(graph.get("nodes") or [])


def _node(graph: dict[str, Any], node_id: str) -> dict[str, Any] | None:
    for node in _nodes(graph):
        if node.get("id") == node_id:
            return node
    return None


_STOPWORDS = {
    "a",
    "an",
    "the",
    "of",
    "for",
    "in",
    "on",
    "to",
    "and",
    "or",
    "sqlalchemy",
    "model",
    "class",
    "file",
    "function",
    "node",
    "get",
    "post",
    "put",
    "http",
    "handler",
    "fastapi",
    "query",
    "parameter",
    "gazette",
}


def find_nodes(graph: dict[str, Any], query: str, limit: int = 12) -> list[dict[str, Any]]:
    needle = query.strip().lower()
    if not needle:
        return []
    tokens = [
        token
        for token in re.findall(r"[a-z0-9_.:-]+", needle)
        if token not in _STOPWORDS and len(token) > 1
    ]
    ranked: list[tuple[int, dict[str, Any]]] = []
    for node in _nodes(graph):
        name = str(node.get("name") or "").lower()
        node_id = str(node.get("id") or "").lower()
        hay = " ".join(
            str(node.get(key) or "") for key in ("id", "name", "path", "kind")
        ).lower()
        score = 0
        if needle in hay:
            score += 10
        if name == needle or name in tokens:
            score += 50
        for token in tokens:
            if name == token or node_id.endswith(f"::{token}"):
                score += 30
            elif token in name:
                score += 5
            elif token in hay:
                score += 1
        if score <= 0:
            continue
        ranked.append(
            (
                score,
                {
                    "id": node["id"],
                    "kind": node.get("kind"),
                    "name": node.get("name"),
                    "path": node.get("path"),
                    "startLine": node.get("startLine"),
                    "endLine": node.get("endLine"),
                },
            )
        )
    ranked.sort(key=lambda item: (-item[0], str(item[1]["id"])))
    return [item[1] for item in ranked[:limit]]


def read_source(graph: dict[str, Any], node_id: str) -> dict[str, Any]:
    node = _node(graph, node_id)
    if node is None:
        return {"error": f"Unknown node {node_id}."}
    root = Path(str(graph.get("root") or "")).resolve()
    rel = str(node.get("path") or "")
    if not root or not rel or Path(rel).is_absolute() or ".." in Path(rel).parts:
        return {"error": "Source path is not readable."}
    path = (root / rel).resolve()
    try:
        path.relative_to(root)
    except ValueError:
        return {"error": "Source path is not readable."}
    if not path.is_file():
        return {"error": f"Source file {rel} is missing."}
    lines = path.read_text(encoding="utf-8").splitlines()
    start = int(node.get("startLine") or 1)
    end = int(node.get("endLine") or len(lines) or 1)
    start = max(1, start)
    end = min(len(lines), max(start, end))
    truncated = False
    if end - start + 1 > MAX_SOURCE_LINES:
        end = start + MAX_SOURCE_LINES - 1
        truncated = True
    excerpt = [
        {"line": number, "text": lines[number - 1]}
        for number in range(start, end + 1)
    ]
    payload = {
        "nodeId": node_id,
        "path": rel,
        "startLine": start,
        "endLine": end,
        "lines": excerpt,
    }
    if truncated:
        payload["truncated"] = True
        payload["note"] = (
            f"Showing the first {MAX_SOURCE_LINES} lines. "
            "Ask for a function or class node to read a smaller span."
        )
    return payload


def get_dependents(graph: dict[str, Any], node_id: str) -> dict[str, Any]:
    known_ids = {node.get("id") for node in _nodes(graph)}
    edge_ids = {edge.get("from") for edge in graph.get("edges") or []} | {
        edge.get("to") for edge in graph.get("edges") or []
    }
    if node_id not in known_ids and node_id not in edge_ids:
        return {
            "nodeId": node_id,
            "scopeId": node_id,
            "dependents": {},
            "error": "Unknown node.",
        }
    return {
        "nodeId": node_id,
        "scopeId": blast_scope(graph, node_id),
        "dependents": dependents_for(graph, node_id),
    }


def get_traces(store: Any, node_id: str, limit: int = 12) -> dict[str, Any]:
    matches: list[dict[str, Any]] = []
    for trace in reversed(store.completed):
        nodes = trace.get("nodes") or {}
        path = trace.get("path") or []
        hit = node_id in nodes or node_id in path or any(
            str(item).startswith(f"{node_id}::") or str(item).startswith(f"{node_id}/")
            for item in list(nodes) + list(path)
        )
        if not hit:
            continue
        sample = nodes.get(node_id) or next(
            (
                nodes[key]
                for key in nodes
                if str(key).startswith(f"{node_id}::") or str(key).startswith(f"{node_id}/")
            ),
            None,
        )
        matches.append(
            {
                "traceId": trace.get("traceId"),
                "status": trace.get("status"),
                "path": path,
                "node": sample,
            }
        )
        if len(matches) >= limit:
            break
    if not matches:
        return {
            "nodeId": node_id,
            "traces": [],
            "note": "No recent traces for this node. Say that the timing evidence is missing.",
        }
    return {"nodeId": node_id, "traces": matches}


TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "find_nodes",
            "description": "Search the code graph by a short file, function, class, or folder name such as Claim, claims, or db.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string"}},
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_source",
            "description": "Read source for a graph node id.",
            "parameters": {
                "type": "object",
                "properties": {"node_id": {"type": "string"}},
                "required": ["node_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_dependents",
            "description": "Return blast-radius dependents and distances for a node.",
            "parameters": {
                "type": "object",
                "properties": {"node_id": {"type": "string"}},
                "required": ["node_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_traces",
            "description": "Return recent timings and errors for a node.",
            "parameters": {
                "type": "object",
                "properties": {"node_id": {"type": "string"}},
                "required": ["node_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "propose_patch",
            "description": "Propose a unified diff. Nothing is applied until the user approves.",
            "parameters": {
                "type": "object",
                "properties": {
                    "diff": {"type": "string"},
                    "reason": {"type": "string"},
                },
                "required": ["diff", "reason"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "run_tests",
            "description": "Run the test suite in Docker against a proposed patch. Does not edit the working copy.",
            "parameters": {
                "type": "object",
                "properties": {"patch_id": {"type": "string"}},
                "required": ["patch_id"],
            },
        },
    },
]


def looked_node_id(name: str, arguments: dict[str, Any], result: Any) -> str | None:
    if name in {"read_source", "get_dependents", "get_traces"}:
        node_id = arguments.get("node_id")
        return str(node_id) if node_id else None
    if name == "find_nodes" and isinstance(result, list) and result:
        first = result[0]
        if isinstance(first, dict) and first.get("id"):
            return str(first["id"])
    return None


def run_tool(
    name: str,
    arguments: dict[str, Any],
    *,
    graph: dict[str, Any],
    store: Any,
    run_id: str | None = None,
    allow_fix: bool = True,
) -> Any:
    allowed = FIX_TOOLS if allow_fix else READ_ONLY_TOOLS
    if name not in allowed:
        return {"error": f"Tool {name} is not available."}
    if name == "find_nodes":
        return find_nodes(graph, str(arguments.get("query") or ""))
    if name == "read_source":
        return read_source(graph, str(arguments.get("node_id") or ""))
    if name == "get_dependents":
        return get_dependents(graph, str(arguments.get("node_id") or ""))
    if name == "get_traces":
        return get_traces(store, str(arguments.get("node_id") or ""))
    if name == "propose_patch":
        try:
            return propose_and_stage(
                str(arguments.get("diff") or ""),
                str(arguments.get("reason") or ""),
                run_id=run_id,
            )
        except PatchError as exc:
            return {"error": str(exc)}
    if name == "run_tests":
        patch_id = str(arguments.get("patch_id") or "")
        if not patch_id:
            current = PATCHES.for_run(run_id) if run_id else None
            patch_id = str(current["id"]) if current else ""
        if not patch_id:
            return {"error": "No proposed patch to test."}
        return run_proposed_tests(patch_id)
    return {"error": f"Unknown tool {name}."}
