from datetime import datetime
from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, model_validator

class EnquiryCreate(BaseModel):
    property_id: str
    message: str | None = None
    visit_date: datetime | None = None
    preferred_visit_date: date | datetime | None = None
    adult_count: int | None = Field(default=None, ge=0)
    child_count: int | None = Field(default=None, ge=0)
    occupancy_type: Literal["Family", "Bachelors", "Working Professionals", "Students", "Other"] | None = None
    expected_move_in_date: date | None = None
    additional_requirements: str | None = Field(default=None, max_length=2000)


class VisitRespond(BaseModel):
    action: Literal["accept", "reject"]
    visit_date: datetime | None = None
    owner_notes: str | None = Field(default=None, max_length=2000)

class EnquiryUpdate(BaseModel):
    status: str | None = None
    owner_notes: str | None = None
    adult_count: int | None = Field(default=None, ge=0)
    child_count: int | None = Field(default=None, ge=0)
    occupancy_type: Literal["Family", "Bachelors", "Working Professionals", "Students", "Other"] | None = None
    expected_move_in_date: date | None = None
    additional_requirements: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def require_adult_when_member_details_change(self):
        if self.adult_count is not None and self.adult_count < 1:
            raise ValueError("At least one adult is required")
        return self

class VisitSchedule(BaseModel):
    visit_date: datetime
