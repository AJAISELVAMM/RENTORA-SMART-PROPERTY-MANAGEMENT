from decimal import Decimal
from datetime import datetime, date
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import Response
from sqlalchemy import select, func, extract
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    Payment, RentalContract, RentalAgreement, RentBillingRecord, RentPayment,
    PaymentReceipt, PaymentEvent, PaymentSubmission, OwnerPaymentSettings, OwnerIncomeRecord,
    Notification, AuditLog, User, Property, Enquiry, PurchaseRequest, SaleAgreement, StorageRecord,
)
from app.schemas.payment import PaymentSubmit, PaymentReject, OwnerUPISettings, BuyerPaymentSubmit
from app.services.rental_service import (
    BILLABLE_AGREEMENT_STATUSES,
    advance_next_billing_period_after_verification,
    app_today,
    due_date_for_contract_period,
    ensure_billing_records_for_contract,
    is_period_within_agreement,
    resolve_agreement_billing_terms,
    sync_billing_record_totals,
)
from app.services.storage_service import (
    BUCKET_OWNER_UPI_QR,
    BUCKET_PAYMENT_PROOFS,
    commit_or_cleanup,
    delete_stored_object,
    detect_media_type,
    get_signed_url_if_available,
    read_stored_bytes,
    upload_bytes,
    validate_document_bytes,
    validate_image_bytes,
)
from app.utils.pdf_generator import payment_receipt_pdf

router=APIRouter()
def _billing_label(period_str: str | None, due_d: date | None) -> str:
    if period_str and len(period_str) == 7:
        try:
            y, m = period_str.split("-", 1)
            return date(int(y), int(m), 1).strftime("%B %Y")
        except Exception:
            pass
    if due_d:
        return due_d.strftime("%B %Y")
    return "Monthly Rent"


def out(p, db: Session | None = None):
    data = {c.name: getattr(p, c.name) for c in p.__table__.columns if c.name != "proof_document_path"}
    data["has_proof"] = bool(p.proof_document_path)
    data["proof_url"] = f"/api/v1/payments/{p.id}/proof" if p.proof_document_path else None
    status_upper = str(p.payment_status or "").upper()
    data["verification_status"] = (
        "VERIFIED" if status_upper in {"PAID", "VERIFIED"}
        else "PENDING_VERIFICATION" if status_upper in {"VERIFICATION_PENDING", "PENDING_VERIFICATION"}
        else status_upper
    )
    data["billing_month_label"] = _billing_label(getattr(p, "billing_period", None), p.due_date)
    if db is not None:
        prop = db.get(Property, p.property_id)
        owner = db.get(User, p.owner_id)
        tenant = db.get(User, p.tenant_id) if p.tenant_id else None
        buyer = db.get(User, p.buyer_id) if p.buyer_id else None
        receipt_row = db.scalar(select(PaymentReceipt).where(PaymentReceipt.payment_id == p.id))
        contract_row = db.get(RentalContract, p.rental_contract_id) if p.rental_contract_id else None
        data["monthly_rent"] = float(contract_row.monthly_rent) if contract_row else (float(p.rent_amount) if p.rent_amount is not None else None)
        data["receipt_number"] = receipt_row.receipt_number if receipt_row else None
        data["receipt_pdf_url"] = f"/api/v1/payments/{p.id}/receipt.pdf" if status_upper in {"PAID", "VERIFIED"} else None
        data["property_summary"] = (
            {
                "id": prop.id,
                "title": prop.title,
                "city": prop.city,
                "type": prop.property_type,
                "address": prop.full_address or prop.address or f"{prop.locality or ''}, {prop.city or ''}".strip(", "),
            }
            if prop
            else None
        )
        data["owner_summary"] = (
            {"id": owner.id, "name": owner.full_name, "email": owner.email, "phone": owner.phone}
            if owner
            else None
        )
        data["tenant_summary"] = (
            {"id": tenant.id, "name": tenant.full_name, "email": tenant.email, "phone": tenant.phone}
            if tenant
            else None
        )
        data["buyer_summary"] = (
            {"id": buyer.id, "name": buyer.full_name, "email": buyer.email, "phone": buyer.phone}
            if buyer
            else None
        )
    return data

def refresh_overdue(db: Session, user, payment_id: str | None = None):
    if user.role not in {"OWNER", "TENANT", "ADMIN"}:
        return
    stmt = select(Payment).where(
        Payment.payment_status == "PENDING",
        Payment.due_date.is_not(None),
        Payment.due_date < date.today(),
    )
    if user.role == "OWNER":
        stmt = stmt.where(Payment.owner_id == user.id)
    elif user.role == "TENANT":
        stmt = stmt.where(Payment.tenant_id == user.id)
    if payment_id:
        stmt = stmt.where(Payment.id == payment_id)
    rows = db.scalars(stmt).all()
    if rows:
        for payment in rows:
            payment.payment_status = "OVERDUE"
        db.commit()

def valid_file_signature(content: bytes, content_type: str) -> bool:
    signatures = {
        "image/jpeg": content.startswith(b"\xff\xd8\xff"),
        "image/png": content.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": len(content) >= 12 and content.startswith(b"RIFF") and content[8:12] == b"WEBP",
        "application/pdf": content.startswith(b"%PDF-"),
    }
    return signatures.get(content_type, False)

