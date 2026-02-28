# Maths Teacher — Working Setup

## Working folder

```
maths-teacher/           ← Run commands from here (project root)
├── backend/             ← Python/FastAPI backend
├── frontend/            ← React/Vite frontend
├── WORKING.md           ← This file
└── package.json         ← Has npm scripts: backend, frontend
```

## Fix applied

- **Bug**: Missing `import json` in `backend/app/services/ollama_client.py` caused "Something went wrong" when users asked questions.
- **Fix**: Added `import json` so the streaming response is parsed correctly.

## Run the app

### Option 1: Two terminals (recommended)

**Terminal 1 — Backend:**
```bash
cd /Users/dhineshs/Documents/Codings\ and\ Learnings/maths-teacher/backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend:**
```bash
cd /Users/dhineshs/Documents/Codings\ and\ Learnings/maths-teacher/frontend
npm install
npm run dev
```

### Option 2: Root package.json scripts

From project root:
```bash
# Terminal 1
npm run backend

# Terminal 2
npm run frontend
```

### Before first run

1. **Ollama** (for AI explanations):
   ```bash
   ollama serve
   ollama pull llama3:8b
   ```

2. **Optional** — `backend/.env` for config (copy from `backend/.env.example` if needed)

## URLs

- Frontend: http://localhost:5174
- Backend API: http://localhost:8000
