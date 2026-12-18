from typing import Literal

from pydantic import BaseModel

from .database import DatabaseState


class Health(BaseModel):
    application: Literal["healthy"] = "healthy"


class Status(Health):
    database: DatabaseState
    ai: Literal["unconfigured", "disabled", "configured"] = "unconfigured"
