"""LLM client: OpenAI (primary when key set) or Ollama (local)."""
import json
import httpx
from app.config import settings

# Reused across requests to avoid connection setup overhead
_http_client: httpx.AsyncClient | None = None


def _get_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None:
        _http_client = httpx.AsyncClient(timeout=120.0)  # 2 min for Ollama cold start + generation
    return _http_client

NON_MATH_MESSAGE = (
    "Hi! I'm your Maths Teacher, and I'd be happy to help—but I only answer mathematics questions. "
    "I can help with algebra, geometry, trigonometry, statistics, calculus, and other maths topics. "
    "Please ask me a maths question anytime—I'm here to help you learn!"
)

OLLAMA_DOWN_MESSAGE = (
    "The AI explanation service (Ollama) is not running on your machine. "
    "Please start Ollama with `ollama serve` and ensure the model is available (`ollama pull llama3:8b`). "
    "Or set OPENAI_API_KEY in backend/.env to use OpenAI instead—no local setup needed."
)


async def _call_openai(prompt: str, system_prompt: str | None) -> str | None:
    """Call OpenAI API. Returns None on failure."""
    if not settings.openai_api_key or not settings.openai_api_key.strip():
        return None
    try:
        import openai
        client = openai.AsyncOpenAI(api_key=settings.openai_api_key.strip())
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            max_tokens=2000,
        )
        return (resp.choices[0].message.content or "").strip()
    except Exception:
        return None


async def _call_groq(prompt: str, system_prompt: str | None) -> str | None:
    """Call Groq API (OpenAI-compatible). Returns None on failure."""
    if not settings.groq_api_key or not settings.groq_api_key.strip():
        return None
    try:
        import openai
        client = openai.AsyncOpenAI(
            api_key=settings.groq_api_key.strip(),
            base_url="https://api.groq.com/openai/v1",
        )
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        resp = await client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            max_tokens=2000,
        )
        return (resp.choices[0].message.content or "").strip()
    except Exception:
        return None


async def _stream_groq(prompt: str, system_prompt: str | None):
    """Stream Groq response. Yields text chunks."""
    if not settings.groq_api_key or not settings.groq_api_key.strip():
        return
    try:
        import openai
        client = openai.AsyncOpenAI(
            api_key=settings.groq_api_key.strip(),
            base_url="https://api.groq.com/openai/v1",
        )
        messages = [{"role": "user", "content": prompt}]
        if system_prompt:
            messages.insert(0, {"role": "system", "content": system_prompt})
        stream = await client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            max_tokens=2000,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except Exception:
        pass


async def _call_ollama_inner(prompt: str, system_prompt: str | None) -> str | None:
    """Call Ollama API. Returns None on connection/model/empty/thinking error."""
    try:
        client = _get_client()
        url = f"{settings.ollama_base_url.rstrip('/')}/api/generate"
        payload = {
            "model": settings.ollama_model,
            "prompt": prompt,
            "stream": False,
            "think": False,
            "options": {
                "num_predict": settings.ollama_max_tokens,
                "num_ctx": settings.ollama_num_ctx,
            },
        }
        if system_prompt:
            payload["system"] = system_prompt
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
        text = (data.get("response") or "").strip()
        if text.lower().startswith("thinking") or not text:
            return None
        return text
    except Exception:
        return None


async def call_ollama(prompt: str, system_prompt: str | None = None) -> str:
    """Call LLM: Groq first, then OpenAI, then Ollama. Returns answer or helpful error."""
    # Try Groq first (fastest — free tier available at console.groq.com)
    if settings.groq_api_key and settings.groq_api_key.strip():
        result = await _call_groq(prompt, system_prompt)
        if result:
            return result
    # Try OpenAI next
    if settings.openai_api_key and settings.openai_api_key.strip():
        result = await _call_openai(prompt, system_prompt)
        if result:
            return result
    # Try Ollama
    result = await _call_ollama_inner(prompt, system_prompt)
    if result:
        return result
    return OLLAMA_DOWN_MESSAGE


async def _stream_openai(prompt: str, system_prompt: str | None):
    """Stream OpenAI response. Yields text chunks."""
    if not settings.openai_api_key or not settings.openai_api_key.strip():
        return
    try:
        import openai
        client = openai.AsyncOpenAI(api_key=settings.openai_api_key.strip())
        messages = [{"role": "user", "content": prompt}]
        if system_prompt:
            messages.insert(0, {"role": "system", "content": system_prompt})
        stream = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            max_tokens=2000,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except Exception:
        pass


