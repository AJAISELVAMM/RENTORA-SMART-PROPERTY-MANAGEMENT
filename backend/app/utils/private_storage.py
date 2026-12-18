from sqlalchemy.orm import Session
from app.services.storage_service import (
    BUCKET_AGREEMENT_DOCUMENTS,
    BUCKET_OWNER_UPI_QR,
    BUCKET_PAYMENT_PROOFS,
    BUCKET_PROPERTY_DOCUMENTS,
    delete_stored_object,
    read_stored_bytes,
    upload_bytes,
)

CATEGORY_TO_BUCKET = {
    "owner-upi": BUCKET_OWNER_UPI_QR,
    "owner-upi-qr": BUCKET_OWNER_UPI_QR,
    "documents": BUCKET_PROPERTY_DOCUMENTS,
    "property-documents": BUCKET_PROPERTY_DOCUMENTS,
    "registration-proofs": BUCKET_PROPERTY_DOCUMENTS,
    "sale-agreements": BUCKET_AGREEMENT_DOCUMENTS,
    "agreement-signatures": BUCKET_AGREEMENT_DOCUMENTS,
    "agreements": BUCKET_AGREEMENT_DOCUMENTS,
    "agreement-documents": BUCKET_AGREEMENT_DOCUMENTS,
    "purchase-payments": BUCKET_PAYMENT_PROOFS,
    "purchase-receipts": BUCKET_PAYMENT_PROOFS,
    "payment-proofs": BUCKET_PAYMENT_PROOFS,
}


def save_private_bytes(
    *,
    category: str,
    owner_scope_id: str,
    filename: str,
    content: bytes,
    content_type: str,
    db: Session,
    actor_id: str,
    property_id: str | None = None,
    document_id: str | None = None,
    transaction_id: str | None = None,
) -> str:
    """Persist sensitive documents in the dedicated private bucket and record metadata."""
    bucket = CATEGORY_TO_BUCKET.get(category, BUCKET_PROPERTY_DOCUMENTS)
    scope = f"{category}/{owner_scope_id}" if category not in {bucket, "documents"} else owner_scope_id
    stored = upload_bytes(
        logical_bucket=bucket,
        scope_id=scope,
        filename=filename,
        content=content,
        content_type=content_type,
        db=db,
        actor_id=actor_id,
        property_id=property_id,
        document_id=document_id,
        transaction_id=transaction_id,
    )
    return stored.stored_ref


def delete_private_bytes(stored_ref: str | None) -> None:
    delete_stored_object(stored_ref)


def read_private_bytes(stored_ref: str) -> bytes:
    """Read private file bytes strictly for authorized backend streaming."""
    return read_stored_bytes(stored_ref)
