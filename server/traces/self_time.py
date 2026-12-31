from __future__ import annotations


def self_ms(
    start_ms: float,
    duration_ms: float,
    children: list[tuple[float, float]],
) -> float:
    """Return a span's self time.

    Self time is the span duration minus the time covered by its children.
    Children can overlap, so merge their time ranges before subtracting.
    `children` is a list of (start_ms, end_ms) ranges.

    """
    parent_end = start_ms + duration_ms
    covered = 0.0
    cursor = start_ms  # everything before this is already counted

    for start, end in sorted(children):
        start = max(start, cursor)
        end = min(end, parent_end)
        if end > start:
            covered += end - start
            cursor = end

    return duration_ms - covered