@router.put("/upi-settings")
def save_upi_settings(data: OwnerUPISettings, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    owner = db.get(User, user.id)
    owner.upi_id = data.upi_id
    settings = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id))
    if not settings:
        settings = OwnerPaymentSettings(owner_id=user.id)
        db.add(settings)
    settings.upi_id = data.upi_id
    settings.display_name = data.display_name or owner.full_name
    settings.mobile_number = data.mobile_number
    settings.instructions = data.instructions
    settings.accepted_methods = ",".join(method for method in data.accepted_methods if method.upper() in {"UPI", "NEFT", "RTGS", "CASH", "OTHER"})
    settings.is_active = True
    db.commit()
    db.refresh(settings)
    qr_path = settings.qr_storage_path or owner.upi_qr_path
    return {
        "success": True,
        "message": "UPI details saved",
        "data": {
            "upi_id": owner.upi_id,
            "display_name": settings.display_name,
            "mobile_number": settings.mobile_number,
            "instructions": settings.instructions,
            "accepted_methods": [x for x in settings.accepted_methods.split(",") if x],
            "has_qr": bool(qr_path),
            "qr_url": "/api/v1/payments/upi-qr/me" if qr_path else None,
            "qr_signed_url": get_signed_url_if_available(qr_path) if qr_path else None,
        },
        "meta": None,
    }


@router.get("/upi-settings")
def get_upi_settings(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    owner = db.get(User, user.id)
    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id))
    qr_path = (settings_row.qr_storage_path if settings_row else None) or owner.upi_qr_path
    return {
        "success": True,
        "message": "Owner payment settings",
        "data": {
            "upi_id": settings_row.upi_id if settings_row else owner.upi_id,
            "display_name": settings_row.display_name if settings_row else owner.full_name,
            "mobile_number": settings_row.mobile_number if settings_row else None,
            "instructions": settings_row.instructions if settings_row else None,
            "accepted_methods": [x for x in (settings_row.accepted_methods if settings_row else "UPI").split(",") if x],
            "has_qr": bool(qr_path),
            "qr_url": "/api/v1/payments/upi-qr/me" if qr_path else None,
            "qr_signed_url": get_signed_url_if_available(qr_path) if qr_path else None,
        },
        "meta": None,
    }


@router.post("/upi-qr")
async def upload_upi_qr(file: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    content = await file.read(5 * 1024 * 1024 + 1)
    detected_mime, ext, qr_width, qr_height = validate_image_bytes(
        content,
        file.content_type,
        allowed_mimes={"image/jpeg", "image/png", "image/webp"},
        max_bytes=5 * 1024 * 1024,
    )

    owner = db.get(User, user.id)
    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id))
    old_qr_paths = {p for p in (owner.upi_qr_path, settings_row.qr_storage_path if settings_row else None) if p}

    stored = upload_bytes(
        logical_bucket=BUCKET_OWNER_UPI_QR,
        scope_id=user.id,
        filename=file.filename or f"upi-qr{ext}",
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
    )
    owner.upi_qr_path = stored.stored_ref
    if not settings_row:
        settings_row = OwnerPaymentSettings(owner_id=user.id)
        db.add(settings_row)
    settings_row.qr_storage_path = stored.stored_ref
    commit_or_cleanup(db, stored.stored_ref)

    for old_path in old_qr_paths:
        if old_path != stored.stored_ref:
            db.query(StorageRecord).filter(
                StorageRecord.user_id == user.id,
                StorageRecord.storage_path == old_path,
            ).delete()
            db.commit()
            delete_stored_object(old_path)

    low_resolution = qr_width < 400 or qr_height < 400
    return {
        "success": True,
        "message": "UPI QR code uploaded securely",
        "data": {
            "width": qr_width,
            "height": qr_height,
            "has_qr": True,
            "qr_url": "/api/v1/payments/upi-qr/me",
            "qr_signed_url": get_signed_url_if_available(stored.stored_ref),
        },
        "meta": {
            "resolution_warning": "Upload a clearer 400x400px or larger QR image for reliable scanning."
            if low_resolution else None
        },
    }


@router.delete("/upi-qr")
def delete_upi_qr(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    owner = db.get(User, user.id)
    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id))
    old_qr_paths = {p for p in (owner.upi_qr_path, settings_row.qr_storage_path if settings_row else None) if p}
    owner.upi_qr_path = None
    if settings_row:
        settings_row.qr_storage_path = None
    if old_qr_paths:
        db.query(StorageRecord).filter(
            StorageRecord.user_id == user.id,
            StorageRecord.storage_path.in_(list(old_qr_paths)),
        ).delete(synchronize_session=False)
    db.commit()
    for old_path in old_qr_paths:
        delete_stored_object(old_path)
    return {"success": True, "message": "UPI QR code removed", "data": {"has_qr": False, "qr_url": None}, "meta": None}


@router.get("/upi-qr/me")
def get_my_upi_qr(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    owner = db.get(User, user.id)
    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == user.id))
    qr_path = (settings_row.qr_storage_path if settings_row else None) or owner.upi_qr_path
    if not qr_path:
        raise HTTPException(404, "No UPI QR code uploaded")
    raw = read_stored_bytes(qr_path)
    media = detect_media_type(qr_path, raw)
    return Response(content=raw, media_type=media, headers={"Cache-Control": "no-store"})


