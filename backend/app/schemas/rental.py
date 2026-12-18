from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field, field_validator


class RentalRequestCreate(BaseModel):
    visit_request_id: str | None = None
    property_id: str | None = None
    requested_rent: Decimal = Field(gt=0)
    security_deposit: Decimal = Field(ge=0)
    rental_duration_months: int = Field(ge=1, le=120)
    expected_move_in_date: date
    rent_due_day: int = Field(default=5, ge=1, le=28)
    additional_message: str | None = Field(default=None, max_length=2000)


class RentalRequestModifyTerms(BaseModel):
    requested_rent: Decimal = Field(gt=0)
    security_deposit: Decimal = Field(ge=0)
    rental_duration_months: int = Field(ge=1, le=120)
    expected_move_in_date: date
    rent_due_day: int = Field(default=5, ge=1, le=28)
    owner_notes: str | None = Field(default=None, max_length=2000)


class RentalRequestReject(BaseModel):
    rejection_reason: str = Field(min_length=3, max_length=2000)


class RentalRequestAccept(BaseModel):
    owner_notes: str | None = Field(default=None, max_length=2000)
    maintenance_responsibility: str = Field(default="Tenant", max_length=40)
    notice_period_days: int = Field(default=60, ge=0, le=365)
    payment_terms: str | None = Field(default=None, max_length=1000)
    additional_conditions: str | None = Field(default=None, max_length=2000)


class RentalPaymentSubmitRequest(BaseModel):
    rental_contract_id: str
    agreement_id: str | None = None
    billing_period: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    amount: Decimal = Field(gt=0)
    payment_method: str = Field(default="UPI")
    transaction_reference: str | None = Field(default=None, max_length=200)
    payment_date: date

    @field_validator("transaction_reference")
    @classmethod
    def normalize_ref(cls, value):
        return value.strip().upper() if value and value.strip() else None

    @field_validator("payment_method")
    @classmethod
    def normalize_method(cls, value):
        return value.strip().upper()


class AgreementRenewalRequestCreate(BaseModel):
    requested_rent: Decimal | None = Field(default=None, gt=0)
    security_deposit: Decimal | None = Field(default=None, ge=0)
    rental_duration_months: int | None = Field(default=None, ge=1, le=120)
    proposed_start_date: date | None = None
    rent_due_day: int | None = Field(default=None, ge=1, le=28)
    additional_message: str | None = Field(default=None, max_length=2000)
    owner_notes: str | None = Field(default=None, max_length=2000)
