from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, model_validator


class PurchaseOfferCreate(BaseModel):
    enquiry_id: str
    offered_price: float = Field(gt=0)
    payment_method: Literal["FULL_PAYMENT", "HOME_LOAN"]
    expected_purchase_date: date
    message: str | None = Field(default=None, max_length=2000)


class OwnerOfferDecision(BaseModel):
    action: Literal["accept", "reject", "negotiate"]
    counter_price: float | None = Field(default=None, gt=0)
    message: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def require_counter_when_negotiating(self):
        if self.action == "negotiate" and not self.counter_price:
            raise ValueError("A counter price is required when requesting negotiation")
        return self


class NegotiationCounterCreate(BaseModel):
    proposed_price: float | None = Field(default=None, gt=0)
    message: str | None = Field(default=None, max_length=2000)
    accept_current: bool = False

    @model_validator(mode="after")
    def validate_price_or_accept(self):
        if not self.accept_current and not self.proposed_price:
            raise ValueError("Provide a revised price or confirm accepting the current offer")
        return self


class PurchaseTermsCreate(BaseModel):
    final_price: float = Field(gt=0)
    advance_amount: float = Field(ge=0)
    payment_method: Literal["FULL_PAYMENT", "HOME_LOAN"]
    payment_schedule: str = Field(min_length=5, max_length=2000)
    expected_registration_date: date
    expected_possession_date: date
    additional_terms: str | None = Field(default=None, max_length=4000)

    @model_validator(mode="after")
    def validate_amounts_and_dates(self):
        if self.advance_amount > self.final_price:
            raise ValueError("Advance amount cannot exceed the final purchase price")
        if self.expected_possession_date < self.expected_registration_date:
            raise ValueError("Expected possession date must be on or after expected registration date")
        return self


class AgreementReviewRequest(BaseModel):
    action: Literal["approve", "request_changes", "reject"]
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def require_notes_on_feedback(self):
        if self.action in {"request_changes", "reject"} and (not self.notes or not self.notes.strip()):
            raise ValueError("Please describe the requested changes or reason")
        return self


class AgreementGenerateRequest(BaseModel):
    change_notes: str | None = Field(default=None, max_length=2000)
    cancellation_refund: str | None = Field(default=None, max_length=2000)
    dispute_resolution: str | None = Field(default=None, max_length=2000)


class SignatureSubmitRequest(BaseModel):
    signature_png: str


class PaymentVerifyRequest(BaseModel):
    action: Literal["verify", "reject"]
    remarks: str | None = Field(default=None, max_length=1000)


class LoanStatusUpdateRequest(BaseModel):
    loan_bank_name: str = Field(min_length=2, max_length=200)
    loan_application_status: Literal["NOT_APPLIED", "APPLIED", "UNDER_REVIEW", "APPROVED", "DISBURSED", "REJECTED"]
    loan_disbursed_amount: float | None = Field(default=None, ge=0)


class RegistrationUpdateRequest(BaseModel):
    sale_deed_status: Literal["NOT_STARTED", "DRAFTING", "READY", "EXECUTED"]
    appointment_date: date | None = None
    registration_status: Literal["REGISTRATION_PENDING", "REGISTRATION_SCHEDULED", "REGISTRATION_IN_PROGRESS", "REGISTERED"]
    registration_office: str | None = Field(default=None, max_length=255)
    registration_reference_number: str | None = Field(default=None, max_length=120)


class HandoverConfirmRequest(BaseModel):
    handover_date: date | None = None
    remarks: str | None = Field(default=None, max_length=2000)
