"""Reserved contracts only. Nothing here is registered as a callable tool."""

from typing import Literal, Protocol
from uuid import UUID

from ..study import Context
from .contracts import Ask, Block


class FutureCard(Block):
    type: Literal["search_trace", "proof_tree", "study_plan", "quiz", "whiteboard"]
    artifact_id: UUID
    topic_id: str


class AcademicExtension(Protocol):
    role: Literal["search", "logic", "planning", "examination", "multimodal_tutor"]

    def prepare(self, request: Ask, authorized: Context) -> FutureCard: ...
