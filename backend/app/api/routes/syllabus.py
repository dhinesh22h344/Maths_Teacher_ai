import io
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from PyPDF2 import PdfReader
from docx import Document

from app.database import get_db
from app.models.user import User
from app.models.syllabus import SyllabusDocument
from app.auth import get_current_user_required

router = APIRouter(prefix="/syllabus", tags=["syllabus"])


def extract_text_from_pdf(content: bytes) -> str:
    reader = PdfReader(io.BytesIO(content))
    return "\n".join(p.extract_text() or "" for p in reader.pages)


def extract_text_from_docx(content: bytes) -> str:
    doc = Document(io.BytesIO(content))
    return "\n".join(p.text for p in doc.paragraphs)


@router.post("/upload")
def upload_syllabus(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename")
    ext = file.filename.lower().split(".")[-1]
    content = file.file.read()
    if ext == "pdf":
        text = extract_text_from_pdf(content)
    elif ext in ("doc", "docx"):
        text = extract_text_from_docx(content)
    else:
        raise HTTPException(status_code=400, detail="Only PDF and DOCX are supported")
    if not text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from file")
    doc = SyllabusDocument(
        user_id=user.id,
        filename=file.filename,
        content=text,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return {"id": doc.id, "filename": doc.filename, "message": "Syllabus uploaded and ready"}


# Common 10th CBSE maths topics for topic selector
SYLLABUS_TOPICS = [
    "Real Numbers", "Polynomials", "Pair of Linear Equations",
    "Quadratic Equations", "Arithmetic Progressions", "Triangles",
    "Coordinate Geometry", "Trigonometry", "Circles",
    "Constructions", "Areas Related to Circles", "Surface Areas and Volumes",
    "Statistics", "Probability",
]


@router.get("/topics")
def get_topics(
    user: User = Depends(get_current_user_required),
):
    """Return list of syllabus topics for topic selector."""
    return {"topics": SYLLABUS_TOPICS}
