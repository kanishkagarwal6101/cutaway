from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_approve_unknown_run_is_404() -> None:
    response = client.post("/agent/runs/missing/approve")
    assert response.status_code == 404
