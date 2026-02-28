from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.user import UserCreate, UserLogin, UserResponse, Token
from app.auth import (
    get_password_hash,
    create_access_token,
    verify_password,
    get_current_user_required,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _display_name_from_email(email: str) -> str:
    """e.g. dhinesh21@gmail.com -> Dhinesh"""
    local = email.split("@")[0] if "@" in email else email
    # Remove numbers for nicer name: dhinesh21 -> Dhinesh
    base = "".join(c for c in local if c.isalpha()) or local
    return base.capitalize() if base else email.split("@")[0]


@router.post("/signup", response_model=Token)
def signup(data: UserCreate, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    name = data.name or _display_name_from_email(data.email)
    user = User(
        email=data.email,
        hashed_password=get_password_hash(data.password),
        name=name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(data={"sub": str(user.id)})
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserResponse(id=user.id, email=user.email, name=user.name),
    )


@router.post("/login", response_model=Token)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(data={"sub": str(user.id)})
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserResponse(id=user.id, email=user.email, name=user.name),
    )


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user_required)):
    return UserResponse(id=user.id, email=user.email, name=user.name)
