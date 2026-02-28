"""Per-topic progress tracking."""
from sqlalchemy import Column, Integer, ForeignKey, String, Date
from sqlalchemy.orm import relationship
from app.database import Base


class TopicMastery(Base):
    __tablename__ = "topic_mastery"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    topic = Column(String(120), nullable=False, index=True)
    problems_solved = Column(Integer, default=0, nullable=False)
    last_practiced = Column(Date, nullable=True)
