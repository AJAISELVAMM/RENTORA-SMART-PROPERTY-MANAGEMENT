from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field, field_validator

class PaymentSubmit(BaseModel):
    rental_contract_id: str
    agreement_id: str | None = None
    billing_period: str | None = Field(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    amount: Decimal = Field(gt=0)
    payment_method: str
    transaction_reference: str | None = Field(default=None, max_length=200)
    payment_date: date
    due_date: date | None = None

    @field_validator("transaction_reference")
    @classmethod
    def normalize_reference(cls, value):
        return value.strip().upper() if value else value

    @field_validator("payment_method")
    @classmethod
    def normalize_method(cls, value):
        return value.strip().upper()

class PaymentReject(BaseModel):
    rejection_reason: str = Field(min_length=3)


class BuyerPaymentSubmit(BaseModel):
    enquiry_id: str
    amount: Decimal = Field(gt=0)
    payment_method: str
    transaction_reference: str = Field(min_length=3, max_length=200)
    payment_date: date
    payment_purpose: str = Field(default="Booking Advance", max_length=50)

class OwnerUPISettings(BaseModel):
    upi_id: str = Field(min_length=3, max_length=100)
    display_name: str | None = Field(default=None, max_length=200)
    mobile_number: str | None = Field(default=None, max_length=32)
    instructions: str | None = Field(default=None, max_length=1000)
    accepted_methods: list[str] = Field(default_factory=lambda: ["UPI"])

    @field_validator("upi_id")
    @classmethod
    def validate_upi_id(cls, value):
        value = value.strip()
        if value.count("@") != 1 or any(char.isspace() for char in value):
            raise ValueError("Enter a valid UPI ID")
        return value
