"""Progress and streak tracking integration tests."""
from unittest.mock import patch, AsyncMock

MOCK_ANSWER = "Great question! Here is the step-by-step solution..."


def test_progress_starts_at_zero(client, auth_headers):
    resp = client.get("/api/progress", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["problems_solved"] == 0
    assert data["current_streak"] == 0
    assert data["last_active_date"] is None


def test_topic_mastery_empty_for_new_user(client, auth_headers):
    resp = client.get("/api/progress/topics", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["topics"] == []


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_ANSWER)
def test_problems_solved_increments_after_chat(mock_ollama, client, auth_headers):
    client.post(
        "/api/chat",
        json={"content": "What is 2 + 2?"},
        headers=auth_headers,
    )
    resp = client.get("/api/progress", headers=auth_headers)
    assert resp.json()["problems_solved"] == 1


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_ANSWER)
def test_streak_set_to_one_on_first_activity(mock_ollama, client, auth_headers):
    client.post("/api/chat", json={"content": "Solve x + 1 = 3"}, headers=auth_headers)
    resp = client.get("/api/progress", headers=auth_headers)
    assert resp.json()["current_streak"] == 1


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_ANSWER)
def test_topic_mastery_recorded_when_topic_provided(mock_ollama, client, auth_headers):
    client.post(
        "/api/chat",
        json={"content": "Solve x^2 - 4 = 0", "topic": "Algebra"},
        headers=auth_headers,
    )
    resp = client.get("/api/progress/topics", headers=auth_headers)
    topics = {t["topic"]: t for t in resp.json()["topics"]}
    assert "Algebra" in topics
    assert topics["Algebra"]["problems_solved"] == 1


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_ANSWER)
def test_topic_mastery_accumulates_across_chats(mock_ollama, client, auth_headers):
    for _ in range(3):
        client.post(
            "/api/chat",
            json={"content": "What is sin 30?", "topic": "Trigonometry"},
            headers=auth_headers,
        )
    resp = client.get("/api/progress/topics", headers=auth_headers)
    topics = {t["topic"]: t for t in resp.json()["topics"]}
    assert topics["Trigonometry"]["problems_solved"] == 3


def test_progress_requires_auth(client):
    assert client.get("/api/progress").status_code == 401


def test_topics_requires_auth(client):
    assert client.get("/api/progress/topics").status_code == 401


def test_progress_is_isolated_per_user(client):
    r1 = client.post("/api/auth/signup", json={"email": "u1@x.com", "password": "pass123"})
    r2 = client.post("/api/auth/signup", json={"email": "u2@x.com", "password": "pass123"})
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    with patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_ANSWER):
        client.post("/api/chat", json={"content": "What is 5 + 5?"}, headers=h1)
        client.post("/api/chat", json={"content": "What is 5 + 5?"}, headers=h1)

    p1 = client.get("/api/progress", headers=h1).json()
    p2 = client.get("/api/progress", headers=h2).json()
    assert p1["problems_solved"] == 2
    assert p2["problems_solved"] == 0
