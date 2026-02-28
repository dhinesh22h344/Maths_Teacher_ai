# Maths Teacher AI

Your friendly maths teacher chatbot. **Maths questions are answered with step-by-step explanations.** Non-maths questions get a polite, friendly redirect asking for a maths question.

## How It Works

| User asks... | Response |
|--------------|----------|
| "What is 2+2?" | Answers with explanation |
| "Solve x² - 5x + 6 = 0" | Solves and explains |
| "What's the capital of France?" | Polite: "I'm your Maths Teacher, I only answer maths questions. Please ask me a maths question!" |

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind
- **Backend**: Python, FastAPI
- **Database**: SQLite
- **Math engine**: SymPy (calculations)
- **LLM**: OpenAI (primary) or Ollama (local)

## Quick Start

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env: add OPENAI_API_KEY=sk-... (get one at platform.openai.com) - that's it!
uvicorn app.main:app --reload --port 8000
```

### 2. LLM (choose one)

| Option | Setup | Notes |
|--------|-------|------|
| **OpenAI** (recommended) | Add `OPENAI_API_KEY=sk-...` to `backend/.env` | Works immediately, no local install |
| **Ollama** (local, free) | `ollama serve` then `ollama pull llama3:8b` | Use non-thinking models like `llama3:8b` |

**Without either:** SymPy still solves calculations (e.g. "2+2"), but explanations will show a setup message.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5174**

### 4. Docker

```bash
docker compose up --build
```

## Features

- Sign up / Log in with email (SQLite)
- Personalized greeting (Hey good morning, Dhinesh) based on time
- Upload 10th CBSE syllabus (PDF/DOCX) for better answers
- **Math-only**: non-maths questions → polite redirect
- SymPy for accurate calculations + LLM (OpenAI or Ollama) for step-by-step explanations

### Extended features (3–20)

- **Progress tracking & streaks** – Dashboard shows problems solved and daily streak
- **Topic selection** – Pick a syllabus topic before asking (e.g. Quadratic Equations)
- **Difficulty levels** – Easy / Medium / Hard for explanations and practice
- **Flashcards** – Create, review, and track cards with spaced repetition
- **Practice mode** – AI generates problems, you solve, get feedback
- **Explain styles** – Default, ELI5, or exam-style explanations
- **Voice input** – 🎤 speech-to-text (Chrome)
- **Theme toggle** – Dark, Light, High contrast
- **PWA manifest** – Installable on mobile
- **Copy button** – One-click copy for answers
- **Markdown + LaTeX** – Richer rendering of explanations
- **Suggested questions** – Clickable prompts to get started
- **Parent/Teacher dashboard** – Link students, view progress
- **Export to PDF** – Download chat sessions
- **Classroom mode** – Create classrooms, join with code
- **OpenAI or Ollama** – Use either; OpenAI works without local setup when `OPENAI_API_KEY` is set

## Troubleshooting

**"Answer not generating"** – The app needs either OpenAI or Ollama:

1. Add `OPENAI_API_KEY=sk-...` to `backend/.env` (get a key at [platform.openai.com](https://platform.openai.com)), or  
2. Run `ollama serve` and `ollama pull llama3:8b` for local AI.

Check status: `GET http://localhost:8000/api/llm-status` shows which backends are configured.
