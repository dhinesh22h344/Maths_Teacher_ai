"""Practice/quiz mode API."""
import random
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user_required
from app.models.user import User
from app.models.syllabus import SyllabusDocument
from app.services.ollama_client import call_ollama, build_math_system_prompt, OLLAMA_DOWN_MESSAGE
from app.services.progress_service import record_activity

router = APIRouter(prefix="/practice", tags=["practice"])


class PracticeCheckBody(BaseModel):
    problem: str
    user_answer: str
    topic: str | None = None

# Map syllabus topic names to practice problem keys
SYLLABUS_TO_PRACTICE_KEY = {
    "real_numbers": "number_system",
    "polynomials": "algebra",
    "pair_of_linear_equations": "algebra",
    "quadratic_equations": "algebra",
    "arithmetic_progressions": "algebra",
    "triangles": "geometry",
    "coordinate_geometry": "geometry",
    "trigonometry": "trigonometry",
    "circles": "geometry",
    "constructions": "geometry",
    "areas_related_to_circles": "geometry",
    "surface_areas_and_volumes": "geometry",
    "statistics": "statistics",
    "probability": "probability",
}

# Sample problems by topic for 10th CBSE
PRACTICE_PROBLEMS = {
    "algebra": [
        "Solve: 2x + 5 = 15",
        "Solve: x² - 5x + 6 = 0",
        "Simplify: (x + 2)(x - 3)",
        "Find the roots of x² - 4 = 0",
        "Solve: 3x - 7 = 2x + 5",
    ],
    "geometry": [
        "Find the area of a triangle with base 10 cm and height 6 cm",
        "What is the Pythagoras theorem?",
        "Find the area of a circle with radius 7 cm",
        "Two similar triangles have sides in ratio 2:3. If smaller area is 16, find larger area",
    ],
    "trigonometry": [
        "What is sin 30°?",
        "Find the value of tan 45°",
        "In a right triangle, if opposite = 3 and hypotenuse = 5, find sin of the angle",
    ],
    "statistics": [
        "Find the mean of 5, 8, 10, 12, 15",
        "What is the median of 3, 7, 9, 11, 14?",
        "Find the mode of 2, 3, 3, 4, 5, 3",
    ],
    "number_system": [
        "Is √2 a rational number? Explain.",
        "Express 0.375 as a fraction",
        "Find HCF of 24 and 36",
    ],
    "probability": [
        "A bag has 3 red and 5 blue balls. What is P(picking a red ball)?",
        "Two dice are thrown. What is the probability of getting a sum of 7?",
        "A card is drawn from a deck of 52. What is P(heart)?",
    ],
}

DEFAULT_PROBLEMS = [
    "Solve: 2x + 5 = 15",
    "What is 15% of 80?",
    "Find the area of a rectangle with length 8 and width 5",
    "Simplify: 2³ × 2²",
]


@router.get("/generate")
def generate_problem(
    topic: str | None = None,
    difficulty: str = "medium",
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    topic_key = (topic or "").lower().replace(" ", "_")
    practice_key = SYLLABUS_TO_PRACTICE_KEY.get(topic_key, topic_key)
    problems = PRACTICE_PROBLEMS.get(practice_key, DEFAULT_PROBLEMS)
    problem = random.choice(problems)
    return {"problem": problem, "topic": topic or "general"}


@router.post("/check")
async def check_answer(
    body: PracticeCheckBody,
    user: User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Get AI feedback on user's answer (simplified - uses Ollama)."""
    doc = db.query(SyllabusDocument).filter(SyllabusDocument.user_id == user.id).order_by(SyllabusDocument.id.desc()).first()
    syllabus = doc.content if doc else None
    system = build_math_system_prompt(syllabus)
    prompt = (
        f"The student was asked: {body.problem}\n"
        f"Their answer: {body.user_answer}\n\n"
        "Give brief feedback: Is it correct? If not, explain the mistake and give a hint. Be encouraging."
    )
    feedback = await call_ollama(prompt, system_prompt=system)
    # Handle empty response or Ollama error messages (same as chat route)
    if not feedback.strip():
        feedback = (
            "Sorry, the AI couldn't generate feedback. This can happen if the model "
            "is unavailable or returned an empty response. Try again or check that Ollama is running."
        )
    err_indicators = ("not running", "please start ollama", "ollama is not", "connection refused", "connect econnrefused")
    if any(i in feedback.lower() for i in err_indicators):
        feedback = OLLAMA_DOWN_MESSAGE
    record_activity(db, user.id, topic=body.topic)
    return {"feedback": feedback, "problem": body.problem}