def _authorize_property_upi_viewer(property_id: str, db: Session, user: User) -> tuple[Property, User, OwnerPaymentSettings | None]:
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(404, "Property not found")
    if user.role == "OWNER" and prop.owner_id != user.id:
        raise HTTPException(403, "Not authorized")
    if user.role not in {"ADMIN", "OWNER"}:
        contract = db.scalar(
            select(RentalContract).where(
                RentalContract.property_id == property_id,
                RentalContract.owner_id == prop.owner_id,
                RentalContract.tenant_id == user.id,
                RentalContract.contract_status == "ACTIVE",
            )
        )
        purchase = db.scalar(
            select(PurchaseRequest).where(
                PurchaseRequest.property_id == property_id,
                PurchaseRequest.buyer_id == user.id,
                PurchaseRequest.owner_id == prop.owner_id,
            )
        )
        purchase_allowed = False
        if purchase:
            sa = db.get(SaleAgreement, purchase.sale_agreement_id) if purchase.sale_agreement_id else None
            purchase_allowed = (sa and sa.agreement_status == "SIGNED") or purchase.status in {
                "SIGNED",
                "ADVANCE_PENDING",
                "PENDING_VERIFICATION",
                "ADVANCE_VERIFIED",
                "BALANCE_PENDING",
                "PAYMENT_COMPLETED",
                "REGISTRATION_PENDING",
                "REGISTRATION_SCHEDULED",
                "REGISTRATION_IN_PROGRESS",
                "REGISTERED",
                "POSSESSION_PENDING",
                "TRANSACTION_COMPLETED",
            }
        if not contract and not purchase_allowed:
            raise HTTPException(403, "An active tenancy or signed purchase agreement is required to view payment details")
    owner = db.get(User, prop.owner_id)
    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == prop.owner_id))
    return prop, owner, settings_row


