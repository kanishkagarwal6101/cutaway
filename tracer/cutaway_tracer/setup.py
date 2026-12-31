from __future__ import annotations

from typing import Any

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

from cutaway_tracer.exporter import CutawaySpanExporter

_INSTRUMENTED = False


def instrument_app(app: Any, engine: Any | None = None) -> None:
    """Attach tracing to a FastAPI app. Never raise into the target app."""
    global _INSTRUMENTED
    if _INSTRUMENTED:
        return
    try:
        provider = TracerProvider()
        provider.add_span_processor(
            BatchSpanProcessor(
                CutawaySpanExporter(),
                schedule_delay_millis=200,
            )
        )
        trace.set_tracer_provider(provider)

        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

        FastAPIInstrumentor.instrument_app(app)

        if engine is not None:
            from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor

            SQLAlchemyInstrumentor().instrument(engine=engine)

        _INSTRUMENTED = True
    except Exception:
        return
