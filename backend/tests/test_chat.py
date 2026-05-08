"""Chat endpoint integration tests (Ollama mocked so no LLM needed)."""
from unittest.mock import patch, AsyncMock

MOCK_AI_ANSWER = "Step 1: isolate x. Step 2: x = 2. Similar practice problem: ..."


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_AI_ANSWER)
def test_chat_math_question_creates_session(mock_ollama, client, auth_headers):
    resp = client.post("/api/chat", json={"content": "What is 2 + 2?"}, headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "session_id" in data
    assert isinstance(data["session_id"], int)
    assert data["message"]["role"] == "assistant"
    assert data["message"]["content"] == MOCK_AI_ANSWER


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_AI_ANSWER)
def test_chat_reuses_existing_session(mock_ollama, client, auth_headers):
    r1 = client.post("/api/chat", json={"content": "Solve x^2 = 4"}, headers=auth_headers)
    session_id = r1.json()["session_id"]

    r2 = client.post(
        "/api/chat",
        json={"content": "give me a hint", "session_id": session_id},
        headers=auth_headers,
    )
    assert r2.status_code == 200
    assert r2.json()["session_id"] == session_id


def test_chat_rejects_non_math_question(client, auth_headers):
    resp = client.post("/api/chat", json={"content": "Who is the prime minister of India?"}, headers=auth_headers)
    assert resp.status_code == 200
    content = resp.json()["message"]["content"].lower()
    assert "math" in content or "maths" in content


def test_chat_rejects_empty_message(client, auth_headers):
    resp = client.post("/api/chat", json={"content": ""}, headers=auth_headers)
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


def test_chat_rejects_whitespace_only(client, auth_headers):
    resp = client.post("/api/chat", json={"content": "   "}, headers=auth_headers)
    assert resp.status_code == 400


def test_chat_requires_auth(client):
    resp = client.post("/api/chat", json={"content": "What is 2 + 2?"})
    assert resp.status_code == 401


def test_chat_returns_404_for_unknown_session(client, auth_headers):
    resp = client.post(
        "/api/chat",
        json={"content": "Solve x + 1 = 2", "session_id": 99999},
        headers=auth_headers,
    )
    assert resp.status_code == 404


def test_chat_session_belongs_to_owner(client, db_session):
    # Create two users and verify one can't access the other's session
    r1 = client.post("/api/auth/signup", json={"email": "alice@x.com", "password": "pass123"})
    r2 = client.post("/api/auth/signup", json={"email": "bob@x.com", "password": "pass123"})
    alice_headers = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    bob_headers = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    with patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_AI_ANSWER):
        sess = client.post("/api/chat", json={"content": "2 + 2?"}, headers=alice_headers)
        session_id = sess.json()["session_id"]

    resp = client.post(
        "/api/chat",
        json={"content": "continue", "session_id": session_id},
        headers=bob_headers,
    )
    assert resp.status_code == 404


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_AI_ANSWER)
def test_list_sessions_returns_created_sessions(mock_ollama, client, auth_headers):
    client.post("/api/chat", json={"content": "What is 5 * 5?"}, headers=auth_headers)
    client.post("/api/chat", json={"content": "What is 10 / 2?"}, headers=auth_headers)

    resp = client.get("/api/chat/sessions", headers=auth_headers)
    assert resp.status_code == 200
    sessions = resp.json()
    assert len(sessions) == 2
    assert all("id" in s and "message_count" in s for s in sessions)


def test_list_sessions_empty_for_new_user(client, auth_headers):
    resp = client.get("/api/chat/sessions", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json() == []


def test_list_sessions_requires_auth(client):
    assert client.get("/api/chat/sessions").status_code == 401


@patch("app.api.routes.chat.call_ollama", new_callable=AsyncMock, return_value=MOCK_AI_ANSWER)
def test_get_session_returns_messages(mock_ollama, client, auth_headers):
    r = client.post("/api/chat", json={"content": "What is sin 30?"}, headers=auth_headers)
    session_id = r.json()["session_id"]

    resp = client.get(f"/api/chat/sessions/{session_id}", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == session_id
    assert len(data["messages"]) == 2  # user + assistant
    assert data["messages"][0]["role"] == "user"
    assert data["messages"][1]["role"] == "assistant"


def test_get_session_404_for_unknown(client, auth_headers):
    resp = client.get("/api/chat/sessions/99999", headers=auth_headers)
    assert resp.status_code == 404
