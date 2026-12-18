"""Validated public request models for AI features."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class MaintenancePredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    property_id: str | None = Field(default=None, min_length=1, max_length=36)
    property_type: ShortText = "Apartment"
    property_age: int = Field(default=0, ge=0, le=250)
    maintenance_category: ShortText = "GENERAL"
    previous_maintenance_count: int = Field(default=0, ge=0, le=10000)
    previous_complaint_count: int = Field(default=0, ge=0, le=10000)
    days_since_last_maintenance: int = Field(default=365, ge=0, le=36500)
    issue_frequency: float = Field(default=0, ge=0, le=100, allow_inf_nan=False)
    priority: Literal["LOW", "MEDIUM", "HIGH"] = "MEDIUM"
    equipment_age: int = Field(default=0, ge=0, le=250)
    previous_repair_cost: float = Field(default=0, ge=0, le=1_000_000_000, allow_inf_nan=False)


class AssistantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=2000)]
    property_id: str = Field(min_length=1, max_length=36)
