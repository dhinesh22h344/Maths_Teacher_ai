"""Flashcards API."""
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user_required
from app.models.user import User
from app.models.flashcard import Flashcard

router = APIRouter(prefix="/flashcards", tags=["flashcards"])


class FlashcardCreate(BaseModel):
    question: str
    answer: str
    topic: str | None = None


@router.get("")
def list_flashcards(
    topic: str | None = Query(None),
    due_only: bool = Query(False),
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    q = db.query(Flashcard).filter(Flashcard.user_id == user.id)
    if topic:
        q = q.filter(Flashcard.topic.ilike(f"%{topic}%"))
    if due_only:
        today = date.today()
        q = q.filter(
            (Flashcard.next_review_at.is_(None)) | (Flashcard.next_review_at <= today)
        )
    cards = q.order_by(Flashcard.created_at.desc()).limit(50).all()
    return [
        {
            "id": c.id,
            "question": c.question,
            "answer": c.answer,
            "topic": c.topic,
            "next_review_at": c.next_review_at.isoformat() if c.next_review_at else None,
        }
        for c in cards
    ]


@router.post("")
def create_flashcard(
    body: FlashcardCreate,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    card = Flashcard(user_id=user.id, question=body.question, answer=body.answer, topic=body.topic)
    db.add(card)
    db.commit()
    db.refresh(card)
    return {"id": card.id, "question": card.question, "answer": card.answer, "topic": card.topic}


@router.post("/{card_id}/review")
def mark_reviewed(
    card_id: int,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    # Simple spaced repetition: next review in 1, 3, 7 days
    card.next_review_at = date.today() + timedelta(days=3)
    db.commit()
    return {"next_review_at": card.next_review_at.isoformat()}


@router.delete("/{card_id}")
def delete_flashcard(
    card_id: int,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    db.delete(card)
    db.commit()
    return {"ok": True}
