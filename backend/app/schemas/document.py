from datetime import date
from pydantic import BaseModel

class DocumentCreate(BaseModel):
    document_type: str
    property_id: str | None = None
    rental_contract_id: str | None = None
    is_private: bool = True
    expiry_date: date | None = None
