from analyzer.blast_radius import blast_radius


def graph(edges: list[tuple[str, str]], nodes: list[str] | None = None) -> dict:
    node_ids = nodes or sorted({item for edge in edges for item in edge})
    return {
        "nodes": [{"id": node_id} for node_id in node_ids],
        "edges": [
            {"from": source, "to": target, "kind": "import", "confidence": "certain"}
            for source, target in edges
        ],
    }


def test_no_dependents() -> None:
    result = blast_radius(graph([], nodes=["app/models.py"]), "app/models.py")
    assert result == {}


def test_straight_chain() -> None:
    # service depends on models, api depends on service.
    result = blast_radius(
        graph(
            [
                ("app/service.py", "app/models.py"),
                ("app/api.py", "app/service.py"),
            ]
        ),
        "app/models.py",
    )
    assert result == {"app/service.py": 1, "app/api.py": 2}


def test_diamond_shortest_distance_wins() -> None:
    result = blast_radius(
        graph(
            [
                ("app/left.py", "app/base.py"),
                ("app/right.py", "app/base.py"),
                ("app/top.py", "app/left.py"),
                ("app/top.py", "app/right.py"),
            ]
        ),
        "app/base.py",
    )
    assert result == {
        "app/left.py": 1,
        "app/right.py": 1,
        "app/top.py": 2,
    }


def test_circular_import() -> None:
    result = blast_radius(
        graph(
            [
                ("app/a.py", "app/b.py"),
                ("app/b.py", "app/a.py"),
                ("app/c.py", "app/a.py"),
            ]
        ),
        "app/a.py",
    )
    assert result == {"app/b.py": 1, "app/c.py": 1}
    assert "app/a.py" not in result


def test_unknown_node_id() -> None:
    result = blast_radius(
        graph([("app/service.py", "app/models.py")]),
        "app/missing.py",
    )
    assert result == {}
