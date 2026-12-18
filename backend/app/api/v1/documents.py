from datetime import date
import hashlib
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    Document,
    DocumentAccessLog,
    DocumentVersion,
    Property,
    PurchaseRequest,
    RentalContract,
    StorageRecord,
    User,
)
from app.services.storage_service import (
    BUCKET_PROPERTY_DOCUMENTS,
    commit_or_cleanup,
    delete_stored_object,
    read_stored_bytes,
    upload_bytes,
    validate_document_bytes,
)

router = APIRouter()

MAX_DOCUMENT_BYTES = 10 * 1024 * 1024


def out(d: Document, db: Session | None = None) -> dict:
    payload = {c.name: getattr(d, c.name) for c in d.__table__.columns if c.name != "storage_path"}
    payload["has_file"] = bool(d.storage_path)
    payload["download_url"] = f"/api/v1/documents/{d.id}/download" if d.storage_path else None
    if db is not None:
        prop = db.get(Property, d.property_id) if d.property_id else None
        uploader = db.get(User, d.uploaded_by) if d.uploaded_by else None
        versions = db.scalars(
            select(DocumentVersion)
            .where(DocumentVersion.document_id == d.id)
            .order_by(DocumentVersion.version.desc())
        ).all()
        logs = db.scalars(
            select(DocumentAccessLog)
            .where(DocumentAccessLog.document_id == d.id)
            .order_by(DocumentAccessLog.created_at.desc())
            .limit(10)
        ).all()
        actor_ids = list({log.user_id for log in logs if log.user_id})
        actors = (
            {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()}
            if actor_ids
            else {}
        )
        payload["property_summary"] = {"id": prop.id, "title": prop.title} if prop else None
        payload["uploaded_by_name"] = uploader.full_name if uploader else None
        payload["versions"] = [
            {
                "version": v.version,
                "fileName": Path(v.storage_path or d.file_name).name,
                "uploadedAt": v.created_at.isoformat() if v.created_at else None,
            }
            for v in versions
        ]
        payload["access_history"] = [
            {
                "user": actors.get(log.user_id, "Authorized user"),
                "action": log.action,
                "at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in logs
        ]
    return payload


def can_access(document: Document, user: User, db: Session) -> bool:
    if document.owner_id == user.id or document.uploaded_by == user.id:
        return True
    if user.role == "ADMIN":
        return not document.is_private
    if document.rental_contract_id:
        contract = db.get(RentalContract, document.rental_contract_id)
        if contract and user.id in {contract.owner_id, contract.tenant_id}:
            return (not document.is_private) or (user.id == contract.owner_id)
    if document.property_id and not document.is_private:
        active_purchase = db.scalar(
            select(PurchaseRequest.id).where(
                PurchaseRequest.property_id == document.property_id,
                PurchaseRequest.buyer_id == user.id,
            )
        )
        if active_purchase:
            return True
    return False


@router.post("/upload")
async def upload(
    document_type: str = Form(...),
    property_id: str | None = Form(None),
    rental_contract_id: str | None = Form(None),
    is_private: bool = Form(True),
    expiry_date: str | None = Form(None),
    document_name: str | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    content = await file.read(MAX_DOCUMENT_BYTES + 1)
    detected_mime, ext = validate_document_bytes(
        content,
        file.content_type,
        allow_images=True,
        max_pdf_bytes=MAX_DOCUMENT_BYTES,
        max_image_bytes=5 * 1024 * 1024,
    )

    parsed_expiry: date | None = None
    if expiry_date and expiry_date.strip():
        try:
            parsed_expiry = date.fromisoformat(expiry_date.strip()[:10])
        except ValueError:
            raise HTTPException(422, "Invalid expiry date format")

    contract = None
    if rental_contract_id:
        contract = db.get(RentalContract, rental_contract_id)
        if not contract or (user.role != "ADMIN" and user.id not in {contract.owner_id, contract.tenant_id}):
            raise HTTPException(404, "Rental contract not found or unauthorized")
        if property_id and property_id != contract.property_id:
            raise HTTPException(422, "Property does not match the rental contract")
        property_id = contract.property_id

    if property_id:
        prop = db.get(Property, property_id)
        if not prop or (user.role != "ADMIN" and prop.owner_id != user.id and not (contract and user.id == contract.tenant_id)):
            raise HTTPException(404, "Property not found or unauthorized")

    safe_file_name = Path(file.filename or f"document{ext}").name
    d = Document(
        owner_id=user.id,
        property_id=property_id,
        rental_contract_id=rental_contract_id,
        uploaded_by=user.id,
        document_type=document_type.strip(),
        storage_path="pending",
        file_name=document_name.strip() if (document_name and document_name.strip()) else safe_file_name,
        file_size=len(content),
        mime_type=detected_mime,
        is_private=is_private,
        expiry_date=parsed_expiry,
    )
    db.add(d)
    db.flush()

    stored = upload_bytes(
        logical_bucket=BUCKET_PROPERTY_DOCUMENTS,
        scope_id=user.id,
        filename=safe_file_name,
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=property_id,
        document_id=d.id,
        transaction_id=rental_contract_id,
    )
    d.storage_path = stored.stored_ref
    db.add(
        DocumentVersion(
            document_id=d.id,
            version=1,
            storage_path=stored.stored_ref,
            file_hash=hashlib.sha256(content).hexdigest(),
        )
    )
    db.add(DocumentAccessLog(document_id=d.id, user_id=user.id, action="UPLOADED"))
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(d)
    return {"success": True, "message": "Document uploaded securely", "data": out(d, db), "meta": None}


@router.post("/{document_id}/replace")
async def replace_document(
    document_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    if d.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")

    content = await file.read(MAX_DOCUMENT_BYTES + 1)
    detected_mime, ext = validate_document_bytes(
        content,
        file.content_type,
        allow_images=True,
        max_pdf_bytes=MAX_DOCUMENT_BYTES,
        max_image_bytes=5 * 1024 * 1024,
    )
    safe_file_name = Path(file.filename or d.file_name or f"document{ext}").name
    old_storage_path = d.storage_path

    stored = upload_bytes(
        logical_bucket=BUCKET_PROPERTY_DOCUMENTS,
        scope_id=user.id,
        filename=safe_file_name,
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=d.property_id,
        document_id=d.id,
        transaction_id=d.rental_contract_id,
    )
    latest_version = db.scalar(
        select(DocumentVersion.version)
        .where(DocumentVersion.document_id == d.id)
        .order_by(DocumentVersion.version.desc())
    ) or 0
    d.storage_path = stored.stored_ref
    d.file_size = len(content)
    d.mime_type = detected_mime
    db.add(
        DocumentVersion(
            document_id=d.id,
            version=latest_version + 1,
            storage_path=stored.stored_ref,
            file_hash=hashlib.sha256(content).hexdigest(),
        )
    )
    db.add(DocumentAccessLog(document_id=d.id, user_id=user.id, action="REPLACED"))
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(d)
    if old_storage_path and old_storage_path != stored.stored_ref:
        db.query(StorageRecord).filter(
            StorageRecord.document_id == d.id,
            StorageRecord.storage_path == old_storage_path,
        ).delete()
        db.commit()
        delete_stored_object(old_storage_path)
    return {"success": True, "message": "Document file updated", "data": out(d, db), "meta": None}


@router.get("")
def list_documents(db: Session = Depends(get_db), user=Depends(get_current_user)):
    stmt = select(Document)
    if user.role == "ADMIN":
        stmt = stmt.where(Document.is_private.is_(False))
    elif user.role == "TENANT":
        contract_ids = db.scalars(
            select(RentalContract.id).where(RentalContract.tenant_id == user.id)
        ).all()
        if contract_ids:
            stmt = stmt.where(
                or_(
                    Document.owner_id == user.id,
                    Document.uploaded_by == user.id,
                    (Document.rental_contract_id.in_(contract_ids) & Document.is_private.is_(False)),
                )
            )
        else:
            stmt = stmt.where(or_(Document.owner_id == user.id, Document.uploaded_by == user.id))
    else:
        stmt = stmt.where(or_(Document.owner_id == user.id, Document.uploaded_by == user.id))
    rows = db.scalars(stmt.order_by(Document.created_at.desc())).all()
    return {"success": True, "message": "Documents", "data": [out(d, db) for d in rows], "meta": None}


@router.get("/{document_id}")
def get(document_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    d = db.get(Document, document_id)
    if not d or not can_access(d, user, db):
        raise HTTPException(404, "Document not found or unauthorized")
    return {"success": True, "message": "Document metadata", "data": out(d, db), "meta": None}


@router.get("/{document_id}/download")
def download(
    document_id: str,
    inline: bool = False,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    d = db.get(Document, document_id)
    if not d or not can_access(d, user, db):
        raise HTTPException(404, "Document not found or unauthorized")
    raw = read_stored_bytes(d.storage_path)
    db.add(DocumentAccessLog(document_id=d.id, user_id=user.id, action="VIEWED" if inline else "DOWNLOADED"))
    db.commit()
    safe_name = Path(d.file_name or "document").name.replace('"', "")
    disposition = "inline" if inline else "attachment"
    return Response(
        content=raw,
        media_type=d.mime_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_name}"',
            "Cache-Control": "no-store",
        },
    )


@router.delete("/{document_id}")
def delete(document_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    d = db.get(Document, document_id)
    if not d:
        raise HTTPException(404, "Document not found")
    if d.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    version_paths = [
        v.storage_path
        for v in db.scalars(select(DocumentVersion).where(DocumentVersion.document_id == d.id)).all()
        if v.storage_path
    ]
    all_paths = {p for p in [d.storage_path, *version_paths] if p}
    db.query(StorageRecord).filter(StorageRecord.document_id == d.id).delete()
    db.delete(d)
    db.commit()
    for sp in all_paths:
        delete_stored_object(sp)
    return {"success": True, "message": "Document deleted", "data": None, "meta": None}
