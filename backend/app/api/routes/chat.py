import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.models.syllabus import SyllabusDocument
from app.models.chat import ChatSession, ChatMessage
from app.schemas.chat import (
    ChatMessageCreate,
    ChatResponse,
    ChatMessageResponse,
    SessionSummary,
    SessionWithMessages,
)
from app.auth import get_current_user_required
from app.services.math_filter import is_math_query, is_followup_query
from app.services.sympy_engine import get_sympy_result
from app.services.ollama_client import call_ollama, call_ollama_stream, NON_MATH_MESSAGE, OLLAMA_DOWN_MESSAGE, build_math_system_prompt
from app.services.progress_service import record_activity
from app.services.syllabus_intent import is_syllabus_list_query, is_topic_from_syllabus_query, is_syllabus_content_question

router = APIRouter(prefix="/chat", tags=["chat"])


def get_user_syllabus(db: Session, user_id: int) -> str | None:
    doc = db.query(SyllabusDocument).filter(SyllabusDocument.user_id == user_id).order_by(SyllabusDocument.id.desc()).first()
    return doc.content if doc else None


@router.post("", response_model=ChatResponse)
async def chat(
    body: ChatMessageCreate,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    if not body.content or not body.content.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    session_id = body.session_id
    if session_id is None:
        sess = ChatSession(user_id=user.id)
        db.add(sess)
        db.commit()
        db.refresh(sess)
        session_id = sess.id
    else:
        sess = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == user.id).first()
        if not sess:
            raise HTTPException(status_code=404, detail="Session not found")

    # Save user message
    user_msg = ChatMessage(session_id=session_id, role="user", content=body.content.strip())
    db.add(user_msg)
    sess.updated_at = datetime.now(timezone.utc)
    db.commit()

    # Determine response
    syllabus = get_user_syllabus(db, user.id)

    diff = (body.difficulty or "").lower() if body.difficulty else None
    style = (body.explain_style or "").lower() if body.explain_style else None
    topic = body.topic or None

    # Topic-specific: "tell me about trigonometry", "what's in the syllabus about algebra"
    if is_topic_from_syllabus_query(body.content):
        if not syllabus:
            response_text = "Please upload your syllabus first using the link above. Once uploaded, I can tell you about any specific topic from it."
        else:
            system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
            prompt = (
                f"Student asked: {body.content}\n\n"
                "The student is asking about a specific topic from their syllabus. "
                "Using the syllabus context above, extract and explain that topic clearly. "
                "Focus on what the syllabus covers for this topic. Be concise and syllabus-aligned."
            )
            response_text = await call_ollama(prompt, system_prompt=system_prompt)

    # Syllabus list: user asked "syllabus", "show syllabus", etc.
    elif is_syllabus_list_query(body.content):
        if not syllabus:
            response_text = "You haven't uploaded a syllabus yet. Please upload your syllabus using the 'Upload 10th CBSE syllabus' link above—I'll use it to give you better, syllabus-aligned answers."
        else:
            max_chars = 12000
            content = syllabus[:max_chars]
            if len(syllabus) > max_chars:
                content += "\n\n... (syllabus truncated; ask about a specific topic for more detail)"
            response_text = f"Here's your syllabus:\n\n{content}"

    else:
        prev = (
            db.query(ChatMessage)
            .filter(ChatMessage.session_id == session_id, ChatMessage.id < user_msg.id)
            .order_by(ChatMessage.id.desc())
            .limit(10)
            .all()
        )
        has_history = len(prev) > 0
        is_followup = has_history and is_followup_query(body.content)
        if not is_math_query(body.content) and not is_followup:
            # If user has syllabus and asks something that could be about syllabus content,
            # answer using syllabus instead of refusing
            if syllabus and is_syllabus_content_question(body.content):
                system_prompt = build_math_system_prompt(syllabus)
                prompt = (
                    f"Student asked: {body.content}\n\n"
                    "The student is asking about their syllabus. Using the syllabus context above, "
                    "answer their question clearly. Focus on what the syllabus covers. "
                    "Be concise and helpful."
                )
                response_text = await call_ollama(prompt, system_prompt=system_prompt)
            else:
                response_text = NON_MATH_MESSAGE
        elif is_followup:
            prev = list(reversed(prev))  # chronological order
            convo = "\n".join(
                f"{'Student' if m.role == 'user' else 'Teacher'}: {m.content}" for m in prev
            )
            system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
            prompt = (
                f"Conversation so far:\n{convo}\n\n"
                f"Student just said: {body.content}\n\n"
                "The student is asking a follow-up (doubt, hint, or clarification) about the previous maths problem. "
                "Respond helpfully—give a hint if they asked for one, or clarify their doubt. "
                "Be concise and supportive."
            )
            response_text = await call_ollama(prompt, system_prompt=system_prompt)
        else:
            sympy_result = get_sympy_result(body.content)
            system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
            if sympy_result:
                prompt = (
                    f"Student asked: {body.content}\n\n"
                    f"Using our calculation engine, the answer is: {sympy_result}\n\n"
                    "Explain this result clearly and step-by-step to a 10th grade student.\n\n"
                    "After your explanation, add:\n"
                    "1. A section 'Similar practice problem:' with ONE similar maths problem (same concept, different numbers) for the student to try.\n"
                    "2. End with: 'Any doubts? Need a hint? Just ask!'"
                )
            else:
                prompt = (
                    f"Student asked: {body.content}\n\n"
                    "Answer this maths question clearly with step-by-step explanation.\n\n"
                    "After your explanation, add:\n"
                    "1. A section 'Similar practice problem:' with ONE similar maths problem (same concept, different numbers) for the student to try.\n"
                    "2. End with: 'Any doubts? Need a hint? Just ask!'"
                )
            response_text = await call_ollama(prompt, system_prompt=system_prompt)

    # if the model somehow returns an empty string, give a helpful prompt
    if not response_text.strip():
        response_text = (
            "Sorry, the AI service didn't produce an answer. "
            "This can happen if you're using a thinking model or if reasoning mode is enabled. "
            "Try switching to a non-thinking model or restarting the backend."
        )
    # Replace cryptic Ollama error messages with user-friendly text
    err_indicators = ("not running", "please start ollama", "ollama is not", "connection refused", "connect econnrefused")
    if any(i in response_text.lower() for i in err_indicators):
        response_text = OLLAMA_DOWN_MESSAGE

    assistant_msg = ChatMessage(session_id=session_id, role="assistant", content=response_text)
    db.add(assistant_msg)
    sess.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(assistant_msg)

    # Record progress for math questions
    is_error = any(i in response_text.lower() for i in err_indicators)
    if response_text != NON_MATH_MESSAGE and not is_error:
        record_activity(db, user.id, topic=topic)

    return ChatResponse(
        message=ChatMessageResponse(
            id=assistant_msg.id,
            role=assistant_msg.role,
            content=assistant_msg.content,
        ),
        session_id=session_id,
    )


