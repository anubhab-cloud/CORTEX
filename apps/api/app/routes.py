from fastapi import APIRouter, HTTPException, Request

from .database import check
from .schemas import Health, Status

router = APIRouter()


@router.get("/health")
def health() -> Health:
    return Health()


@router.get("/ready", responses={503: {"description": "Database unavailable"}})
def ready(request: Request) -> Health:
    if check(request.app.state.db) != "connected":
        raise HTTPException(503)
    return Health()


@router.get("/system/status")
def status(request: Request) -> Status:
    return Status(
        database=check(request.app.state.db), ai=request.app.state.settings.ai_state
    )
