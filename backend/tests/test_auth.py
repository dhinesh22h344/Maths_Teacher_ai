"""Auth flow integration tests."""


def test_signup_success(client):
    resp = client.post("/api/auth/signup", json={
        "email": "new@example.com",
        "password": "password123",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "new@example.com"


def test_signup_derives_name_from_email(client):
    resp = client.post("/api/auth/signup", json={
        "email": "dhinesh21@gmail.com",
        "password": "password123",
    })
    assert resp.status_code == 200
    assert resp.json()["user"]["name"] == "Dhinesh"


def test_signup_uses_provided_name(client):
    resp = client.post("/api/auth/signup", json={
        "email": "someone@example.com",
        "password": "password123",
        "name": "Custom Name",
    })
    assert resp.status_code == 200
    assert resp.json()["user"]["name"] == "Custom Name"


def test_signup_duplicate_email_rejected(client):
    payload = {"email": "dup@example.com", "password": "password123"}
    client.post("/api/auth/signup", json=payload)
    resp = client.post("/api/auth/signup", json=payload)
    assert resp.status_code == 400
    assert "already registered" in resp.json()["detail"]


def test_signup_invalid_email_rejected(client):
    resp = client.post("/api/auth/signup", json={
        "email": "not-an-email",
        "password": "password123",
    })
    assert resp.status_code == 422


def test_login_success(client):
    client.post("/api/auth/signup", json={"email": "a@b.com", "password": "pass123"})
    resp = client.post("/api/auth/login", json={"email": "a@b.com", "password": "pass123"})
    assert resp.status_code == 200
    assert "access_token" in resp.json()


def test_login_wrong_password(client):
    client.post("/api/auth/signup", json={"email": "c@d.com", "password": "rightpass"})
    resp = client.post("/api/auth/login", json={"email": "c@d.com", "password": "wrongpass"})
    assert resp.status_code == 401
    assert "Invalid" in resp.json()["detail"]


def test_login_unknown_email(client):
    resp = client.post("/api/auth/login", json={"email": "nobody@x.com", "password": "x"})
    assert resp.status_code == 401


def test_me_returns_current_user(client, auth_headers):
    resp = client.get("/api/auth/me", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == "test@example.com"
    assert data["name"] == "Test User"
    assert "id" in data


def test_me_requires_auth(client):
    resp = client.get("/api/auth/me")
    assert resp.status_code == 401


def test_me_rejects_invalid_token(client):
    resp = client.get("/api/auth/me", headers={"Authorization": "Bearer thisisnotvalid"})
    assert resp.status_code == 401


def test_me_rejects_malformed_header(client):
    resp = client.get("/api/auth/me", headers={"Authorization": "NotBearer token"})
    assert resp.status_code == 401
