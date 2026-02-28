from datetime import datetime
from pydantic import BaseModel


class ChatMessageCreate(BaseModel):
    content: str
    session_id: int | None = None
    topic: str | None = None
    difficulty: str | None = None  # easy | medium | hard
    explain_style: str | None = None  # default | eli5 | exam


class ChatMessageResponse(BaseModel):
    id: int
    role: str
    content: str

    class Config:
        from_attributes = True


class ChatResponse(BaseModel):
    message: ChatMessageResponse
    session_id: int


class SessionSummary(BaseModel):
    id: int
    created_at: datetime
    updated_at: datetime | None
    message_count: int
    preview: str | None

    class Config:
        from_attributes = True


class SessionWithMessages(BaseModel):
    id: int
    created_at: datetime
    updated_at: datetime | None
    messages: list[ChatMessageResponse]

    class Config:
        from_attributes = True