@router.get("/upi-qr/{property_id}")
def get_property_upi_qr(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    _, owner, settings_row = _authorize_property_upi_viewer(property_id, db, user)
    qr_path = (settings_row.qr_storage_path if settings_row else None) or (owner.upi_qr_path if owner else None)
    if not qr_path:
        raise HTTPException(404, "Owner has not uploaded a UPI QR code")
    raw = read_stored_bytes(qr_path)
    media = detect_media_type(qr_path, raw)
    return Response(content=raw, media_type=media, headers={"Cache-Control": "no-store"})


@router.get("/upi-details/{property_id}")
def get_upi_details(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    _, owner, settings_row = _authorize_property_upi_viewer(property_id, db, user)
    qr_path = (settings_row.qr_storage_path if settings_row else None) or (owner.upi_qr_path if owner else None)
    upi_id = settings_row.upi_id if settings_row and settings_row.upi_id else (owner.upi_id if owner else None)
    if not upi_id and not qr_path:
        raise HTTPException(409, "Owner has not configured UPI payment details yet")
    return {
        "success": True,
        "message": "Owner UPI details",
        "data": {
            "upi_id": upi_id or "",
            "display_name": settings_row.display_name if settings_row else (owner.full_name if owner else ""),
            "instructions": settings_row.instructions if settings_row else None,
            "accepted_methods": [x for x in (settings_row.accepted_methods if settings_row else "UPI").split(",") if x],
            "has_qr": bool(qr_path),
            "qr_url": f"/api/v1/payments/upi-qr/{property_id}" if qr_path else None,
            "qr_signed_url": get_signed_url_if_available(qr_path) if qr_path else None,
        },
        "meta": None,
    }

@router.post("/submit")
def submit(data:PaymentSubmit,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(RentalContract,data.rental_contract_id)
    if not r or r.tenant_id!=user.id or r.contract_status != "ACTIVE":raise HTTPException(403,"Only the assigned tenant with an active contract can submit")
    prop = db.get(Property, r.property_id)
    if not prop or prop.owner_id != r.owner_id:
        raise HTTPException(404, "Property or owner mismatch")
    agreement_id = data.agreement_id
    if agreement_id:
        ag = db.get(RentalAgreement, agreement_id)
        if not ag or ag.rental_contract_id != r.id:
            raise HTTPException(403, "Selected agreement does not belong to this tenancy")
    else:
        ag = db.scalar(select(RentalAgreement).where(RentalAgreement.rental_contract_id == r.id).order_by(RentalAgreement.created_at.desc()))
        agreement_id = ag.id if ag else None

    if data.payment_method not in {"UPI","CASH","OTHER"}:raise HTTPException(422,"Invalid payment method")
    if data.payment_method == "UPI" and not data.transaction_reference:
        raise HTTPException(422,"UPI transaction reference is required")
    if data.transaction_reference:
        existing=db.scalar(select(Payment).where(Payment.transaction_reference==data.transaction_reference))
        if existing:raise HTTPException(409,"Duplicate transaction reference")

    billing_period = data.billing_period or (data.due_date.strftime("%Y-%m") if data.due_date else data.payment_date.strftime("%Y-%m"))
    ag_obj = db.get(RentalAgreement, agreement_id) if agreement_id else None
    if ag_obj and ag_obj.agreement_status in {"EXPIRED", "TERMINATED", "REJECTED"}:
        # Allow paying an already-existing unpaid billing record within the historical agreement period, but never new periods.
        existing_bill = db.scalar(select(RentBillingRecord).where(
            RentBillingRecord.rental_contract_id == r.id,
            RentBillingRecord.billing_period == billing_period,
        ))
        if not existing_bill:
            raise HTTPException(409, "Cannot generate rent billing outside an active rental agreement")

    records = ensure_billing_records_for_contract(db, r, agreement_id)
    billing_record = next((b for b in records if b.billing_period == billing_period), None)
    if data.billing_period and not billing_record:
        rent_amt, due_day, start_d, end_d, resolved_ag_id = resolve_agreement_billing_terms(db, r, ag_obj)
        if not is_period_within_agreement(billing_period, start_d, end_d):
            raise HTTPException(409, "Billing period is outside the rental agreement's applicable period")
        if ag_obj and ag_obj.agreement_status not in BILLABLE_AGREEMENT_STATUSES:
            raise HTTPException(409, "Rental agreement is not active for billing")
        due_d = due_date_for_contract_period(billing_period, due_day, start_d)
        billing_record = RentBillingRecord(
            rental_contract_id=r.id,
            rental_agreement_id=resolved_ag_id,
            property_id=r.property_id,
            owner_id=r.owner_id,
            tenant_id=r.tenant_id,
            billing_period=billing_period,
            billing_month_label=_billing_label(billing_period, due_d),
            due_date=due_d,
            rent_amount=rent_amt,
            late_fee=Decimal("0.00"),
            total_amount=rent_amt,
            paid_amount=Decimal("0.00"),
            outstanding_amount=rent_amt,
            billing_status="OVERDUE" if due_d < app_today() and rent_amt > 0 else "PENDING",
        )
        db.add(billing_record)
        db.flush()

    if data.billing_period:
        # Duplicate payment prevention for the same tenancy & billing period
        pending_same_period = [
            p for p in db.scalars(select(Payment).where(
                Payment.rental_contract_id == r.id,
                Payment.payment_type == "RENT",
                Payment.payment_status.in_(["VERIFICATION_PENDING", "PENDING_VERIFICATION"]),
            )).all()
            if (p.billing_period or (p.due_date.strftime("%Y-%m") if p.due_date else p.payment_date.strftime("%Y-%m"))) == billing_period
        ]
        if pending_same_period:
            raise HTTPException(409, f"A payment for {billing_period} is already pending owner verification")

        if billing_record:
            sync_billing_record_totals(db, billing_record)
            if billing_record.billing_status == "PAID" or Decimal(str(billing_record.outstanding_amount or 0)) <= 0:
                raise HTTPException(409, f"Rent for {billing_record.billing_month_label} is already fully paid")
            if Decimal(str(data.amount)) > Decimal(str(billing_record.outstanding_amount)):
                raise HTTPException(422, f"Payment amount exceeds outstanding balance of INR {billing_record.outstanding_amount}")

    resolved_due_date = billing_record.due_date if billing_record else (data.due_date or data.payment_date)
    p=Payment(
        rental_contract_id=r.id,
        rental_agreement_id=agreement_id,
        billing_record_id=billing_record.id if billing_record else None,
        billing_period=billing_period,
        rent_amount=r.monthly_rent,
        late_fee=billing_record.late_fee if billing_record else Decimal("0.00"),
        owner_id=r.owner_id,
        tenant_id=r.tenant_id,
        property_id=r.property_id,
        amount=data.amount,
        payment_method=data.payment_method.upper(),
        transaction_reference=data.transaction_reference,
        payment_date=data.payment_date,
        due_date=resolved_due_date,
        payment_status="VERIFICATION_PENDING",
        payment_purpose=f"Rent - {_billing_label(billing_period, resolved_due_date)}",
        payment_type="RENT",
        currency="INR",
    )
    db.add(p);db.flush()
    db.add(RentPayment(rental_contract_id=r.id, payment_id=p.id, amount=data.amount, due_date=resolved_due_date))
    db.add(PaymentSubmission(payment_id=p.id, utr_reference=data.transaction_reference, submitted_by=user.id, submission_status="PENDING"))
    db.add(PaymentEvent(payment_id=p.id,actor_id=user.id,event_type="PROOF_SUBMITTED",previous_status="INITIATED",new_status="VERIFICATION_PENDING",remarks="Tenant submitted payment details"))
    db.add(Notification(
        user_id=r.owner_id,
        recipient_role="OWNER",
        tenancy_id=r.id,
        property_id=r.property_id,
        agreement_id=agreement_id,
        billing_period=billing_period,
        event_key="OWNER_PAYMENT_SUBMITTED",
        title="Tenant submitted payment",
        message=f"{user.full_name} submitted INR {data.amount} for {prop.title} ({_billing_label(billing_period, resolved_due_date)}).",
        notification_type="PAYMENT",
        reference_type="payment",
        reference_id=p.id,
        metadata_json={"property_id": r.property_id, "billing_period": billing_period, "primary_route": "/owner/rental-management?tab=payments"},
    ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Duplicate transaction reference")
    db.refresh(p)
    return {"success":True,"message":"Payment submitted for verification","data":out(p, db),"meta":None}

@router.post("/initiate")
def initiate(data:PaymentSubmit,db:Session=Depends(get_db),user=Depends(get_current_user)):
    return submit(data=data, db=db, user=user)

@router.post("/{payment_id}/proof")
async def upload_proof(payment_id: str, file: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(get_current_user)):
    payment = db.get(Payment, payment_id)
    if not payment or (user.id not in {payment.tenant_id, payment.buyer_id} and user.role != "ADMIN"):
        raise HTTPException(404, "Payment not found")
    if payment.payment_status not in {"PENDING", "REJECTED", "VERIFICATION_PENDING"}:
        raise HTTPException(409, "Proof cannot be changed after payment verification")

    content = await file.read(10 * 1024 * 1024 + 1)
    if payment.payment_type == "RENT":
        detected_mime, ext, _, _ = validate_image_bytes(
            content,
            file.content_type,
            allowed_mimes={"image/jpeg", "image/png"},
            max_bytes=5 * 1024 * 1024,
        )
    else:
        detected_mime, ext = validate_document_bytes(
            content,
            file.content_type,
            allow_images=True,
            max_pdf_bytes=10 * 1024 * 1024,
            max_image_bytes=5 * 1024 * 1024,
        )
    stored = upload_bytes(
        logical_bucket=BUCKET_PAYMENT_PROOFS,
        scope_id=f"{payment.owner_id}/{payment.id}",
        filename=file.filename or f"payment-proof{ext}",
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=payment.property_id,
        transaction_id=payment.id,
    )
    old_path = payment.proof_document_path
    payment.proof_document_path = stored.stored_ref
    previous_status = payment.payment_status
    payment.payment_status = "VERIFICATION_PENDING"
    sub = db.scalar(select(PaymentSubmission).where(PaymentSubmission.payment_id == payment.id))
    if sub:
        sub.screenshot_path = stored.stored_ref
    else:
        db.add(PaymentSubmission(payment_id=payment.id, screenshot_path=stored.stored_ref, utr_reference=payment.transaction_reference, submitted_by=user.id, submission_status="PENDING"))
    db.add(PaymentEvent(payment_id=payment.id, actor_id=user.id, event_type="PROOF_UPLOADED", previous_status=previous_status, new_status="VERIFICATION_PENDING", remarks="Payment proof uploaded"))
    if payment.payment_type == "RENT" and payment.owner_id:
        prop_obj = db.get(Property, payment.property_id)
        tenant_obj = db.get(User, payment.tenant_id) if payment.tenant_id else None
        db.add(Notification(
            user_id=payment.owner_id,
            recipient_role="OWNER",
            tenancy_id=payment.rental_contract_id,
            property_id=payment.property_id,
            agreement_id=payment.rental_agreement_id,
            billing_period=payment.billing_period,
            event_key="OWNER_PAYMENT_PROOF_UPLOADED",
            title="Tenant submitted payment proof",
            message=f"{tenant_obj.full_name if tenant_obj else 'Tenant'} uploaded payment proof for {prop_obj.title if prop_obj else 'property'} ({_billing_label(payment.billing_period, payment.due_date)}).",
            notification_type="PAYMENT",
            reference_type="payment",
            reference_id=payment.id,
            metadata_json={"property_id": payment.property_id, "billing_period": payment.billing_period, "primary_route": "/owner/rental-management?tab=payments"},
        ))
    commit_or_cleanup(db, stored.stored_ref)

    if old_path and old_path != stored.stored_ref:
        db.query(StorageRecord).filter(StorageRecord.storage_path == old_path).delete()
        db.commit()
        delete_stored_object(old_path)

    db.refresh(payment)
    return {"success":True,"message":"Payment proof uploaded securely","data":out(payment, db),"meta":None}

@router.get("/{payment_id}/proof")
def get_proof(payment_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    payment = db.get(Payment, payment_id)
    if not payment or (user.role != "ADMIN" and user.id not in {payment.owner_id, payment.tenant_id, payment.buyer_id}):
        raise HTTPException(404, "Payment not found")
    if not payment.proof_document_path:
        raise HTTPException(404, "No payment proof is attached")
    raw = read_stored_bytes(payment.proof_document_path)
    media = detect_media_type(payment.proof_document_path, raw)
    safe_name = Path(payment.proof_document_path).name.replace('"', "")
    return Response(
        content=raw,
        media_type=media,
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "Cache-Control": "no-store",
        },
    )

@router.get("")
def list_payments(db:Session=Depends(get_db),user=Depends(get_current_user)):
    refresh_overdue(db, user)
    stmt=select(Payment)
    if user.role=="OWNER":stmt=stmt.where(Payment.owner_id==user.id)
    elif user.role=="TENANT":stmt=stmt.where(Payment.tenant_id==user.id)
    elif user.role!="ADMIN":raise HTTPException(403,"Not authorized")
    rows=db.scalars(stmt.order_by(Payment.created_at.desc())).all()
    return {"success":True,"message":"Payments","data":[out(p, db) for p in rows],"meta":None}

@router.post("/buyer/submit-proof")
def buyer_submit(data:BuyerPaymentSubmit,db:Session=Depends(get_db),user=Depends(get_current_user)):
    if user.role != "BUYER":
        raise HTTPException(403, "Buyer role required")
    enquiry=db.get(Enquiry,data.enquiry_id)
    if not enquiry or enquiry.user_id != user.id:
        raise HTTPException(404, "Approved buyer enquiry not found")
    prop=db.get(Property,enquiry.property_id)
    if not prop:
        raise HTTPException(404, "Property not found")
    existing=db.scalar(select(Payment).where(Payment.transaction_reference==data.transaction_reference.strip().upper()))
    if existing:
        raise HTTPException(409, "Duplicate transaction reference")
    payment=Payment(owner_id=prop.owner_id,buyer_id=user.id,property_id=prop.id,enquiry_id=enquiry.id,
                    amount=data.amount,currency="INR",payment_purpose=data.payment_purpose,payment_type="SALE",
                    payment_method=data.payment_method.upper(),transaction_reference=data.transaction_reference.strip().upper(),
                    payment_date=data.payment_date,payment_status="VERIFICATION_PENDING")
    db.add(payment);db.flush()
    db.add(PaymentEvent(payment_id=payment.id,actor_id=user.id,event_type="BUYER_PROOF_SUBMITTED",previous_status="INITIATED",new_status="VERIFICATION_PENDING"))
    db.add(Notification(user_id=prop.owner_id,title="Buyer payment submitted",message="A property payment requires verification",notification_type="PAYMENT",reference_type="payment",reference_id=payment.id))
    db.commit();db.refresh(payment)
    return {"success":True,"message":"Buyer payment submitted for owner verification","data":out(payment),"meta":None}

@router.get("/buyer/history")
def buyer_history(db:Session=Depends(get_db),user=Depends(get_current_user)):
    if user.role != "BUYER":
        raise HTTPException(403, "Buyer role required")
    rows=db.scalars(select(Payment).where(Payment.buyer_id==user.id).order_by(Payment.created_at.desc())).all()
    return {"success":True,"message":"Buyer payment history","data":[out(p) for p in rows],"meta":None}

def _apply_payment_filters(stmt, property_id: str | None = None, tenant_id: str | None = None, billing_period: str | None = None, status: str | None = None, rent_only: bool = False):
    if rent_only:
        stmt = stmt.where(Payment.payment_type == "RENT")
    if property_id:
        stmt = stmt.where(Payment.property_id == property_id)
    if tenant_id:
        stmt = stmt.where(Payment.tenant_id == tenant_id)
    if billing_period:
        stmt = stmt.where(Payment.billing_period == billing_period)
    if status and status.lower() != "all":
        st = status.upper()
        if st in {"VERIFIED", "PAID"}:
            stmt = stmt.where(Payment.payment_status.in_(["PAID", "VERIFIED"]))
        elif st in {"PENDING_VERIFICATION", "VERIFICATION_PENDING"}:
            stmt = stmt.where(Payment.payment_status.in_(["VERIFICATION_PENDING", "PENDING_VERIFICATION"]))
        else:
            stmt = stmt.where(Payment.payment_status == st)
    return stmt


@router.get("/my-payments")
def my(
    property_id: str | None = None,
    billing_period: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    refresh_overdue(db, user)
    stmt = select(Payment).where(Payment.tenant_id == user.id)
    stmt = _apply_payment_filters(stmt, property_id=property_id, billing_period=billing_period, status=status)
    rows = db.scalars(stmt.order_by(Payment.created_at.desc())).all()
    return {"success": True, "message": "My payments", "data": [out(p, db) for p in rows], "meta": None}


@router.get("/owner-payments")
def owner(
    property_id: str | None = None,
    tenant_id: str | None = None,
    billing_period: str | None = None,
    status: str | None = None,
    rent_only: bool = False,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner role required")
    refresh_overdue(db, user)
    stmt = select(Payment)
    if user.role == "OWNER":
        stmt = stmt.where(Payment.owner_id == user.id)
    stmt = _apply_payment_filters(
        stmt,
        property_id=property_id,
        tenant_id=tenant_id,
        billing_period=billing_period,
        status=status,
        rent_only=rent_only,
    )
    rows = db.scalars(stmt.order_by(Payment.created_at.desc())).all()
    return {"success": True, "message": "Owner payments", "data": [out(p, db) for p in rows], "meta": None}

@router.get("/owner/pending")
def owner_pending(db:Session=Depends(get_db),user=Depends(get_current_user)):
    if user.role != "OWNER":
        raise HTTPException(403, "Owner role required")
    rows=db.scalars(select(Payment).where(Payment.owner_id==user.id,Payment.payment_status=="VERIFICATION_PENDING").order_by(Payment.created_at.desc())).all()
    return {"success":True,"message":"Pending payment verification","data":[out(p) for p in rows],"meta":None}

@router.get("/summary")
def summary(db:Session=Depends(get_db),user=Depends(get_current_user)):
    refresh_overdue(db, user)
    today = datetime.utcnow().date()
    stmt=select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.payment_status=="PAID")
    month_paid_stmt = select(func.coalesce(func.sum(Payment.amount),0)).where(
        Payment.payment_status == "PAID",
        extract("year", Payment.payment_date) == today.year,
        extract("month", Payment.payment_date) == today.month,
    )
    monthly_rent_stmt = select(func.coalesce(func.sum(RentalContract.monthly_rent),0)).where(RentalContract.contract_status == "ACTIVE")
    pending_amount_stmt = select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.payment_status.in_(["PENDING","VERIFICATION_PENDING"]))
    overdue_amount_stmt = select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.payment_status == "OVERDUE")
    if user.role=="OWNER":stmt=stmt.where(Payment.owner_id==user.id)
    elif user.role=="TENANT":stmt=stmt.where(Payment.tenant_id==user.id)
    elif user.role!="ADMIN":raise HTTPException(403,"Not authorized")
    if user.role == "OWNER":
        month_paid_stmt = month_paid_stmt.where(Payment.owner_id == user.id)
        monthly_rent_stmt = monthly_rent_stmt.where(RentalContract.owner_id == user.id)
        pending_amount_stmt = pending_amount_stmt.where(Payment.owner_id == user.id)
        overdue_amount_stmt = overdue_amount_stmt.where(Payment.owner_id == user.id)
    elif user.role == "TENANT":
        month_paid_stmt = month_paid_stmt.where(Payment.tenant_id == user.id)
        monthly_rent_stmt = monthly_rent_stmt.where(RentalContract.tenant_id == user.id)
        pending_amount_stmt = pending_amount_stmt.where(Payment.tenant_id == user.id)
        overdue_amount_stmt = overdue_amount_stmt.where(Payment.tenant_id == user.id)
    paid=db.scalar(stmt)
    collected_this_month = db.scalar(month_paid_stmt)
    monthly_rent = db.scalar(monthly_rent_stmt)
    pending_amount = db.scalar(pending_amount_stmt)
    overdue_amount = db.scalar(overdue_amount_stmt)
    pending_stmt = select(func.count(Payment.id)).where(Payment.payment_status.in_(["PENDING","VERIFICATION_PENDING"]))
    overdue_stmt = select(func.count(Payment.id)).where(Payment.payment_status == "OVERDUE")
    if user.role == "OWNER":
        pending_stmt = pending_stmt.where(Payment.owner_id == user.id)
        overdue_stmt = overdue_stmt.where(Payment.owner_id == user.id)
    elif user.role == "TENANT":
        pending_stmt = pending_stmt.where(Payment.tenant_id == user.id)
        overdue_stmt = overdue_stmt.where(Payment.tenant_id == user.id)
    pending=db.scalar(pending_stmt)
    overdue=db.scalar(overdue_stmt)
    return {"success":True,"message":"Payment summary","data":{
        "paid_total":str(paid),"collected_this_month":str(collected_this_month),
        "monthly_rent":str(monthly_rent),"pending_count":pending,
        "pending_amount":str(pending_amount),"overdue_count":overdue,
        "overdue_amount":str(overdue_amount),
    },"meta":None}

@router.get("/{payment_id}")
def get(payment_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    refresh_overdue(db, user, payment_id)
    p=db.get(Payment,payment_id)
    if not p or (user.role!="ADMIN" and user.id not in {p.owner_id,p.tenant_id}):raise HTTPException(404,"Payment not found or unauthorized")
    return {"success":True,"message":"Payment","data":out(p),"meta":None}

@router.post("/{payment_id}/approve")
def approve(payment_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    p=db.get(Payment,payment_id)
    if not p or p.owner_id!=user.id or user.role!="OWNER":raise HTTPException(403,"Only the associated property owner can verify")
    if p.payment_status == "PAID":
        return {"success":True,"message":"Payment is already approved","data":out(p, db),"meta":None}
    if p.payment_status != "VERIFICATION_PENDING":raise HTTPException(409,"Only a submitted payment can be approved")
    previous_status=p.payment_status
    p.payment_status="PAID";p.verified_at=datetime.utcnow();p.verified_by=user.id
    sub = db.scalar(select(PaymentSubmission).where(PaymentSubmission.payment_id == payment_id))
    if sub:
        sub.submission_status = "VERIFIED"

    owner, tenant, prop = db.get(User, p.owner_id), db.get(User, p.tenant_id), db.get(Property, p.property_id)
    receipt=db.scalar(select(PaymentReceipt).where(PaymentReceipt.payment_id==payment_id))
    if not receipt:
        receipt_num = f"RNT-{datetime.utcnow().year}-{p.id[:8].upper()}"
        receipt=PaymentReceipt(payment_id=p.id,receipt_number=receipt_num)
        db.add(receipt)
        db.flush()
    else:
        receipt_num = receipt.receipt_number

    billing_label = _billing_label(p.billing_period, p.due_date)
    receipt_pdf_bytes = payment_receipt_pdf(
        receipt_num,
        owner.full_name if owner else "Owner",
        tenant.full_name if tenant else "Tenant",
        prop.title if prop else "Property",
        str(p.amount),
        p.payment_method,
        str(p.payment_date),
        transaction_reference=p.transaction_reference or "",
        payment_purpose=p.payment_purpose,
        property_address=(prop.full_address or prop.address or "") if prop else "",
        generated_at=datetime.utcnow().isoformat(timespec="seconds"),
        owner_details=(owner.email or owner.phone or "") if owner else "",
        billing_period=billing_label,
    )
    stored_receipt = upload_bytes(
        logical_bucket=BUCKET_PAYMENT_PROOFS,
        scope_id=f"receipts/{p.owner_id}/{p.id}",
        filename=f"{receipt_num}.pdf",
        content=receipt_pdf_bytes,
        content_type="application/pdf",
        db=db,
        actor_id=user.id,
        property_id=p.property_id,
        transaction_id=p.id,
    )
    receipt.pdf_path = stored_receipt.stored_ref

    if not db.scalar(select(OwnerIncomeRecord).where(OwnerIncomeRecord.payment_id == p.id)):
        db.add(OwnerIncomeRecord(owner_id=p.owner_id, property_id=p.property_id, payment_id=p.id, amount=p.amount, transaction_date=p.payment_date))

    next_billing_rec = None
    if p.rental_contract_id:
        billing_rec = db.get(RentBillingRecord, p.billing_record_id) if p.billing_record_id else None
        if not billing_rec and p.billing_period:
            billing_rec = db.scalar(select(RentBillingRecord).where(
                RentBillingRecord.rental_contract_id == p.rental_contract_id,
                RentBillingRecord.billing_period == p.billing_period,
            ))
        if billing_rec:
            sync_billing_record_totals(db, billing_rec)
            next_billing_rec = advance_next_billing_period_after_verification(db, billing_rec)

    db.add(PaymentEvent(payment_id=p.id,actor_id=user.id,event_type="PAYMENT_APPROVED",previous_status=previous_status,new_status="PAID",remarks="Owner confirmed actual credit"))
    db.add(AuditLog(actor_id=user.id,action="PAYMENT_APPROVED",entity_type="payment",entity_id=p.id))
    if p.tenant_id:
        db.add(Notification(
            user_id=p.tenant_id,
            recipient_role="TENANT",
            tenancy_id=p.rental_contract_id,
            property_id=p.property_id,
            agreement_id=p.rental_agreement_id,
            billing_period=p.billing_period,
            event_key="TENANT_PAYMENT_VERIFIED",
            title="Payment verified",
            message=f"Your rent payment of INR {p.amount} for {prop.title if prop else 'property'} ({billing_label}) was verified.",
            notification_type="PAYMENT",
            reference_type="payment",
            reference_id=p.id,
            metadata_json={"property_id": p.property_id, "billing_period": p.billing_period, "primary_route": "/user/rentals?tab=history"},
        ))
    db.add(Notification(
        user_id=p.owner_id,
        recipient_role="OWNER",
        tenancy_id=p.rental_contract_id,
        property_id=p.property_id,
        agreement_id=p.rental_agreement_id,
        billing_period=p.billing_period,
        event_key="OWNER_PAYMENT_VERIFIED",
        title="Payment verified",
        message=f"Rent payment of INR {p.amount} from {tenant.full_name if tenant else 'Tenant'} for {prop.title if prop else 'property'} ({billing_label}) is verified." + (f" Next billing period {next_billing_rec.billing_month_label} generated." if next_billing_rec else ""),
        notification_type="PAYMENT",
        reference_type="payment",
        reference_id=p.id,
        metadata_json={"property_id": p.property_id, "billing_period": p.billing_period, "next_billing_period": next_billing_rec.billing_period if next_billing_rec else None, "primary_route": "/owner/rental-management?tab=history"},
    ))
    commit_or_cleanup(db, stored_receipt.stored_ref)
    db.refresh(p)
    return {"success":True,"message":"Payment approved","data":out(p, db),"meta":{"next_billing_period": next_billing_rec.billing_period if next_billing_rec else None}}

@router.post("/{payment_id}/reject")
def reject(payment_id:str,data:PaymentReject,db:Session=Depends(get_db),user=Depends(get_current_user)):
    p=db.get(Payment,payment_id)
    if not p or p.owner_id!=user.id or user.role!="OWNER":raise HTTPException(403,"Only the associated property owner can reject")
    if p.payment_status != "VERIFICATION_PENDING":raise HTTPException(409,"Only a submitted payment can be rejected")
    previous_status=p.payment_status
    p.payment_status="REJECTED";p.rejection_reason=data.rejection_reason;p.verified_at=datetime.utcnow();p.verified_by=user.id
    sub = db.scalar(select(PaymentSubmission).where(PaymentSubmission.payment_id == payment_id))
    if sub:
        sub.submission_status = "REJECTED"
    db.add(PaymentEvent(payment_id=p.id,actor_id=user.id,event_type="PAYMENT_REJECTED",previous_status=previous_status,new_status="REJECTED",remarks=data.rejection_reason))
    billing_label = _billing_label(p.billing_period, p.due_date)
    prop = db.get(Property, p.property_id)
    tenant = db.get(User, p.tenant_id) if p.tenant_id else None
    if p.tenant_id:
        db.add(Notification(
            user_id=p.tenant_id,
            recipient_role="TENANT",
            tenancy_id=p.rental_contract_id,
            property_id=p.property_id,
            agreement_id=p.rental_agreement_id,
            billing_period=p.billing_period,
            event_key="TENANT_PAYMENT_REJECTED",
            title="Payment rejected",
            message=f"Your rent payment for {prop.title if prop else 'property'} ({billing_label}) was rejected: {data.rejection_reason}",
            notification_type="PAYMENT",
            reference_type="payment",
            reference_id=p.id,
            metadata_json={"property_id": p.property_id, "billing_period": p.billing_period, "primary_route": "/user/rentals?tab=pay-rent"},
        ))
    db.add(Notification(
        user_id=p.owner_id,
        recipient_role="OWNER",
        tenancy_id=p.rental_contract_id,
        property_id=p.property_id,
        agreement_id=p.rental_agreement_id,
        billing_period=p.billing_period,
        event_key="OWNER_PAYMENT_REJECTED",
        title="Payment rejected",
        message=f"You rejected rent payment of INR {p.amount} from {tenant.full_name if tenant else 'Tenant'} for {prop.title if prop else 'property'} ({billing_label}).",
        notification_type="PAYMENT",
        reference_type="payment",
        reference_id=p.id,
        metadata_json={"property_id": p.property_id, "billing_period": p.billing_period, "primary_route": "/owner/rental-management?tab=payments"},
    ))
    db.commit()
    db.refresh(p)
    return {"success":True,"message":"Payment rejected","data":out(p, db),"meta":None}

@router.get("/{payment_id}/receipt")
def receipt(payment_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    p=db.get(Payment,payment_id)
    if not p or (user.role!="ADMIN" and user.id not in {p.owner_id,p.tenant_id}):raise HTTPException(404,"Payment not found")
    r=db.scalar(select(PaymentReceipt).where(PaymentReceipt.payment_id==payment_id))
    if p.payment_status!="PAID":raise HTTPException(409,"Receipt is available after payment approval")
    return {"success":True,"message":"Application-generated payment acknowledgement","data":{"receipt_number":r.receipt_number if r else None,"amount":str(p.amount),"payment_method":p.payment_method,"payment_date":str(p.payment_date),"transaction_reference":p.transaction_reference,"status":"PAID","disclaimer":"Application-generated acknowledgement, not a bank-issued receipt"},"meta":None}

@router.get("/{payment_id}/receipt.pdf")
def receipt_pdf(payment_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    payment = db.get(Payment, payment_id)
    if not payment or (user.role != "ADMIN" and user.id not in {payment.owner_id, payment.tenant_id}):
        raise HTTPException(404, "Payment not found")
    if payment.payment_status != "PAID":
        raise HTTPException(409, "Receipt is available after owner approval")
    receipt = db.scalar(select(PaymentReceipt).where(PaymentReceipt.payment_id == payment_id))
    if receipt and receipt.pdf_path:
        try:
            raw = read_stored_bytes(receipt.pdf_path)
            return Response(raw, media_type="application/pdf", headers={"Content-Disposition":f'attachment; filename="rent-receipt-{payment.id[:8]}.pdf"', "Cache-Control": "no-store"})
        except HTTPException:
            pass
    owner, tenant, prop = db.get(User, payment.owner_id), db.get(User, payment.tenant_id), db.get(Property, payment.property_id)
    pdf = payment_receipt_pdf(
        receipt.receipt_number if receipt else f"RENT-{payment.id[:8].upper()}",
        owner.full_name if owner else "Owner",
        tenant.full_name if tenant else "Tenant",
        prop.title if prop else "Property",
        str(payment.amount),
        payment.payment_method,
        str(payment.payment_date),
        transaction_reference=payment.transaction_reference or "",
        payment_purpose=payment.payment_purpose,
        property_address=(prop.full_address or prop.address or "") if prop else "",
        generated_at=datetime.utcnow().isoformat(timespec="seconds"),
        owner_details=(owner.email or owner.phone or "") if owner else "",
        billing_period=_billing_label(payment.billing_period, payment.due_date),
    )
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition":f'attachment; filename="rent-receipt-{payment.id[:8]}.pdf"', "Cache-Control": "no-store"})

