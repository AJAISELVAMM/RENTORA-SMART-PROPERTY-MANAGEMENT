from datetime import date
from pydantic import BaseModel, Field


class VisitCreate(BaseModel):
    property_id: str
    preferred_visit_date: date
    preferred_visit_time: str = Field(min_length=1, max_length=20)
    message: str | None = Field(default=None, max_length=2000)


class VisitAccept(BaseModel):
    confirmed_visit_date: date | None = None
    confirmed_visit_time: str | None = Field(default=None, max_length=20)
    owner_message: str | None = Field(default=None, max_length=2000)


class VisitReject(BaseModel):
    rejection_reason: str | None = Field(default=None, max_length=2000)


class VisitReschedule(BaseModel):
    proposed_visit_date: date
    proposed_visit_time: str = Field(min_length=1, max_length=20)
    owner_message: str | None = Field(default=None, max_length=2000)


class VisitRescheduleRespond(BaseModel):
    buyer_response: str | None = Field(default=None, max_length=2000)


class BuyerVisitReschedule(BaseModel):
    preferred_visit_date: date
    preferred_visit_time: str = Field(min_length=1, max_length=20)
    message: str | None = Field(default=None, max_length=2000)
