"""Progress and streak tracking."""
from datetime import date, datetime, timezone, timedelta
from sqlalchemy.orm import Session

from app.models.progress import UserProgress
from app.models.topic_mastery import TopicMastery
from app.models.user import User


def get_or_create_progress(db: Session, user_id: int) -> UserProgress:
    prog = db.query(UserProgress).filter(UserProgress.user_id == user_id).first()
    if not prog:
        prog = UserProgress(user_id=user_id)
        db.add(prog)
        db.commit()
        db.refresh(prog)
    return prog


def record_topic_activity(db: Session, user_id: int, topic: str | None) -> None:
    """Record a problem solved for a topic."""
    if not topic or not topic.strip():
        return
    t = topic.strip()
    row = db.query(TopicMastery).filter(TopicMastery.user_id == user_id, TopicMastery.topic == t).first()
    if not row:
        row = TopicMastery(user_id=user_id, topic=t, problems_solved=0)
        db.add(row)
    row.problems_solved += 1
    row.last_practiced = date.today()


def record_activity(db: Session, user_id: int, topic: str | None = None) -> dict:
    """Record a problem solved, update streak. Returns stats dict."""
    prog = get_or_create_progress(db, user_id)
    today = date.today()
    last = prog.last_active_date

    # Update streak
    if last is None:
        prog.current_streak = 1
    elif last == today:
        pass  # Same day, no streak change
    elif last == today - timedelta(days=1):
        prog.current_streak += 1
    else:
        prog.current_streak = 1

    prog.problems_solved += 1
    prog.last_active_date = today
    if topic:
        record_topic_activity(db, user_id, topic)
    db.commit()
    db.refresh(prog)
    return {
        "problems_solved": prog.problems_solved,
        "current_streak": prog.current_streak,
        "last_active_date": prog.last_active_date.isoformat() if prog.last_active_date else None,
    }
