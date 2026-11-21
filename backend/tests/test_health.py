import pytest

pytestmark = pytest.mark.api


def test_api_starts_and_serves_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
