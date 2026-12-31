from fastapi.testclient import TestClient

from agent.llm import missing_key_message
from app import app

client = TestClient(app)


def test_agent_run_requires_a_model_key(monkeypatch) -> None:
    for name in (
        "OPENROUTER_API_KEY",
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "LITELLM_API_KEY",
        "AZURE_API_KEY",
    ):
        monkeypatch.delenv(name, raising=False)
    assert missing_key_message()
    response = client.post("/agent/runs", json={"question": "Where is Claim defined?"})
    assert response.status_code == 503
    assert "API key" in response.json()["detail"]


def test_unknown_agent_run_is_404() -> None:
    response = client.get("/agent/runs/missing")
    assert response.status_code == 404
