from typing import Any
from pydantic import BaseModel


class SuccessResponse(BaseModel):
    success: bool = True
    message: str = "OK"
    data: Any = None
    meta: Any = None
