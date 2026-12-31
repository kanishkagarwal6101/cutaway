from agent.llm import OPENROUTER_DEFAULT_MODEL, missing_key_message, model_name


def test_openrouter_key_counts_as_a_model_key(monkeypatch) -> None:
    for name in (
        "OPENROUTER_API_KEY",
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "LITELLM_API_KEY",
        "AZURE_API_KEY",
        "CUTAWAY_MODEL",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    assert missing_key_message() is None
    assert model_name() == OPENROUTER_DEFAULT_MODEL


def test_cutaway_model_overrides_the_openrouter_default(monkeypatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setenv("CUTAWAY_MODEL", "openrouter/openai/gpt-4o-mini")
    assert model_name() == "openrouter/openai/gpt-4o-mini"
