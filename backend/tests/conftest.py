import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Import all models first so Base.metadata knows every table before create_all
import app.models.user  # noqa: F401
import app.models.chat  # noqa: F401
import app.models.syllabus  # noqa: F401
import app.models.progress  # noqa: F401
import app.models.topic_mastery  # noqa: F401
import app.models.flashcard  # noqa: F401
import app.models.link  # noqa: F401

from app.main import app as fastapi_app
from app.database import Base, get_db


@pytest.fixture(scope="function")
def db_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture(scope="function")
def db_session(db_engine):
    Session = sessionmaker(autocommit=False, autoflush=False, bind=db_engine)
    session = Session()
    yield session
    session.close()


@pytest.fixture(scope="function")
def client(db_session):
    def override_get_db():
        yield db_session

    fastapi_app.dependency_overrides[get_db] = override_get_db
    # Do NOT use context manager — avoids startup event touching the real SQLite file
    yield TestClient(fastapi_app, raise_server_exceptions=True)
    fastapi_app.dependency_overrides.clear()


@pytest.fixture
def auth_headers(client):
    """Sign up a test user and return its Bearer auth headers."""
    resp = client.post("/api/auth/signup", json={
        "email": "test@example.com",
        "password": "testpass123",
        "name": "Test User",
    })
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
