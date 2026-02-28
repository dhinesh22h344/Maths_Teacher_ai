"""Maths Teacher AI - FastAPI backend."""
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import engine, Base, run_migrations
from app.api.routes import auth, syllabus, chat, progress, flashcards, practice, parent, export

app = FastAPI(title=settings.app_name, version="1.0.0")

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(syllabus.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(progress.router, prefix="/api")
app.include_router(flashcards.router, prefix="/api")
app.include_router(practice.router, prefix="/api")
app.include_router(parent.router, prefix="/api")
app.include_router(export.router, prefix="/api")


@app.on_event("startup")
def on_startup():
    run_migrations()
    Base.metadata.create_all(bind=engine)


@app.get("/")
def root():
    return {"app": settings.app_name, "docs": "/docs"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/llm-status")
def llm_status():
    """Report which LLM backend is available. Helps troubleshoot 'answer not generating'."""
    from app.config import settings
    has_openai = bool(settings.openai_api_key and settings.openai_api_key.strip())
    return {
        "openai_configured": has_openai,
        "ollama_url": settings.ollama_base_url,
        "ollama_model": settings.ollama_model,
        "hint": (
            "Set OPENAI_API_KEY in backend/.env for cloud AI (no local setup). "
            "Or run `ollama serve` and `ollama pull llama3:8b` for local AI."
        ),
    }
