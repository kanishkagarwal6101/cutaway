from __future__ import annotations

import os
from pathlib import Path
from typing import Any


def _load_local_env() -> None:
    path = Path(__file__).resolve().parents[2] / ".env"
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip("'").strip('"')
        if key:
            os.environ.setdefault(key, value)


_load_local_env()

PROVIDER_KEYS = (
    "OPENROUTER_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "GEMINI_API_KEY",
    "GROQ_API_KEY",
    "LITELLM_API_KEY",
    "AZURE_API_KEY",
)

# Cheap tool-calling default for a small OpenRouter budget.
# gemini-2.5-flash-lite is cheaper, but it skipped tools and picked the wrong nodes.
# Override with CUTAWAY_MODEL if you want a different model.
OPENROUTER_DEFAULT_MODEL = "openrouter/openai/gpt-4o-mini"
OPENAI_DEFAULT_MODEL = "openai/gpt-4o-mini"
MAX_COMPLETION_TOKENS = 800


def model_name() -> str:
    explicit = os.environ.get("CUTAWAY_MODEL", "").strip()
    if explicit:
        return explicit
    if os.environ.get("OPENROUTER_API_KEY"):
        return OPENROUTER_DEFAULT_MODEL
    return OPENAI_DEFAULT_MODEL


def missing_key_message() -> str | None:
    if any(os.environ.get(name) for name in PROVIDER_KEYS):
        return None
    return (
        "No model API key is set. Export OPENROUTER_API_KEY, OPENAI_API_KEY, "
        "ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, or LITELLM_API_KEY. "
        "Optional: CUTAWAY_MODEL."
    )


def complete(messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> Any:
    problem = missing_key_message()
    if problem:
        raise RuntimeError(problem)
    from litellm import completion

    kwargs: dict[str, Any] = {
        "model": model_name(),
        "messages": messages,
        "tools": tools,
        "tool_choice": "auto",
        "temperature": 0,
        "max_tokens": MAX_COMPLETION_TOKENS,
        "num_retries": 2,
    }
    if os.environ.get("OPENROUTER_API_KEY") and model_name().startswith("openrouter/"):
        kwargs["api_key"] = os.environ["OPENROUTER_API_KEY"]
    return completion(**kwargs)
