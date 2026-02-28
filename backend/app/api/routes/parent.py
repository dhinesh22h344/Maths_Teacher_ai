"""Parent/teacher dashboard API."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import secrets
import string

from app.database import get_db
from app.auth import get_current_user_required
from app.models.user import User
from app.models.progress import UserProgress
from app.models.link import StudentParentLink, Classroom, ClassroomEnrollment
from app.models.chat import ChatSession

router = APIRouter(prefix="/parent", tags=["parent"])


def _gen_code():
    return "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))


@router.get("/students")
def list_linked_students(
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    links = db.query(StudentParentLink).filter(StudentParentLink.parent_id == user.id).all()
    result = []
    for link in links:
        student = link.student
        prog = db.query(UserProgress).filter(UserProgress.user_id == student.id).first()
        result.append({
            "id": student.id,
            "name": student.name or student.email.split("@")[0],
            "email": student.email,
            "problems_solved": prog.problems_solved if prog else 0,
            "current_streak": prog.current_streak if prog else 0,
        })
    return result


@router.post("/link-student")
def link_student(
    student_email: str,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    student = db.query(User).filter(User.email == student_email.strip().lower()).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    existing = db.query(StudentParentLink).filter(
        StudentParentLink.parent_id == user.id,
        StudentParentLink.student_id == student.id,
    ).first()
    if existing:
        return {"message": "Already linked", "student_id": student.id}
    link = StudentParentLink(parent_id=user.id, student_id=student.id)
    db.add(link)
    db.commit()
    return {"message": "Student linked", "student_id": student.id}


@router.get("/classrooms")
def list_classrooms(
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    rooms = db.query(Classroom).filter(Classroom.teacher_id == user.id).all()
    return [{"id": r.id, "name": r.name, "join_code": r.join_code} for r in rooms]


@router.post("/classrooms")
def create_classroom(
    name: str,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    code = _gen_code()
    room = Classroom(teacher_id=user.id, name=name, join_code=code)
    db.add(room)
    db.commit()
    db.refresh(room)
    return {"id": room.id, "name": room.name, "join_code": room.join_code}


@router.post("/classrooms/join")
def join_classroom(
    join_code: str,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    room = db.query(Classroom).filter(Classroom.join_code == join_code.strip().upper()).first()
    if not room:
        raise HTTPException(status_code=404, detail="Classroom not found")
    existing = db.query(ClassroomEnrollment).filter(
        ClassroomEnrollment.classroom_id == room.id,
        ClassroomEnrollment.user_id == user.id,
    ).first()
    if existing:
        return {"message": "Already enrolled", "classroom_id": room.id}
    enrollment = ClassroomEnrollment(classroom_id=room.id, user_id=user.id)
    db.add(enrollment)
    db.commit()
    return {"message": "Enrolled", "classroom_id": room.id}
