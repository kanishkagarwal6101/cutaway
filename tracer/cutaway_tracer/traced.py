from __future__ import annotations

from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

from opentelemetry import trace
from opentelemetry.trace import Status, StatusCode

P = ParamSpec("P")
R = TypeVar("R")

NODE_ATTR = "cutaway.node_id"


def traced(node_id: str) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """Start a span for this function and attach the matching graph node id."""

    def decorate(fn: Callable[P, R]) -> Callable[P, R]:
        @wraps(fn)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            tracer = trace.get_tracer("cutaway")
            with tracer.start_as_current_span(fn.__qualname__) as span:
                span.set_attribute(NODE_ATTR, node_id)
                try:
                    return fn(*args, **kwargs)
                except Exception as exc:
                    span.set_status(Status(StatusCode.ERROR, str(exc)))
                    span.record_exception(exc)
                    raise

        return wrapper

    return decorate
