from __future__ import annotations

from collections import defaultdict, deque
from typing import TypedDict


class GraphNode(TypedDict):
    id: str
    kind: str
    name: str
    parentId: str | None
    path: str
    startLine: int
    endLine: int
    linesOfCode: int


class Graph(TypedDict, total=False):
    root: str
    nodes: list[GraphNode]
    edges: list[dict[str, str]]
    errors: list[dict[str, str]]


def blast_radius(graph: Graph, node_id: str) -> dict[str, int]:
    """Return every node that depends on node_id, with its distance.

    Direct dependents have distance 1. node_id itself is not included.
    Must handle circular imports.

    Edge direction: A -> B means A depends on B. Changing B can break A.
    Each edge in graph["edges"] uses "from" and "to" keys.


    """
    dependents: defaultdict[str, list[str]] = defaultdict(list)
    for edge in graph["edges"]:
        dependents[edge["to"]].append(edge["from"])

    distances = {node_id: 0}
    queue = deque([node_id])

    while queue:
        current = queue.popleft()
        for dependent in dependents[current]:
            if dependent not in distances:
                distances[dependent] = distances[current] + 1
                queue.append(dependent)

    del distances[node_id]
    return distances
