from __future__ import annotations

import json
from pathlib import Path

from analyzer.blast_radius import Graph, blast_radius

GRAPH_PATH = Path(__file__).resolve().parents[2] / "web" / "public" / "graph.json"


def load_graph(path: Path = GRAPH_PATH) -> Graph:
    return json.loads(path.read_text(encoding="utf-8"))


def _nodes_by_id(graph: Graph) -> dict[str, dict]:
    return {node["id"]: node for node in graph.get("nodes", [])}


def blast_scope(graph: Graph, node_id: str) -> str:
    """Functions have no import edges, so use the parent file for blast radius."""
    node = _nodes_by_id(graph).get(node_id)
    if not node:
        return node_id
    if node.get("kind") in {"function", "class"}:
        return str(node.get("path") or node_id)
    return node_id


def _files_in_folder(graph: Graph, folder_id: str) -> list[str]:
    prefix = f"{folder_id}/"
    return [
        item["id"]
        for item in graph.get("nodes", [])
        if item.get("kind") == "file"
        and (
            item.get("parentId") == folder_id
            or str(item.get("id", "")).startswith(prefix)
        )
    ]


def dependents_for(graph: Graph, node_id: str) -> dict[str, int]:
    nodes = _nodes_by_id(graph)
    node = nodes.get(node_id)
    if node and node.get("kind") == "folder":
        seeds = _files_in_folder(graph, node_id)
        merged: dict[str, int] = {}
        seed_ids = set(seeds)
        for seed in seeds:
            for dependent, distance in blast_radius(graph, seed).items():
                if dependent in seed_ids:
                    continue
                current = merged.get(dependent)
                if current is None or distance < current:
                    merged[dependent] = distance
        return merged
    return blast_radius(graph, blast_scope(graph, node_id))