async def _stream_sse(generator, session_id: int):
    """Yield SSE-formatted lines from a string generator."""
    async for chunk in generator:
        if chunk == "\x00":
            continue  # Skip internal done marker
        yield f"data: {json.dumps({'chunk': chunk})}\n\n"
    yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"


@router.post("/stream")
async def chat_stream(
    body: ChatMessageCreate,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Stream chat response via Server-Sent Events. Same logic as /chat but streams the assistant reply."""
    if not body.content or not body.content.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    session_id = body.session_id
    if session_id is None:
        sess = ChatSession(user_id=user.id)
        db.add(sess)
        db.commit()
        db.refresh(sess)
        session_id = sess.id
    else:
        sess = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == user.id).first()
        if not sess:
            raise HTTPException(status_code=404, detail="Session not found")

    user_msg = ChatMessage(session_id=session_id, role="user", content=body.content.strip())
    db.add(user_msg)
    sess.updated_at = datetime.now(timezone.utc)
    db.commit()

    syllabus = get_user_syllabus(db, user.id)
    diff = (body.difficulty or "").lower() if body.difficulty else None
    style = (body.explain_style or "").lower() if body.explain_style else None
    topic = body.topic or None

    async def generate():
        response_text = ""

        if is_topic_from_syllabus_query(body.content):
            if not syllabus:
                response_text = "Please upload your syllabus first using the link above. Once uploaded, I can tell you about any specific topic from it."
            else:
                system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
                prompt = (
                    f"Student asked: {body.content}\n\n"
                    "The student is asking about a specific topic from their syllabus. "
                    "Using the syllabus context above, extract and explain that topic clearly. "
                    "Focus on what the syllabus covers for this topic. Be concise and syllabus-aligned."
                )
                async for chunk in call_ollama_stream(prompt, system_prompt=system_prompt):
                    response_text += chunk
                    yield chunk

        elif is_syllabus_list_query(body.content):
            if not syllabus:
                response_text = "You haven't uploaded a syllabus yet. Please upload your syllabus using the 'Upload 10th CBSE syllabus' link above—I'll use it to give you better, syllabus-aligned answers."
            else:
                max_chars = 12000
                content = syllabus[:max_chars]
                if len(syllabus) > max_chars:
                    content += "\n\n... (syllabus truncated; ask about a specific topic for more detail)"
                response_text = f"Here's your syllabus:\n\n{content}"
            yield response_text

        else:
            prev = (
                db.query(ChatMessage)
                .filter(ChatMessage.session_id == session_id, ChatMessage.id < user_msg.id)
                .order_by(ChatMessage.id.desc())
                .limit(10)
                .all()
            )
            has_history = len(prev) > 0
            is_followup = has_history and is_followup_query(body.content)

            if not is_math_query(body.content) and not is_followup:
                if syllabus and is_syllabus_content_question(body.content):
                    system_prompt = build_math_system_prompt(syllabus)
                    prompt = (
                        f"Student asked: {body.content}\n\n"
                        "The student is asking about their syllabus. Using the syllabus context above, "
                        "answer their question clearly. Focus on what the syllabus covers. "
                        "Be concise and helpful."
                    )
                    async for chunk in call_ollama_stream(prompt, system_prompt=system_prompt):
                        response_text += chunk
                        yield chunk
                else:
                    response_text = NON_MATH_MESSAGE
                    yield response_text

            elif is_followup:
                prev = list(reversed(prev))
                convo = "\n".join(
                    f"{'Student' if m.role == 'user' else 'Teacher'}: {m.content}" for m in prev
                )
                system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
                prompt = (
                    f"Conversation so far:\n{convo}\n\n"
                    f"Student just said: {body.content}\n\n"
                    "The student is asking a follow-up (doubt, hint, or clarification) about the previous maths problem. "
                    "Respond helpfully—give a hint if they asked for one, or clarify their doubt. "
                    "Be concise and supportive."
                )
                async for chunk in call_ollama_stream(prompt, system_prompt=system_prompt):
                    response_text += chunk
                    yield chunk

            else:
                sympy_result = get_sympy_result(body.content)
                system_prompt = build_math_system_prompt(syllabus, difficulty=diff, explain_style=style, topic=topic)
                if sympy_result:
                    prompt = (
                        f"Student asked: {body.content}\n\n"
                        f"Using our calculation engine, the answer is: {sympy_result}\n\n"
                        "Explain this result clearly and step-by-step to a 10th grade student.\n\n"
                        "After your explanation, add:\n"
                        "1. A section 'Similar practice problem:' with ONE similar maths problem (same concept, different numbers) for the student to try.\n"
                        "2. End with: 'Any doubts? Need a hint? Just ask!'"
                    )
                else:
                    prompt = (
                        f"Student asked: {body.content}\n\n"
                        "Answer this maths question clearly with step-by-step explanation.\n\n"
                        "After your explanation, add:\n"
                        "1. A section 'Similar practice problem:' with ONE similar maths problem (same concept, different numbers) for the student to try.\n"
                        "2. End with: 'Any doubts? Need a hint? Just ask!'"
                    )
                async for chunk in call_ollama_stream(prompt, system_prompt=system_prompt):
                    response_text += chunk
                    yield chunk

        # If we filtered out all chunks (e.g. model only sent a thinking placeholder),
        # give the user a helpful reminder instead of saving a blank message.
        if not response_text.strip():
            response_text = (
                "Sorry, the AI service didn't produce an answer. "
                "This can happen if your chosen model is a 'thinking' model or if reasoning mode "
                "is enabled. Try using a different model or restarting the backend."
            )
        # Replace error messages and save
        err_indicators = ("not running", "please start ollama", "ollama is not", "connection refused", "connect econnrefused")
        if any(i in response_text.lower() for i in err_indicators):
            response_text = OLLAMA_DOWN_MESSAGE

        assistant_msg = ChatMessage(session_id=session_id, role="assistant", content=response_text)
        db.add(assistant_msg)
        sess.updated_at = datetime.now(timezone.utc)
        db.commit()

        if response_text != NON_MATH_MESSAGE and not any(i in response_text.lower() for i in err_indicators):
            record_activity(db, user.id, topic=topic)

    return StreamingResponse(
        _stream_sse(generate(), session_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/sessions", response_model=list[SessionSummary])
async def list_sessions(
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """List all chat sessions for the current user, newest first."""
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == user.id)
        .order_by(desc(ChatSession.id))
        .all()
    )
    result = []
    for s in sessions:
        msg_count = db.query(ChatMessage).filter(ChatMessage.session_id == s.id).count()
        first_user = (
            db.query(ChatMessage)
            .filter(ChatMessage.session_id == s.id, ChatMessage.role == "user")
            .order_by(ChatMessage.id)
            .first()
        )
        preview = None
        if first_user:
            preview = first_user.content[:80] + ("..." if len(first_user.content) > 80 else "")
        result.append(
            SessionSummary(
                id=s.id,
                created_at=s.created_at,
                updated_at=s.updated_at,
                message_count=msg_count,
                preview=preview,
            )
        )
    return result


@router.get("/sessions/{session_id}", response_model=SessionWithMessages)
async def get_session(
    session_id: int,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Get a session with all its messages (for reopening)."""
    sess = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.id)
        .all()
    )
    return SessionWithMessages(
        id=sess.id,
        created_at=sess.created_at,
        updated_at=sess.updated_at,
        messages=[
            ChatMessageResponse(id=m.id, role=m.role, content=m.content) for m in messages
        ],
    )
