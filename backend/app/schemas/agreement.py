from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field

class AgreementCreate(BaseModel):
    rental_contract_id: str
    start_date: date
    end_date: date
    agreement_number: str | None = Field(default=None, max_length=100)
    agreement_type: str = "Residential Rental Agreement"
    monthly_rent: Decimal | None = None
    security_deposit: Decimal | None = None
    structured_terms: dict = Field(default_factory=dict)


class AgreementSignatureCreate(BaseModel):
    signature_png: str = Field(min_length=100)
    expected_version: int = Field(ge=1)


class SaleAgreementCreate(BaseModel):
    property_id: str
    buyer_id: str
    sale_price: Decimal = Field(gt=0)
    advance_amount: Decimal = Field(ge=0)
    remaining_balance: Decimal = Field(ge=0)
    payment_schedule: str = Field(min_length=3)
    expected_completion_date: date
    possession_terms: str = Field(min_length=3)
    buyer_responsibilities: str = Field(default="")
    seller_responsibilities: str = Field(default="")
    cancellation_refund: str = Field(min_length=3)
    dispute_resolution: str = Field(min_length=3)
    additional_terms: str = Field(default="")


class SaleAgreementSignatureCreate(BaseModel):
    signature_png: str = Field(min_length=100)
    expected_version: int = Field(ge=1)
