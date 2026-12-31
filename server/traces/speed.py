from __future__ import annotations

from collections import defaultdict, deque

MIN_SAMPLES = 20
MAX_SAMPLES = 100


def percentile(samples: list[float], pct: float) -> float:
    if not samples:
        raise ValueError("percentile needs at least one sample")
    ordered = sorted(samples)
    if len(ordered) == 1:
        return ordered[0]
    rank = (len(ordered) - 1) * pct
    low = int(rank)
    high = min(low + 1, len(ordered) - 1)
    weight = rank - low
    return ordered[low] * (1 - weight) + ordered[high] * weight


class SpeedBook:
    """Recent heat samples per node, and speed against that node's own p95."""

    def __init__(self) -> None:
        self._samples: dict[str, deque[float]] = defaultdict(
            lambda: deque(maxlen=MAX_SAMPLES)
        )

    def observe(self, node_id: str, heat_ms: float) -> dict[str, object]:
        bucket = self._samples[node_id]
        bucket.append(heat_ms)
        return self.classify(node_id, heat_ms)

    def classify(self, node_id: str, heat_ms: float) -> dict[str, object]:
        samples = list(self._samples[node_id])
        count = len(samples)
        if count < MIN_SAMPLES:
            return {
                "speed": "unknown",
                "samples": count,
                "p95Ms": None,
                "heatMs": heat_ms,
            }
        p95 = percentile(samples, 0.95)
        if heat_ms > p95 * 2:
            speed = "very_slow"
        elif heat_ms > p95:
            speed = "slow"
        else:
            speed = "ok"
        return {
            "speed": speed,
            "samples": count,
            "p95Ms": p95,
            "heatMs": heat_ms,
        }
