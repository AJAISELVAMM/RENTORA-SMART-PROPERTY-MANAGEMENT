from decimal import Decimal
from datetime import date, time
from pydantic import BaseModel, Field, field_validator

class MaintenanceCreate(BaseModel):
    property_id: str
    category: str
    title: str | None = Field(default=None, max_length=90)
    problem_location: str = Field(min_length=2, max_length=100)
    problem_description: str = Field(min_length=20, max_length=1200)
    description: str = Field(min_length=3)
    priority: str = "MEDIUM"
    additional_notes: str | None = Field(default=None, max_length=2000)
    problem_image_paths: list[str] = Field(default_factory=list)

    @field_validator("problem_image_paths")
    @classmethod
    def require_problem_images(cls, value):
        if not value:
            raise ValueError("At least one problem photograph is required")
        return value

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, value):
        normalized = value.upper()
        if normalized not in {"LOW", "MEDIUM", "HIGH", "URGENT"}:
            raise ValueError("Invalid priority")
        return normalized

class MaintenanceUpdate(BaseModel):
    status: str | None = None
    assigned_provider_name: str | None = None
    estimated_cost: Decimal | None = None
    actual_cost: Decimal | None = None
    owner_response: str | None = None
    completion_notes: str | None = None


class WorkerAssignment(BaseModel):
    worker_name: str = Field(min_length=2, max_length=200)
    worker_mobile: str = Field(min_length=10, max_length=20)
    service_category: str = Field(min_length=2, max_length=30)
    expected_visit_date: date
    expected_visit_time: str = Field(min_length=4, max_length=20)
    estimated_cost: Decimal | None = Field(default=None, ge=0)
    assignment_notes: str | None = Field(default=None, max_length=2000)

    @field_validator("worker_mobile")
    @classmethod
    def validate_mobile(cls, value):
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) == 12 and digits.startswith("91"):
            digits = digits[2:]
        if not (len(digits) == 10 and digits[0] in "6789"):
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return digits

class ExpenseCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    description: str | None = None


class ScheduleVisit(BaseModel):
    expected_visit_date: date
    expected_visit_time: str = Field(min_length=4, max_length=20)
