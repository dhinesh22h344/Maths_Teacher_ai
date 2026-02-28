"""Progress and streaks API."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user_required
from app.models.user import User
from app.models.topic_mastery import TopicMastery
from app.services.progress_service import get_or_create_progress

router = APIRouter(prefix="/progress", tags=["progress"])


@router.get("")
def get_progress(
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    prog = get_or_create_progress(db, user.id)
    return {
        "problems_solved": prog.problems_solved,
        "current_streak": prog.current_streak,
        "last_active_date": prog.last_active_date.isoformat() if prog.last_active_date else None,
    }


@router.get("/topics")
def get_topic_mastery(
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Return per-topic progress (topic mastery)."""
    rows = (
        db.query(TopicMastery)
        .filter(TopicMastery.user_id == user.id)
        .order_by(TopicMastery.problems_solved.desc())
        .all()
    )
    return {
        "topics": [
            {
                "topic": r.topic,
                "problems_solved": r.problems_solved,
                "last_practiced": r.last_practiced.isoformat() if r.last_practiced else None,
            }
            for r in rows
        ],
    }
