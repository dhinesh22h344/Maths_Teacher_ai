"""Parent-child and classroom links."""
from sqlalchemy import Column, Integer, String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from app.database import Base


class StudentParentLink(Base):
    __tablename__ = "student_parent_links"

    id = Column(Integer, primary_key=True, index=True)
    parent_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    __table_args__ = (UniqueConstraint("parent_id", "student_id"),)

    parent = relationship("User", foreign_keys=[parent_id])
    student = relationship("User", foreign_keys=[student_id])


class Classroom(Base):
    __tablename__ = "classrooms"

    id = Column(Integer, primary_key=True, index=True)
    teacher_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(255), nullable=False)
    join_code = Column(String(20), unique=True, nullable=False, index=True)

    teacher = relationship("User", foreign_keys=[teacher_id])
    enrollments = relationship("ClassroomEnrollment", back_populates="classroom")


class ClassroomEnrollment(Base):
    __tablename__ = "classroom_enrollments"

    id = Column(Integer, primary_key=True, index=True)
    classroom_id = Column(Integer, ForeignKey("classrooms.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    __table_args__ = (UniqueConstraint("classroom_id", "user_id"),)

    classroom = relationship("Classroom", back_populates="enrollments")
    user = relationship("User")