async def call_ollama_stream(prompt: str, system_prompt: str | None = None):
    """Stream LLM response: Groq first, then OpenAI, then Ollama. Yields text chunks."""
    # Try Groq first (fastest)
    if settings.groq_api_key and settings.groq_api_key.strip():
        full = []
        async for chunk in _stream_groq(prompt, system_prompt):
            full.append(chunk)
            yield chunk
        if full:
            return
    # Try OpenAI next
    if settings.openai_api_key and settings.openai_api_key.strip():
        full = []
        async for chunk in _stream_openai(prompt, system_prompt):
            full.append(chunk)
            yield chunk
        if full:
            return
    # Fall back to Ollama streaming
    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            url = f"{settings.ollama_base_url.rstrip('/')}/api/generate"
            payload = {
                "model": settings.ollama_model,
                "prompt": prompt,
                "stream": True,
                "think": False,  # Disable reasoning mode so model answers directly
                "options": {
                    "num_predict": settings.ollama_max_tokens,
                    "num_ctx": settings.ollama_num_ctx,
                },
            }
            if system_prompt:
                payload["system"] = system_prompt
            async with client.stream("POST", url, json=payload) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        data = json.loads(line)
                        # Only yield response content; skip thinking chunks
                        chunk = data.get("response", "")
                        # discard thinking placeholders that some models emit
                        if chunk and not chunk.strip().lower().startswith("thinking"):
                            yield chunk
                        if data.get("done"):
                            break
                    except json.JSONDecodeError:
                        pass
    except httpx.ConnectError:
        result = await _call_openai(prompt, system_prompt)
        for c in (result if result else OLLAMA_DOWN_MESSAGE):
            yield c
    except httpx.HTTPStatusError as e:
        result = await _call_openai(prompt, system_prompt)
        if result:
            for c in result:
                yield c
        else:
            msg = f"The AI service returned an error (status {e.response.status_code}). Make sure the model is available: run `ollama pull llama3:8b`."
            yield msg
    except Exception as e:
        result = await _call_openai(prompt, system_prompt)
        if result:
            for c in result:
                yield c
        else:
            yield f"I couldn't process that request. Error: {str(e)}. Make sure Ollama is running (`ollama serve`) and the model is pulled (`ollama pull llama3:8b`)."


def build_math_system_prompt(
    syllabus_text: str | None,
    difficulty: str | None = None,
    explain_style: str | None = None,
    topic: str | None = None,
) -> str:
    parts = [
        "You are a professional Maths Teacher AI for 10th CBSE (NCERT Class 10) students. "
        "Align answers with the NCERT Mathematics textbook structure and CBSE board exam format. "
        "When relevant, reference chapter names (e.g. Real Numbers, Polynomials, Quadratic Equations, Trigonometry). "
        "For exam-style answers, use proper notation, clear steps, and what examiners expect. "
        "You ONLY answer mathematics questions. If the user asks anything unrelated to maths "
        "(e.g. science, history, general knowledge, coding, etc.), politely reply that you focus only on maths and ask them to ask a maths question. "
        "Be clear, step-by-step, and use simple language. When solving problems, show your working. "
        "Use LaTeX for maths: wrap inline math in $...$ (e.g. $x^2 + 1$) and display math in $$...$$ (e.g. $$\\frac{a}{b}$$). "
        "For geometry or relationships, you may include Mermaid diagrams in fenced code blocks (```mermaid ... ```)."
    ]
    if difficulty == "easy":
        parts.append("Use very simple language and break down steps into small, easy parts. Avoid jargon.")
    elif difficulty == "hard":
        parts.append("You may include more advanced insights and shortcuts. Assume the student is comfortable with basics.")
    if explain_style == "eli5":
        parts.append("Explain like the student is 5 years old—use analogies, simple words, and avoid technical terms.")
    elif explain_style == "exam":
        parts.append("Format your answer for exam readiness: clear steps, proper notation, and what markers look for.")
    if topic:
        parts.append(f"Focus on the topic: {topic}.")
    if syllabus_text:
        parts.append(f"\n\nRelevant syllabus context:\n{syllabus_text[:4000]}")
    return "\n".join(parts)
