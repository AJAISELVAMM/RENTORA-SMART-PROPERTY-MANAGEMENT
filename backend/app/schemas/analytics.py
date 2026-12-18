from pydantic import BaseModel
from typing import Any

class AnalyticsResponse(BaseModel):
    data: dict[str, Any]
