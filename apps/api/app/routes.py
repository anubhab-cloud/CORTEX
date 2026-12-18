from fastapi import APIRouter, Request

from .database import check
from .schemas import Health, Status

router = APIRouter()


@router.get("/health")
def health() -> Health:
    return Health()


@router.get("/system/status")
def status(request: Request) -> Status:
    return Status(
        database=check(request.app.state.db), ai=request.app.state.settings.ai_state
    )
