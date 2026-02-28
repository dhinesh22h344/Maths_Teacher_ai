"""Export chat/summary to PDF."""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user_required
from app.models.user import User
from app.models.chat import ChatSession, ChatMessage

router = APIRouter(prefix="/export", tags=["export"])


def _make_pdf(content: str, title: str) -> tuple[bytes, str]:
    """Generate PDF bytes and media type. Falls back to plain text if reportlab missing."""
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.units import inch
        import io

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=72, leftMargin=72)
        styles = getSampleStyleSheet()
        body_style = ParagraphStyle(
            "Body", parent=styles["Normal"], fontSize=10, leading=14
        )
        story = [Paragraph(f"<b>{title}</b>", styles["Title"]), Spacer(1, 0.5 * inch)]
        for line in content.split("\n"):
            if line.strip():
                story.append(Paragraph(line.replace("<", "&lt;").replace(">", "&gt;"), body_style))
            else:
                story.append(Spacer(1, 0.2 * inch))
        doc.build(story)
        return buffer.getvalue(), "application/pdf"
    except ImportError:
        return content.encode("utf-8"), "text/plain"


@router.get("/session/{session_id}/pdf")
def export_session_pdf(
    session_id: int,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Export a chat session to PDF."""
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
    lines = [
        f"Chat Session #{session_id}",
        f"Exported: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}",
        "",
    ]
    for m in messages:
        role = "You" if m.role == "user" else "Maths Teacher"
        lines.append(f"{role}:")
        lines.append(m.content)
        lines.append("")
    content = "\n".join(lines)
    pdf_bytes, media_type = _make_pdf(content, f"Maths Teacher - Session {session_id}")
    ext = "pdf" if media_type == "application/pdf" else "txt"
    return Response(
        content=pdf_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename=session_{session_id}.{ext}"},
    )
