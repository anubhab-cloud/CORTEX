from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from ..academic import Language
from ..auth import Input
from ..lab import Experiment, Snapshot
from .retrieval import Source

Short = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=120, pattern=r"^[^\x00-\x1f]+$"
    ),
]
Page = Literal[
    "workspace",
    "learn",
    "knowledge",
    "settings",
    "exam",
    "lab",
    "evaluation",
    "assistant",
    "rooms",
    "live",
]


class Ask(Input):
    conversation_id: UUID
    request_id: UUID | None = None
    question: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=2000, pattern=r"^[^\x00]+$"
        ),
    ]
    language: Language | Literal["auto"] = "auto"
    page: Page = "assistant"
    topic: Short | None = None
    subject: Short | None = None
    personal_subject_id: UUID | None = None
    use_ai: bool = False
    general_ai: bool = False
    lab: Experiment | None = None
    advanced: bool = False


class Title(Input):
    title: Short


class Thread(BaseModel):
    id: UUID
    title: str
    updated_at: datetime


class Block(BaseModel):
    schema_version: Literal[1] = 1


class Link(Block):
    type: Literal["topic", "subject", "navigation", "graph", "revision", "progress"]
    label: str
    page: Page = "learn"
    topic: str | None = None
    subject: str | None = None


class Passage(Block):
    type: Literal["sources"] = "sources"
    sources: list[Source]


class Explanation(Block):
    type: Literal["text", "markdown", "definition", "math", "code", "error"]
    text: str


class Comparison(Block):
    type: Literal["comparison"] = "comparison"
    rows: list[tuple[str, str]]


class Action(Block):
    type: Literal["confirmation"] = "confirmation"
    id: UUID
    label: str
    expires_at: datetime
    status: Literal["pending", "confirmed", "cancelled", "expired"]


class LabCard(Block):
    type: Literal["laboratory"] = "laboratory"
    snapshot: Snapshot
    run: UUID


Component = Annotated[
    LabCard | Link | Passage | Explanation | Comparison | Action,
    Field(discriminator="type"),
]


class Message(BaseModel):
    feedback: Literal[-1, 1] | None = None
    id: int
    run_id: UUID
    role: Literal["user", "assistant"]
    body: str
    components: list[Component]
    created_at: datetime
    mode: str
    status: str
    language: str


class History(Thread):
    messages: list[Message]


class Run(BaseModel):
    id: UUID
    conversation_id: UUID
    status: str
    mode: str
    topic_id: str | None
    language: str
    created_at: datetime


class PublicEvent(BaseModel):
    run_id: UUID
    seq: int
    kind: str
    summary: str
    created_at: datetime
    payload: dict[str, str | int]
    status: str


class Feedback(Input):
    run_id: UUID
    rating: Literal[-1, 1] | None


class Usage(BaseModel):
    requests: int
    failures: int
    input_tokens: int
    output_tokens: int
    embedding_tokens: int
    estimated_usd: float
    reserved_tokens: int
    average_first_ms: float | None
    average_total_ms: float | None
    average_retrieval_ms: float | None
    average_tool_ms: float | None
