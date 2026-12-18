import base64
from datetime import date, datetime, timedelta
import hashlib
import os
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    AuditLog,
    Enquiry,
    Notification,
    OwnerIncomeRecord,
    OwnerPaymentSettings,
    PossessionHandover,
    Property,
    PropertyImage,
    PropertyPayment,
    PurchaseNegotiation,
    PurchaseRequest,
    PurchaseTerms,
    RegistrationRecord,
    SaleAgreement,
    SaleAgreementSignature,
    SaleAgreementVersion,
    SaleStatusHistory,
    SaleTransaction,
    User,
    UserProfile,
)
from app.schemas.purchase import (
    AgreementGenerateRequest,
    AgreementReviewRequest,
    HandoverConfirmRequest,
    LoanStatusUpdateRequest,
    NegotiationCounterCreate,
    OwnerOfferDecision,
    PaymentVerifyRequest,
    PurchaseOfferCreate,
    PurchaseTermsCreate,
    RegistrationUpdateRequest,
    SignatureSubmitRequest,
)
from app.utils.pdf_generator import payment_receipt_pdf, sale_agreement_pdf
from app.utils.private_storage import read_private_bytes, save_private_bytes
from app.services.storage_service import (
    commit_or_cleanup,
    delete_stored_object,
    detect_media_type,
    read_stored_bytes,
    validate_document_bytes,
)

router = APIRouter()

TERMINAL_STATUSES = {
    "OFFER_REJECTED",
    "AGREEMENT_REJECTED",
    "PAYMENT_REJECTED",
    "TRANSACTION_CANCELLED",
    "TRANSACTION_COMPLETED",
}


def _notify_once(
    db: Session,
    *,
    user_id: str,
    title: str,
    message: str,
    reference_type: str,
    reference_id: str,
):
    cutoff = datetime.utcnow() - timedelta(seconds=20)
    existing = db.scalar(
        select(Notification).where(
            Notification.user_id == user_id,
            Notification.title == title,
            Notification.reference_type == reference_type,
            Notification.reference_id == reference_id,
            Notification.created_at >= cutoff,
        )
    )
    if not existing:
        db.add(
            Notification(
                user_id=user_id,
                title=title,
                message=message,
                notification_type="PURCHASE",
                reference_type=reference_type,
                reference_id=reference_id,
            )
        )


def _get_authorized_purchase(
    db: Session,
    purchase_id: str,
    user: User,
    *,
    role_required: str | None = None,
) -> PurchaseRequest:
    pr = db.get(PurchaseRequest, purchase_id)
    if not pr:
        raise HTTPException(404, "Purchase request not found")
    if user.role != "ADMIN" and user.id not in {pr.buyer_id, pr.owner_id}:
        raise HTTPException(403, "Not authorized to access this purchase transaction")
    if role_required == "BUYER" and user.id != pr.buyer_id and user.role != "ADMIN":
        raise HTTPException(403, "Only the transaction buyer can perform this action")
    if role_required == "OWNER" and user.id != pr.owner_id and user.role != "ADMIN":
        raise HTTPException(403, "Only the property owner can perform this action")
    return pr


def _require_status(pr: PurchaseRequest, allowed: set[str], detail: str):
    if pr.status not in allowed:
        raise HTTPException(409, detail)


def _valid_file_signature(content: bytes, content_type: str) -> bool:
    signatures = {
        "image/jpeg": content.startswith(b"\xff\xd8\xff"),
        "image/png": content.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": len(content) >= 12 and content.startswith(b"RIFF") and content[8:12] == b"WEBP",
        "application/pdf": content.startswith(b"%PDF-"),
    }
    return signatures.get(content_type, False)


def _user_summary(db: Session, user_id: str) -> dict | None:
    u = db.get(User, user_id)
    if not u:
        return None
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == u.id))
    return {
        "id": u.id,
        "name": u.full_name,
        "email": u.email,
        "phone": u.phone,
        "address": prof.address if prof else None,
        "city": prof.city if prof else None,
    }


def _serialize_purchase(db: Session, pr: PurchaseRequest, viewer: User) -> dict:
    prop = db.get(Property, pr.property_id)
    cover = db.scalar(
        select(PropertyImage.image_url)
        .where(PropertyImage.property_id == pr.property_id, PropertyImage.is_cover.is_(True))
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ) or db.scalar(
        select(PropertyImage.image_url)
        .where(PropertyImage.property_id == pr.property_id)
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    )

    negotiations = db.scalars(
        select(PurchaseNegotiation)
        .where(PurchaseNegotiation.purchase_request_id == pr.id)
        .order_by(PurchaseNegotiation.created_at.asc())
    ).all()

    terms_list = db.scalars(
        select(PurchaseTerms)
        .where(PurchaseTerms.purchase_request_id == pr.id)
        .order_by(PurchaseTerms.version.desc())
    ).all()
    active_terms = next((t for t in terms_list if t.is_active), terms_list[0] if terms_list else None)

    sa = db.get(SaleAgreement, pr.sale_agreement_id) if pr.sale_agreement_id else None
    sa_versions = (
        db.scalars(
            select(SaleAgreementVersion)
            .where(SaleAgreementVersion.sale_agreement_id == sa.id)
            .order_by(SaleAgreementVersion.version.desc())
        ).all()
        if sa
        else []
    )
    sa_signatures = (
        db.scalars(
            select(SaleAgreementSignature)
            .where(
                SaleAgreementSignature.agreement_id == sa.id,
                SaleAgreementSignature.agreement_version == sa.version,
            )
        ).all()
        if sa
        else []
    )

    payments = db.scalars(
        select(PropertyPayment)
        .where(PropertyPayment.purchase_request_id == pr.id)
        .order_by(PropertyPayment.created_at.desc())
    ).all()

    reg = db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id))
    handover = db.scalar(select(PossessionHandover).where(PossessionHandover.purchase_request_id == pr.id))

    verified_advance = sum(
        float(p.amount) for p in payments if p.status == "VERIFIED" and p.payment_stage == "ADVANCE"
    )
    verified_balance = sum(
        float(p.amount) for p in payments if p.status == "VERIFIED" and p.payment_stage == "BALANCE"
    )
    total_verified = verified_advance + verified_balance

    upi_settings = db.scalar(
        select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == pr.owner_id)
    )
    owner_user = db.get(User, pr.owner_id)
    can_view_payment_details = (sa and sa.agreement_status == "SIGNED") or pr.status in {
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

    buyer_summary = _user_summary(db, pr.buyer_id)
    owner_summary = _user_summary(db, pr.owner_id)
    user_names = {}
    if buyer_summary:
        user_names[pr.buyer_id] = buyer_summary["name"]
    if owner_summary:
        user_names[pr.owner_id] = owner_summary["name"]

    return {
        "id": pr.id,
        "enquiry_id": pr.enquiry_id,
        "property_id": pr.property_id,
        "buyer_id": pr.buyer_id,
        "owner_id": pr.owner_id,
        "sale_transaction_id": pr.sale_transaction_id,
        "sale_agreement_id": pr.sale_agreement_id,
        "offered_price": float(pr.offered_price),
        "current_agreed_price": float(pr.current_agreed_price) if pr.current_agreed_price is not None else float(pr.offered_price),
        "payment_method": pr.payment_method,
        "expected_purchase_date": pr.expected_purchase_date.isoformat() if pr.expected_purchase_date else None,
        "buyer_message": pr.buyer_message,
        "owner_notes": pr.owner_notes,
        "status": pr.status,
        "created_at": pr.created_at.isoformat() if pr.created_at else None,
        "updated_at": pr.updated_at.isoformat() if pr.updated_at else None,
        "property_summary": (
            {
                "id": prop.id,
                "title": prop.title,
                "purpose": prop.purpose,
                "property_type": prop.property_type,
                "selling_price": float(prop.selling_price or 0),
                "area_sqft": float(prop.area_sqft or 0),
                "address": prop.full_address or prop.address or prop.locality or prop.city,
                "city": prop.city,
                "state": prop.state,
                "status": prop.status,
                "cover_image": cover or "/images/apartment-2.jpg",
            }
            if prop
            else None
        ),
        "buyer_summary": buyer_summary,
        "owner_summary": owner_summary,
        "negotiations": [
            {
                "id": n.id,
                "proposed_by": n.proposed_by,
                "proposer_role": n.proposer_role,
                "proposer_name": user_names.get(n.proposed_by) or n.proposer_role,
                "proposed_price": float(n.proposed_price),
                "message": n.message,
                "decision": n.decision,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in negotiations
        ],
        "active_terms": (
            {
                "id": active_terms.id,
                "version": active_terms.version,
                "final_price": float(active_terms.final_price),
                "advance_amount": float(active_terms.advance_amount),
                "remaining_balance": float(active_terms.remaining_balance),
                "payment_method": active_terms.payment_method,
                "payment_schedule": active_terms.payment_schedule,
                "expected_registration_date": active_terms.expected_registration_date.isoformat(),
                "expected_possession_date": active_terms.expected_possession_date.isoformat(),
                "additional_terms": active_terms.additional_terms,
                "buyer_confirmed": active_terms.buyer_confirmed,
                "buyer_confirmed_at": active_terms.buyer_confirmed_at.isoformat() if active_terms.buyer_confirmed_at else None,
                "owner_confirmed": active_terms.owner_confirmed,
                "owner_confirmed_at": active_terms.owner_confirmed_at.isoformat() if active_terms.owner_confirmed_at else None,
                "both_confirmed": bool(active_terms.buyer_confirmed and active_terms.owner_confirmed),
                "created_at": active_terms.created_at.isoformat() if active_terms.created_at else None,
            }
            if active_terms
            else None
        ),
        "terms_versions": [
            {
                "id": t.id,
                "version": t.version,
                "final_price": float(t.final_price),
                "advance_amount": float(t.advance_amount),
                "remaining_balance": float(t.remaining_balance),
                "buyer_confirmed": t.buyer_confirmed,
                "owner_confirmed": t.owner_confirmed,
                "is_active": t.is_active,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in terms_list
        ],
        "sale_agreement": (
            {
                "id": sa.id,
                "agreement_number": sa.agreement_number,
                "version": sa.version,
                "terms_version": sa.terms_version,
                "agreement_status": sa.agreement_status,
                "structured_terms": sa.structured_terms,
                "document_hash": sa.document_hash,
                "buyer_approved": sa.buyer_approved,
                "buyer_approved_at": sa.buyer_approved_at.isoformat() if sa.buyer_approved_at else None,
                "buyer_signature_status": sa.buyer_signature_status,
                "seller_signature_status": sa.seller_signature_status,
                "buyer_signed_at": sa.buyer_signed_at.isoformat() if sa.buyer_signed_at else None,
                "seller_signed_at": sa.seller_signed_at.isoformat() if sa.seller_signed_at else None,
                "change_request": sa.change_request,
                "rejection_reason": sa.rejection_reason,
                "signatures": [
                    {
                        "id": sig.id,
                        "role": sig.role,
                        "user_id": sig.user_id,
                        "agreement_version": sig.agreement_version,
                        "document_hash": sig.document_hash,
                        "signed_at": sig.signed_at.isoformat() if sig.signed_at else None,
                    }
                    for sig in sa_signatures
                ],
                "versions": [
                    {
                        "id": v.id,
                        "version": v.version,
                        "agreement_number": v.agreement_number,
                        "document_hash": v.document_hash,
                        "change_notes": v.change_notes,
                        "created_at": v.created_at.isoformat() if v.created_at else None,
                    }
                    for v in sa_versions
                ],
            }
            if sa
            else None
        ),
        "payment_summary": {
            "total_price": float(active_terms.final_price) if active_terms else float(pr.current_agreed_price or pr.offered_price),
            "advance_required": float(active_terms.advance_amount) if active_terms else 0.0,
            "verified_advance": verified_advance,
            "verified_balance": verified_balance,
            "total_verified": total_verified,
            "remaining_balance": max(
                (float(active_terms.final_price) if active_terms else float(pr.current_agreed_price or pr.offered_price)) - total_verified,
                0.0,
            ),
            "upi_id": (upi_settings.upi_id if upi_settings else (owner_user.upi_id if owner_user else None)) if can_view_payment_details else None,
            "upi_display_name": (upi_settings.display_name if upi_settings else (owner_user.full_name if owner_user else None)) if can_view_payment_details else None,
            "upi_instructions": (upi_settings.instructions if upi_settings else None) if can_view_payment_details else None,
            "has_upi_qr": bool((upi_settings and upi_settings.qr_storage_path) or (owner_user and owner_user.upi_qr_path)) if can_view_payment_details else False,
        },
        "payments": [
            {
                "id": pay.id,
                "payment_stage": pay.payment_stage,
                "amount": float(pay.amount),
                "payment_method": pay.payment_method,
                "utr_reference": pay.utr_reference,
                "payment_date": pay.payment_date.isoformat() if pay.payment_date else None,
                "has_screenshot": bool(pay.screenshot_path),
                "status": pay.status,
                "verification_remarks": pay.verification_remarks,
                "verified_at": pay.verified_at.isoformat() if pay.verified_at else None,
                "receipt_number": pay.receipt_number,
                "has_receipt": bool(pay.receipt_pdf_path or pay.status == "VERIFIED"),
                "loan_bank_name": pay.loan_bank_name,
                "loan_application_status": pay.loan_application_status,
                "loan_disbursed_amount": float(pay.loan_disbursed_amount) if pay.loan_disbursed_amount is not None else None,
                "created_at": pay.created_at.isoformat() if pay.created_at else None,
            }
            for pay in payments
        ],
        "registration": (
            {
                "id": reg.id,
                "sale_deed_status": reg.sale_deed_status,
                "appointment_date": reg.appointment_date.isoformat() if reg.appointment_date else None,
                "registration_status": reg.registration_status,
                "registration_office": reg.registration_office,
                "registration_reference_number": reg.registration_reference_number,
                "has_proof": bool(reg.proof_document_path),
                "proof_file_name": reg.proof_file_name,
                "updated_at": reg.updated_at.isoformat() if reg.updated_at else None,
            }
            if reg
            else None
        ),
        "handover": (
            {
                "id": handover.id,
                "handover_date": handover.handover_date.isoformat() if handover.handover_date else None,
                "owner_confirmed": handover.owner_confirmed,
                "owner_confirmed_at": handover.owner_confirmed_at.isoformat() if handover.owner_confirmed_at else None,
                "owner_remarks": handover.owner_remarks,
                "buyer_confirmed": handover.buyer_confirmed,
                "buyer_confirmed_at": handover.buyer_confirmed_at.isoformat() if handover.buyer_confirmed_at else None,
                "buyer_remarks": handover.buyer_remarks,
                "status": handover.status,
            }
            if handover
            else None
        ),
    }


def _generate_and_store_agreement_pdf(
    db: Session,
    pr: PurchaseRequest,
    sa: SaleAgreement,
    terms: PurchaseTerms,
    *,
    actor_id: str,
    change_notes: str | None = None,
    cancellation_refund: str | None = None,
    dispute_resolution: str | None = None,
) -> SaleAgreementVersion:
    prop = db.get(Property, pr.property_id)
    seller = _user_summary(db, pr.owner_id) or {}
    buyer = _user_summary(db, pr.buyer_id) or {}
    sigs = db.scalars(
        select(SaleAgreementSignature).where(
            SaleAgreementSignature.agreement_id == sa.id,
            SaleAgreementSignature.agreement_version == sa.version,
        )
    ).all()
    seller_sig = next((s for s in sigs if s.role == "seller"), None)
    buyer_sig = next((s for s in sigs if s.role == "buyer"), None)

    structured = {
        "agreement_id": sa.id,
        "agreement_number": sa.agreement_number,
        "agreement_date": date.today().isoformat(),
        "version": sa.version,
        "seller_name": seller.get("name", "-"),
        "seller_email": seller.get("email", "-"),
        "seller_phone": seller.get("phone", "-"),
        "seller_address": seller.get("address") or seller.get("city") or "-",
        "buyer_name": buyer.get("name", "-"),
        "buyer_email": buyer.get("email", "-"),
        "buyer_phone": buyer.get("phone", "-"),
        "buyer_address": buyer.get("address") or buyer.get("city") or "-",
        "property_title": prop.title if prop else "-",
        "property_type": prop.property_type if prop else "-",
        "property_area": (
            f"{prop.land_area} {prop.area_unit}"
            if prop and prop.land_area is not None and prop.area_unit
            else (str(prop.area_sqft) if prop and prop.area_sqft else "-")
        ),
        "property_address": prop.full_address or prop.address or "-" if prop else "-",
        "property_description": prop.description if prop else "-",
        "sale_price": f"{float(terms.final_price):,.2f}",
        "advance_amount": f"{float(terms.advance_amount):,.2f}",
        "remaining_balance": f"{float(terms.remaining_balance):,.2f}",
        "payment_method": terms.payment_method,
        "payment_schedule": terms.payment_schedule,
        "expected_registration_date": terms.expected_registration_date.isoformat(),
        "expected_possession_date": terms.expected_possession_date.isoformat(),
        "additional_terms": terms.additional_terms or "Standard terms apply.",
        "cancellation_refund": cancellation_refund or "Any cancellation and refund must be mutually recorded in writing.",
        "dispute_resolution": dispute_resolution or "Disputes shall be resolved amicably prior to legal recourse.",
        "document_hash": sa.document_hash or "Generated after both parties submit signatures",
        "seller_signature_path": seller_sig.signature_path if seller_sig else None,
        "buyer_signature_path": buyer_sig.signature_path if buyer_sig else None,
        "seller_signed_at": seller_sig.signed_at.isoformat(sep=" ", timespec="seconds") if seller_sig and seller_sig.signed_at else "",
        "buyer_signed_at": buyer_sig.signed_at.isoformat(sep=" ", timespec="seconds") if buyer_sig and buyer_sig.signed_at else "",
    }
    pdf_bytes = sale_agreement_pdf(structured)
    stored_ref = save_private_bytes(
        category="sale-agreements",
        owner_scope_id=pr.id,
        filename=f"{sa.agreement_number}-v{sa.version}.pdf",
        content=pdf_bytes,
        content_type="application/pdf",
        db=db,
        actor_id=actor_id,
        property_id=pr.property_id,
        transaction_id=pr.id,
    )
    sa.structured_terms = structured
    sa.draft_document_path = stored_ref
    if sa.agreement_status == "SIGNED":
        sa.final_document_path = stored_ref

    ver_row = db.scalar(
        select(SaleAgreementVersion).where(
            SaleAgreementVersion.sale_agreement_id == sa.id,
            SaleAgreementVersion.version == sa.version,
        )
    )
    if not ver_row:
        ver_row = SaleAgreementVersion(
            sale_agreement_id=sa.id,
            version=sa.version,
            agreement_number=sa.agreement_number,
            structured_terms=structured,
            document_path=stored_ref,
            document_hash=sa.document_hash,
            change_notes=change_notes,
            created_by=actor_id,
        )
        db.add(ver_row)
    else:
        ver_row.structured_terms = structured
        ver_row.document_path = stored_ref
        ver_row.document_hash = sa.document_hash
    return ver_row


@router.post("")
def create_purchase_offer(
    data: PurchaseOfferCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "BUYER":
        raise HTTPException(403, "Only buyers can initiate a purchase offer")

    enquiry = db.get(Enquiry, data.enquiry_id)
    if not enquiry or enquiry.user_id != user.id:
        raise HTTPException(403, "Only the buyer associated with this visit can submit a purchase offer")
    is_visit_accepted = (
        enquiry.visit_status == "ACCEPTED"
        or (enquiry.visit_status is None and enquiry.status == "VISIT_ACCEPTED")
    )
    if not is_visit_accepted:
        raise HTTPException(409, "An accepted property visit is required before proceeding to purchase")

    prop = db.get(Property, enquiry.property_id)
    if not prop or prop.purpose.upper() not in {"SALE", "BOTH"} or prop.status != "AVAILABLE" or prop.approval_status not in {"APPROVED", "PUBLISHED"}:
        raise HTTPException(409, "This property is no longer available for purchase")

    duplicate_visit_offer = db.scalar(
        select(PurchaseRequest).where(PurchaseRequest.enquiry_id == enquiry.id)
    )
    if duplicate_visit_offer:
        raise HTTPException(409, "A purchase request has already been submitted for this accepted visit")

    existing_active = db.scalar(
        select(PurchaseRequest).where(
            PurchaseRequest.property_id == prop.id,
            PurchaseRequest.buyer_id == user.id,
            PurchaseRequest.status.notin_(TERMINAL_STATUSES),
        )
    )
    if existing_active:
        raise HTTPException(409, "You already have an active purchase request for this property")

    pr = PurchaseRequest(
        enquiry_id=enquiry.id,
        property_id=prop.id,
        buyer_id=user.id,
        owner_id=prop.owner_id,
        offered_price=data.offered_price,
        current_agreed_price=data.offered_price,
        payment_method=data.payment_method,
        expected_purchase_date=data.expected_purchase_date,
        buyer_message=data.message,
        status="PURCHASE_REQUESTED",
    )
    db.add(pr)
    db.flush()

    db.add(
        PurchaseNegotiation(
            purchase_request_id=pr.id,
            proposed_by=user.id,
            proposer_role="BUYER",
            proposed_price=data.offered_price,
            message=data.message or "Initial purchase offer submitted.",
            decision="OFFER",
        )
    )
    _notify_once(
        db,
        user_id=prop.owner_id,
        title="New purchase offer received",
        message=f"{user.full_name} offered INR {data.offered_price:,.0f} for {prop.title}.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    db.add(AuditLog(actor_id=user.id, action="PURCHASE_REQUESTED", entity_type="purchase_request", entity_id=pr.id))
    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Purchase offer submitted", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.get("")
def list_purchases(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = select(PurchaseRequest)
    if user.role == "BUYER":
        stmt = stmt.where(PurchaseRequest.buyer_id == user.id)
    elif user.role == "OWNER":
        stmt = stmt.where(PurchaseRequest.owner_id == user.id)
    elif user.role != "ADMIN":
        raise HTTPException(403, "Only buyers, owners, and admins can access purchase records")
    rows = db.scalars(stmt.order_by(PurchaseRequest.created_at.desc())).all()
    if not rows:
        return {"success": True, "message": "Purchase transactions loaded", "data": [], "meta": {"total": 0}}

    prop_ids = list({r.property_id for r in rows})
    user_ids = list({r.buyer_id for r in rows} | {r.owner_id for r in rows})
    props = {p.id: p for p in db.scalars(select(Property).where(Property.id.in_(prop_ids))).all()}
    imgs = db.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id.in_(prop_ids))
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ).all()
    cover_map: dict[str, str] = {}
    for img in imgs:
        if img.property_id not in cover_map or img.is_cover:
            cover_map[img.property_id] = img.image_url
    users_map = {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
    profiles_map = {p.user_id: p for p in db.scalars(select(UserProfile).where(UserProfile.user_id.in_(user_ids))).all()}

    def _fast_user(uid_val: str):
        u = users_map.get(uid_val)
        if not u:
            return None
        prof = profiles_map.get(uid_val)
        return {
            "id": u.id,
            "name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "address": prof.address if prof else None,
            "city": prof.city if prof else None,
        }

    data = []
    for pr in rows:
        prop = props.get(pr.property_id)
        data.append(
            {
                "id": pr.id,
                "enquiry_id": pr.enquiry_id,
                "property_id": pr.property_id,
                "buyer_id": pr.buyer_id,
                "owner_id": pr.owner_id,
                "sale_transaction_id": pr.sale_transaction_id,
                "sale_agreement_id": pr.sale_agreement_id,
                "offered_price": float(pr.offered_price),
                "current_agreed_price": float(pr.current_agreed_price) if pr.current_agreed_price is not None else float(pr.offered_price),
                "payment_method": pr.payment_method,
                "expected_purchase_date": pr.expected_purchase_date.isoformat() if pr.expected_purchase_date else None,
                "buyer_message": pr.buyer_message,
                "owner_notes": pr.owner_notes,
                "status": pr.status,
                "created_at": pr.created_at.isoformat() if pr.created_at else None,
                "updated_at": pr.updated_at.isoformat() if pr.updated_at else None,
                "property_summary": (
                    {
                        "id": prop.id,
                        "title": prop.title,
                        "purpose": prop.purpose,
                        "property_type": prop.property_type,
                        "selling_price": float(prop.selling_price or 0),
                        "area_sqft": float(prop.area_sqft or 0),
                        "address": prop.full_address or prop.address or prop.locality or prop.city,
                        "city": prop.city,
                        "state": prop.state,
                        "status": prop.status,
                        "cover_image": cover_map.get(prop.id) or "/images/apartment-2.jpg",
                    }
                    if prop
                    else None
                ),
                "buyer_summary": _fast_user(pr.buyer_id),
                "owner_summary": _fast_user(pr.owner_id),
            }
        )

    return {
        "success": True,
        "message": "Purchase transactions loaded",
        "data": data,
        "meta": {"total": len(rows)},
    }


@router.get("/{purchase_id}")
def get_purchase(purchase_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pr = _get_authorized_purchase(db, purchase_id, user)
    return {"success": True, "message": "Purchase transaction", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/offer-decision")
def owner_offer_decision(
    purchase_id: str,
    data: OwnerOfferDecision,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="OWNER")
    _require_status(pr, {"PURCHASE_REQUESTED", "OFFER_UNDER_REVIEW", "NEGOTIATION"}, "Offer decision is not valid at the current stage")

    latest = db.scalar(
        select(PurchaseNegotiation)
        .where(PurchaseNegotiation.purchase_request_id == pr.id)
        .order_by(PurchaseNegotiation.created_at.desc())
    )
    latest_price = float(latest.proposed_price) if latest else float(pr.offered_price)
    prop = db.get(Property, pr.property_id)

    if data.action == "accept":
        pr.status = "OFFER_ACCEPTED"
        pr.current_agreed_price = latest_price
        if data.message:
            pr.owner_notes = data.message
        db.add(
            PurchaseNegotiation(
                purchase_request_id=pr.id,
                proposed_by=user.id,
                proposer_role="OWNER",
                proposed_price=latest_price,
                message=data.message or "Owner accepted the offer price.",
                decision="ACCEPTED",
            )
        )
        _notify_once(
            db,
            user_id=pr.buyer_id,
            title="Purchase offer accepted",
            message=f"The owner accepted your offer of INR {latest_price:,.0f} for {prop.title if prop else 'the property'}. Proceed to confirm purchase terms.",
            reference_type="purchase",
            reference_id=pr.id,
        )
    elif data.action == "reject":
        pr.status = "OFFER_REJECTED"
        if data.message:
            pr.owner_notes = data.message
        db.add(
            PurchaseNegotiation(
                purchase_request_id=pr.id,
                proposed_by=user.id,
                proposer_role="OWNER",
                proposed_price=latest_price,
                message=data.message or "Owner rejected the purchase offer.",
                decision="REJECTED",
            )
        )
        _notify_once(
            db,
            user_id=pr.buyer_id,
            title="Purchase offer rejected",
            message=f"The owner declined your purchase offer for {prop.title if prop else 'the property'}.",
            reference_type="purchase",
            reference_id=pr.id,
        )
    else:
        pr.status = "NEGOTIATION"
        pr.current_agreed_price = data.counter_price
        if data.message:
            pr.owner_notes = data.message
        db.add(
            PurchaseNegotiation(
                purchase_request_id=pr.id,
                proposed_by=user.id,
                proposer_role="OWNER",
                proposed_price=data.counter_price,
                message=data.message or "Owner requested price negotiation.",
                decision="COUNTER",
            )
        )
        _notify_once(
            db,
            user_id=pr.buyer_id,
            title="Price negotiation requested",
            message=f"The owner proposed INR {data.counter_price:,.0f} for {prop.title if prop else 'the property'}.",
            reference_type="purchase",
            reference_id=pr.id,
        )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Offer updated", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/negotiate")
def negotiate_price(
    purchase_id: str,
    data: NegotiationCounterCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    _require_status(pr, {"PURCHASE_REQUESTED", "OFFER_UNDER_REVIEW", "NEGOTIATION"}, "Price negotiation is closed for this stage")

    actor_role = "BUYER" if user.id == pr.buyer_id else "OWNER"
    recipient_id = pr.owner_id if actor_role == "BUYER" else pr.buyer_id
    prop = db.get(Property, pr.property_id)

    latest = db.scalar(
        select(PurchaseNegotiation)
        .where(PurchaseNegotiation.purchase_request_id == pr.id)
        .order_by(PurchaseNegotiation.created_at.desc())
    )
    if data.accept_current:
        if not latest:
            raise HTTPException(409, "No active proposal to accept")
        if latest.proposed_by == user.id:
            raise HTTPException(409, "Waiting for the other party to respond to your proposal")
        pr.status = "OFFER_ACCEPTED"
        pr.current_agreed_price = float(latest.proposed_price)
        db.add(
            PurchaseNegotiation(
                purchase_request_id=pr.id,
                proposed_by=user.id,
                proposer_role=actor_role,
                proposed_price=latest.proposed_price,
                message=data.message or f"{actor_role.title()} agreed to INR {float(latest.proposed_price):,.0f}.",
                decision="ACCEPTED",
            )
        )
        _notify_once(
            db,
            user_id=recipient_id,
            title="Negotiated purchase price agreed",
            message=f"Final price INR {float(latest.proposed_price):,.0f} agreed for {prop.title if prop else 'the property'}. Confirm purchase terms next.",
            reference_type="purchase",
            reference_id=pr.id,
        )
    else:
        pr.status = "NEGOTIATION"
        pr.current_agreed_price = data.proposed_price
        db.add(
            PurchaseNegotiation(
                purchase_request_id=pr.id,
                proposed_by=user.id,
                proposer_role=actor_role,
                proposed_price=data.proposed_price,
                message=data.message or f"Counter proposal of INR {data.proposed_price:,.0f}.",
                decision="COUNTER",
            )
        )
        _notify_once(
            db,
            user_id=recipient_id,
            title="Revised purchase price proposed",
            message=f"{user.full_name} proposed INR {data.proposed_price:,.0f} for {prop.title if prop else 'the property'}.",
            reference_type="purchase",
            reference_id=pr.id,
        )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Negotiation recorded", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/terms")
def submit_terms(
    purchase_id: str,
    data: PurchaseTermsCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    _require_status(pr, {"OFFER_ACCEPTED", "TERMS_CONFIRMED"}, "Purchase price must be accepted before setting terms")

    actor_role = "BUYER" if user.id == pr.buyer_id else "OWNER"
    recipient_id = pr.owner_id if actor_role == "BUYER" else pr.buyer_id
    remaining = round(float(data.final_price) - float(data.advance_amount), 2)

    existing_versions = db.scalars(
        select(PurchaseTerms)
        .where(PurchaseTerms.purchase_request_id == pr.id)
        .order_by(PurchaseTerms.version.desc())
    ).all()
    next_ver = (existing_versions[0].version + 1) if existing_versions else 1
    for prev in existing_versions:
        prev.is_active = False

    now = datetime.utcnow()
    terms = PurchaseTerms(
        purchase_request_id=pr.id,
        version=next_ver,
        final_price=data.final_price,
        advance_amount=data.advance_amount,
        remaining_balance=remaining,
        payment_method=data.payment_method,
        payment_schedule=data.payment_schedule.strip(),
        expected_registration_date=data.expected_registration_date,
        expected_possession_date=data.expected_possession_date,
        additional_terms=data.additional_terms.strip() if data.additional_terms else None,
        buyer_confirmed=(actor_role == "BUYER"),
        buyer_confirmed_at=(now if actor_role == "BUYER" else None),
        owner_confirmed=(actor_role == "OWNER"),
        owner_confirmed_at=(now if actor_role == "OWNER" else None),
        is_active=True,
        created_by=user.id,
    )
    db.add(terms)
    pr.status = "OFFER_ACCEPTED"
    pr.current_agreed_price = data.final_price
    pr.payment_method = data.payment_method

    prop = db.get(Property, pr.property_id)
    _notify_once(
        db,
        user_id=recipient_id,
        title=f"Purchase terms v{next_ver} submitted for confirmation",
        message=f"{user.full_name} submitted purchase terms (Price INR {data.final_price:,.0f}, Advance INR {data.advance_amount:,.0f}) for {prop.title if prop else 'the property'}.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    db.commit()
    db.refresh(pr)
    return {"success": True, "message": f"Purchase terms v{next_ver} saved; awaiting confirmation from the other party", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/terms/{terms_id}/confirm")
def confirm_terms(
    purchase_id: str,
    terms_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    _require_status(pr, {"OFFER_ACCEPTED", "TERMS_CONFIRMED"}, "Terms cannot be confirmed at the current stage")

    terms = db.get(PurchaseTerms, terms_id)
    if not terms or terms.purchase_request_id != pr.id or not terms.is_active:
        raise HTTPException(404, "Active purchase terms version not found")

    now = datetime.utcnow()
    actor_role = "BUYER" if user.id == pr.buyer_id else "OWNER"
    if actor_role == "BUYER":
        terms.buyer_confirmed = True
        terms.buyer_confirmed_at = now
    else:
        terms.owner_confirmed = True
        terms.owner_confirmed_at = now

    if terms.buyer_confirmed and terms.owner_confirmed:
        pr.status = "TERMS_CONFIRMED"
        prop = db.get(Property, pr.property_id)
        for uid_val in (pr.buyer_id, pr.owner_id):
            _notify_once(
                db,
                user_id=uid_val,
                title="Purchase terms confirmed by both parties",
                message=f"Final purchase terms v{terms.version} are confirmed for {prop.title if prop else 'the property'}. Owner may now generate the sale agreement.",
                reference_type="purchase",
                reference_id=pr.id,
            )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Purchase terms confirmed", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/agreement/generate")
def generate_purchase_agreement(
    purchase_id: str,
    data: AgreementGenerateRequest | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="OWNER")
    _require_status(
        pr,
        {"TERMS_CONFIRMED", "AGREEMENT_DRAFT", "PENDING_BUYER_REVIEW"},
        "Both parties must confirm purchase terms before generating a sale agreement",
    )
    terms = db.scalar(
        select(PurchaseTerms).where(PurchaseTerms.purchase_request_id == pr.id, PurchaseTerms.is_active.is_(True))
    )
    if not terms or not (terms.buyer_confirmed and terms.owner_confirmed):
        raise HTTPException(409, "Active purchase terms must be confirmed by both buyer and owner first")

    sa = db.get(SaleAgreement, pr.sale_agreement_id) if pr.sale_agreement_id else None
    if not sa:
        agreement_number = f"SALE-{datetime.utcnow().strftime('%Y%m%d')}-{hashlib.sha1(os.urandom(8)).hexdigest()[:6].upper()}"
        sa = SaleAgreement(
            property_id=pr.property_id,
            seller_id=pr.owner_id,
            buyer_id=pr.buyer_id,
            purchase_request_id=pr.id,
            agreement_number=agreement_number,
            version=1,
            terms_version=terms.version,
            agreement_status="PENDING_BUYER_REVIEW",
            structured_terms={},
        )
        db.add(sa)
        db.flush()
        pr.sale_agreement_id = sa.id
    else:
        sa.version += 1
        sa.terms_version = terms.version
        sa.agreement_status = "PENDING_BUYER_REVIEW"
        sa.buyer_approved = False
        sa.buyer_approved_at = None
        sa.buyer_signature_status = "PENDING"
        sa.seller_signature_status = "PENDING"
        sa.buyer_signed_at = None
        sa.seller_signed_at = None
        sa.document_hash = None

    _generate_and_store_agreement_pdf(
        db,
        pr,
        sa,
        terms,
        actor_id=user.id,
        change_notes=data.change_notes if data else None,
        cancellation_refund=data.cancellation_refund if data else None,
        dispute_resolution=data.dispute_resolution if data else None,
    )
    pr.status = "PENDING_BUYER_REVIEW"
    prop = db.get(Property, pr.property_id)
    _notify_once(
        db,
        user_id=pr.buyer_id,
        title=f"Sale agreement v{sa.version} ready for review",
        message=f"Review Sale Agreement {sa.agreement_number} (v{sa.version}) for {prop.title if prop else 'the property'}.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    db.commit()
    db.refresh(pr)
    return {"success": True, "message": f"Sale agreement v{sa.version} generated and sent to buyer", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.get("/{purchase_id}/agreement/pdf")
def download_agreement_pdf(
    purchase_id: str,
    version: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    if not pr.sale_agreement_id:
        raise HTTPException(404, "No sale agreement generated yet")
    sa = db.get(SaleAgreement, pr.sale_agreement_id)
    target_ver = version or sa.version
    ver_row = db.scalar(
        select(SaleAgreementVersion).where(
            SaleAgreementVersion.sale_agreement_id == sa.id,
            SaleAgreementVersion.version == target_ver,
        )
    )
    if not ver_row:
        raise HTTPException(404, "Agreement version not found")
    pdf_bytes = read_private_bytes(ver_row.document_path)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{sa.agreement_number}-v{target_ver}.pdf"'},
    )


@router.post("/{purchase_id}/agreement/review")
def review_agreement(
    purchase_id: str,
    data: AgreementReviewRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="BUYER")
    _require_status(pr, {"PENDING_BUYER_REVIEW"}, "Sale agreement is not currently awaiting buyer review")
    sa = db.get(SaleAgreement, pr.sale_agreement_id)
    if not sa:
        raise HTTPException(404, "Sale agreement not found")
    prop = db.get(Property, pr.property_id)

    if data.action == "approve":
        sa.buyer_approved = True
        sa.buyer_approved_at = datetime.utcnow()
        sa.agreement_status = "PENDING_BUYER_SIGNATURE"
        pr.status = "PENDING_BUYER_SIGNATURE"
        _notify_once(
            db,
            user_id=pr.owner_id,
            title="Buyer approved sale agreement",
            message=f"{user.full_name} approved {sa.agreement_number} v{sa.version} for {prop.title if prop else 'the property'}. Buyer signature is next.",
            reference_type="purchase",
            reference_id=pr.id,
        )
    elif data.action == "request_changes":
        sa.change_request = data.notes.strip()
        sa.agreement_status = "CHANGES_REQUESTED"
        pr.status = "AGREEMENT_DRAFT"
        _notify_once(
            db,
            user_id=pr.owner_id,
            title="Sale agreement changes requested",
            message=f"Buyer requested revisions to {sa.agreement_number}: {data.notes.strip()[:140]}",
            reference_type="purchase",
            reference_id=pr.id,
        )
    else:
        sa.rejection_reason = data.notes.strip()
        sa.agreement_status = "REJECTED"
        pr.status = "AGREEMENT_REJECTED"
        _notify_once(
            db,
            user_id=pr.owner_id,
            title="Sale agreement rejected",
            message=f"Buyer rejected {sa.agreement_number}: {data.notes.strip()[:140]}",
            reference_type="purchase",
            reference_id=pr.id,
        )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Agreement review recorded", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/agreement/sign")
def sign_purchase_agreement(
    purchase_id: str,
    data: SignatureSubmitRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    _require_status(
        pr,
        {"PENDING_BUYER_SIGNATURE", "PENDING_OWNER_SIGNATURE"},
        "Agreement must pass buyer review before signing",
    )
    sa = db.get(SaleAgreement, pr.sale_agreement_id)
    if not sa or not sa.buyer_approved:
        raise HTTPException(409, "Buyer approval is required before signing")

    if pr.status == "PENDING_BUYER_SIGNATURE":
        if user.id != pr.buyer_id:
            raise HTTPException(403, "Buyer signature is required first")
        role = "buyer"
    else:
        if user.id != pr.owner_id:
            raise HTTPException(403, "Owner signature is required next")
        role = "seller"

    if not data.signature_png.startswith("data:image/png;base64,"):
        raise HTTPException(415, "Signature must be a PNG data URL")
    encoded = data.signature_png.split(",", 1)[1]
    try:
        sig_bytes = base64.b64decode(encoded, validate=True)
    except Exception:
        raise HTTPException(415, "Invalid PNG signature data")
    if len(sig_bytes) > 2 * 1024 * 1024:
        raise HTTPException(413, "Signature image exceeds 2 MB")

    existing = db.scalar(
        select(SaleAgreementSignature).where(
            SaleAgreementSignature.agreement_id == sa.id,
            SaleAgreementSignature.user_id == user.id,
            SaleAgreementSignature.agreement_version == sa.version,
        )
    )
    if existing:
        raise HTTPException(409, "This party has already signed this agreement version")

    sig_ref = save_private_bytes(
        category="agreement-signatures",
        owner_scope_id=pr.id,
        filename=f"{role}-v{sa.version}.png",
        content=sig_bytes,
        content_type="image/png",
        db=db,
        actor_id=user.id,
        property_id=pr.property_id,
        transaction_id=pr.id,
    )

    now = datetime.utcnow()
    db.add(
        SaleAgreementSignature(
            agreement_id=sa.id,
            user_id=user.id,
            role=role,
            agreement_version=sa.version,
            signature_path=sig_ref,
            signed_at=now,
        )
    )

    terms = db.scalar(
        select(PurchaseTerms).where(PurchaseTerms.purchase_request_id == pr.id, PurchaseTerms.is_active.is_(True))
    )
    prop = db.get(Property, pr.property_id)

    if role == "buyer":
        sa.buyer_signature_status = "SIGNED"
        sa.buyer_signed_at = now
        sa.agreement_status = "PENDING_OWNER_SIGNATURE"
        pr.status = "PENDING_OWNER_SIGNATURE"
        _notify_once(
            db,
            user_id=pr.owner_id,
            title="Buyer signed sale agreement",
            message=f"{user.full_name} submitted their signature for {sa.agreement_number} v{sa.version}. Your signature is next.",
            reference_type="purchase",
            reference_id=pr.id,
        )
    else:
        sa.seller_signature_status = "SIGNED"
        sa.seller_signed_at = now
        sa.agreement_status = "SIGNED"
        payload = {
            "agreement_id": sa.id,
            "version": sa.version,
            "seller": sa.seller_id,
            "buyer": sa.buyer_id,
            "seller_signed_at": sa.seller_signed_at.isoformat(),
            "buyer_signed_at": sa.buyer_signed_at.isoformat() if sa.buyer_signed_at else "",
        }
        sa.document_hash = hashlib.sha256(str(payload).encode("utf-8")).hexdigest()
        db.flush()
        for sig in db.scalars(
            select(SaleAgreementSignature).where(
                SaleAgreementSignature.agreement_id == sa.id,
                SaleAgreementSignature.agreement_version == sa.version,
            )
        ).all():
            sig.document_hash = sa.document_hash
        if terms:
            _generate_and_store_agreement_pdf(db, pr, sa, terms, actor_id=user.id)

        pr.status = "ADVANCE_PENDING" if (terms and float(terms.advance_amount) > 0) else "BALANCE_PENDING"
        _notify_once(
            db,
            user_id=pr.buyer_id,
            title="Sale agreement signed by both parties",
            message=f"Both parties signed {sa.agreement_number} for {prop.title if prop else 'the property'}. Payment workflow is now unlocked.",
            reference_type="purchase",
            reference_id=pr.id,
        )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Signature recorded", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.get("/{purchase_id}/upi-qr")
def get_owner_upi_qr(purchase_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pr = _get_authorized_purchase(db, purchase_id, user)
    sa = db.get(SaleAgreement, pr.sale_agreement_id) if pr.sale_agreement_id else None
    if not (sa and sa.agreement_status == "SIGNED") and pr.status not in {
        "SIGNED",
        "ADVANCE_PENDING",
        "PENDING_VERIFICATION",
        "ADVANCE_VERIFIED",
        "BALANCE_PENDING",
    }:
        raise HTTPException(403, "Owner UPI QR is only visible after the sale agreement is signed")
    owner_settings = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == pr.owner_id))
    owner_user = db.get(User, pr.owner_id)
    qr_path = (owner_settings.qr_storage_path if owner_settings else None) or (owner_user.upi_qr_path if owner_user else None)
    if not qr_path:
        raise HTTPException(404, "Owner has not uploaded a UPI QR code")
    raw = read_stored_bytes(qr_path)
    media = detect_media_type(qr_path, raw)
    return Response(content=raw, media_type=media, headers={"Cache-Control": "no-store"})


@router.post("/{purchase_id}/payments")
async def submit_purchase_payment(
    purchase_id: str,
    payment_stage: str = Form(...),
    amount: float = Form(...),
    payment_method: str = Form(...),
    utr_reference: str = Form(...),
    payment_date: date = Form(...),
    loan_bank_name: str | None = Form(default=None),
    loan_application_status: str | None = Form(default=None),
    loan_disbursed_amount: float | None = Form(default=None),
    screenshot: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="BUYER")
    stage = payment_stage.upper()
    if stage not in {"ADVANCE", "BALANCE"}:
        raise HTTPException(422, "payment_stage must be ADVANCE or BALANCE")
    if amount <= 0:
        raise HTTPException(422, "Payment amount must be greater than zero")

    sa = db.get(SaleAgreement, pr.sale_agreement_id) if pr.sale_agreement_id else None
    if not sa or sa.agreement_status != "SIGNED":
        raise HTTPException(409, "Sale agreement must be signed by both parties before submitting payments")

    terms = db.scalar(select(PurchaseTerms).where(PurchaseTerms.purchase_request_id == pr.id, PurchaseTerms.is_active.is_(True)))
    verified_advance = sum(
        float(p.amount)
        for p in db.scalars(select(PropertyPayment).where(PropertyPayment.purchase_request_id == pr.id, PropertyPayment.status == "VERIFIED", PropertyPayment.payment_stage == "ADVANCE")).all()
    )
    if stage == "BALANCE" and terms and float(terms.advance_amount) > 0 and verified_advance < float(terms.advance_amount):
        raise HTTPException(409, "Advance payment must be verified by the owner before submitting balance payment")

    clean_utr = utr_reference.strip().upper()
    if not clean_utr:
        raise HTTPException(422, "UTR / Transaction Reference Number is required")
    dup = db.scalar(
        select(PropertyPayment).where(
            PropertyPayment.utr_reference == clean_utr,
            PropertyPayment.status != "REJECTED",
        )
    )
    if dup:
        raise HTTPException(409, "This UTR reference has already been submitted")

    raw = await screenshot.read(10 * 1024 * 1024 + 1)
    detected_mime, ext = validate_document_bytes(
        raw,
        screenshot.content_type,
        allow_images=True,
        max_pdf_bytes=10 * 1024 * 1024,
        max_image_bytes=5 * 1024 * 1024,
    )

    stored_ref = save_private_bytes(
        category="purchase-payments",
        owner_scope_id=pr.id,
        filename=screenshot.filename or f"{stage.lower()}-proof{ext}",
        content=raw,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=pr.property_id,
        transaction_id=pr.id,
    )

    pay = PropertyPayment(
        purchase_request_id=pr.id,
        property_id=pr.property_id,
        buyer_id=pr.buyer_id,
        owner_id=pr.owner_id,
        payment_stage=stage,
        amount=amount,
        payment_method=payment_method.upper(),
        utr_reference=clean_utr,
        payment_date=payment_date,
        screenshot_path=stored_ref,
        status="PENDING_VERIFICATION",
        loan_bank_name=loan_bank_name.strip() if loan_bank_name else None,
        loan_application_status=loan_application_status.upper() if loan_application_status else None,
        loan_disbursed_amount=loan_disbursed_amount,
    )
    db.add(pay)
    pr.status = "PENDING_VERIFICATION"
    prop = db.get(Property, pr.property_id)
    _notify_once(
        db,
        user_id=pr.owner_id,
        title=f"Buyer {stage.title()} payment submitted for verification",
        message=f"UTR {clean_utr} (INR {amount:,.0f}) submitted for {prop.title if prop else 'property'}. Verify credit before approving.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    commit_or_cleanup(db, stored_ref)
    db.refresh(pr)
    return {"success": True, "message": "Payment submitted for owner verification", "data": _serialize_purchase(db, pr, user), "meta": {"payment_id": pay.id}}


@router.get("/{purchase_id}/payments/{pay_id}/screenshot")
def download_payment_screenshot(purchase_id: str, pay_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pr = _get_authorized_purchase(db, purchase_id, user)
    pay = db.get(PropertyPayment, pay_id)
    if not pay or pay.purchase_request_id != pr.id or not pay.screenshot_path:
        raise HTTPException(404, "Payment screenshot not found")
    raw = read_stored_bytes(pay.screenshot_path)
    media = detect_media_type(pay.screenshot_path, raw)
    return Response(content=raw, media_type=media, headers={"Cache-Control": "no-store"})


@router.post("/{purchase_id}/payments/{pay_id}/verify")
def verify_purchase_payment(
    purchase_id: str,
    pay_id: str,
    data: PaymentVerifyRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="OWNER")
    pay = db.get(PropertyPayment, pay_id)
    if not pay or pay.purchase_request_id != pr.id:
        raise HTTPException(404, "Payment not found")
    if pay.status != "PENDING_VERIFICATION":
        raise HTTPException(409, "Only pending payments can be verified or rejected")

    prop = db.get(Property, pr.property_id)
    buyer = db.get(User, pr.buyer_id)
    owner = db.get(User, pr.owner_id)
    terms = db.scalar(select(PurchaseTerms).where(PurchaseTerms.purchase_request_id == pr.id, PurchaseTerms.is_active.is_(True)))

    if data.action == "verify":
        pay.status = "VERIFIED"
        pay.verified_by = user.id
        pay.verified_at = datetime.utcnow()
        pay.verification_remarks = data.remarks.strip() if data.remarks else "Verified by property owner."
        receipt_num = f"PUR-{datetime.utcnow().year}-{pay.id[:8].upper()}"
        pay.receipt_number = receipt_num
        receipt_pdf = payment_receipt_pdf(
            receipt_num,
            owner.full_name if owner else "Owner",
            buyer.full_name if buyer else "Buyer",
            prop.title if prop else "Property",
            f"{float(pay.amount):,.2f}",
            pay.payment_method,
            (pay.payment_date or date.today()).isoformat(),
            transaction_reference=pay.utr_reference or "",
            payment_purpose=f"Property Purchase ({pay.payment_stage})",
            property_address=prop.full_address or prop.address or "" if prop else "",
            generated_at=datetime.utcnow().isoformat(timespec="seconds"),
            owner_details=owner.email if owner else "",
        )
        pay.receipt_pdf_path = save_private_bytes(
            category="purchase-receipts",
            owner_scope_id=pr.id,
            filename=f"{receipt_num}.pdf",
            content=receipt_pdf,
            content_type="application/pdf",
            db=db,
            actor_id=user.id,
            property_id=pr.property_id,
        )
        db.add(
            OwnerIncomeRecord(
                owner_id=pr.owner_id,
                property_id=pr.property_id,
                amount=pay.amount,
                transaction_date=pay.payment_date or date.today(),
            )
        )
        db.flush()

        all_verified = db.scalars(
            select(PropertyPayment).where(PropertyPayment.purchase_request_id == pr.id, PropertyPayment.status == "VERIFIED")
        ).all()
        total_verified = sum(float(item.amount) for item in all_verified)
        verified_adv = sum(float(item.amount) for item in all_verified if item.payment_stage == "ADVANCE")
        target_total = float(terms.final_price) if terms else float(pr.current_agreed_price or pr.offered_price)
        target_adv = float(terms.advance_amount) if terms else 0.0

        if total_verified >= target_total:
            pr.status = "REGISTRATION_PENDING"
            if not db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id)):
                db.add(RegistrationRecord(purchase_request_id=pr.id, property_id=pr.property_id, registration_status="REGISTRATION_PENDING"))
            title = "Full purchase payment verified"
            msg = f"All payments (INR {total_verified:,.0f}) verified for {prop.title if prop else 'the property'}. Registration tracking is now unlocked."
        elif verified_adv >= target_adv:
            pr.status = "BALANCE_PENDING"
            title = "Advance payment verified"
            msg = f"Your advance payment of INR {float(pay.amount):,.0f} was verified. You can now submit balance payment."
        else:
            pr.status = "ADVANCE_PENDING"
            title = "Payment verified"
            msg = f"Your payment of INR {float(pay.amount):,.0f} was verified."

        _notify_once(db, user_id=pr.buyer_id, title=title, message=msg, reference_type="purchase", reference_id=pr.id)
    else:
        if not data.remarks or not data.remarks.strip():
            raise HTTPException(422, "Provide remarks explaining why the payment was rejected")
        pay.status = "REJECTED"
        pay.verified_by = user.id
        pay.verified_at = datetime.utcnow()
        pay.verification_remarks = data.remarks.strip()
        all_verified = db.scalars(
            select(PropertyPayment).where(PropertyPayment.purchase_request_id == pr.id, PropertyPayment.status == "VERIFIED")
        ).all()
        verified_adv = sum(float(item.amount) for item in all_verified if item.payment_stage == "ADVANCE")
        target_adv = float(terms.advance_amount) if terms else 0.0
        pr.status = "BALANCE_PENDING" if verified_adv >= target_adv and target_adv > 0 else "ADVANCE_PENDING"
        _notify_once(
            db,
            user_id=pr.buyer_id,
            title="Purchase payment rejected",
            message=f"Payment UTR {pay.utr_reference} was rejected: {pay.verification_remarks}",
            reference_type="purchase",
            reference_id=pr.id,
        )

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Payment status updated", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.get("/{purchase_id}/payments/{pay_id}/receipt.pdf")
def download_purchase_receipt_pdf(purchase_id: str, pay_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pr = _get_authorized_purchase(db, purchase_id, user)
    pay = db.get(PropertyPayment, pay_id)
    if not pay or pay.purchase_request_id != pr.id or pay.status != "VERIFIED" or not pay.receipt_pdf_path:
        raise HTTPException(409, "Receipt PDF is available only after payment verification")
    raw = read_private_bytes(pay.receipt_pdf_path)
    return Response(
        content=raw,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{pay.receipt_number or pay.id[:8]}.pdf"'},
    )


@router.put("/{purchase_id}/payments/{pay_id}/loan")
def update_loan_tracking(
    purchase_id: str,
    pay_id: str,
    data: LoanStatusUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    pay = db.get(PropertyPayment, pay_id)
    if not pay or pay.purchase_request_id != pr.id:
        raise HTTPException(404, "Payment record not found")
    pay.loan_bank_name = data.loan_bank_name.strip()
    pay.loan_application_status = data.loan_application_status
    pay.loan_disbursed_amount = data.loan_disbursed_amount
    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Home loan tracking updated", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.put("/{purchase_id}/registration")
def update_registration(
    purchase_id: str,
    data: RegistrationUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="OWNER")
    _require_status(
        pr,
        {"PAYMENT_COMPLETED", "REGISTRATION_PENDING", "REGISTRATION_SCHEDULED", "REGISTRATION_IN_PROGRESS", "REGISTERED"},
        "All payments must be verified before updating property registration",
    )
    if data.registration_status == "REGISTERED":
        if not data.registration_office or not data.registration_office.strip() or not data.registration_reference_number or not data.registration_reference_number.strip():
            raise HTTPException(422, "Registration Office and Registration Reference Number are required before marking REGISTERED")

    reg = db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id))
    if not reg:
        reg = RegistrationRecord(purchase_request_id=pr.id, property_id=pr.property_id)
        db.add(reg)

    reg.sale_deed_status = data.sale_deed_status
    reg.appointment_date = data.appointment_date
    reg.registration_status = data.registration_status
    reg.registration_office = data.registration_office.strip() if data.registration_office else None
    reg.registration_reference_number = data.registration_reference_number.strip() if data.registration_reference_number else None
    reg.updated_by = user.id

    if data.registration_status == "REGISTERED":
        pr.status = "POSSESSION_PENDING"
        if not db.scalar(select(PossessionHandover).where(PossessionHandover.purchase_request_id == pr.id)):
            db.add(PossessionHandover(purchase_request_id=pr.id, property_id=pr.property_id, status="POSSESSION_PENDING"))
    else:
        pr.status = data.registration_status

    prop = db.get(Property, pr.property_id)
    _notify_once(
        db,
        user_id=pr.buyer_id,
        title=f"Registration status: {data.registration_status.replace('_', ' ').title()}",
        message=f"Registration details updated for {prop.title if prop else 'your property'}. Sub-Registrar execution follows statutory rules.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Registration details updated", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.post("/{purchase_id}/registration/proof")
async def upload_registration_proof(
    purchase_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user, role_required="OWNER")
    _require_status(
        pr,
        {"PAYMENT_COMPLETED", "REGISTRATION_PENDING", "REGISTRATION_SCHEDULED", "REGISTRATION_IN_PROGRESS", "REGISTERED", "POSSESSION_PENDING"},
        "Payment completion is required before uploading registration proof",
    )
    raw = await file.read(10 * 1024 * 1024 + 1)
    detected_mime, ext = validate_document_bytes(
        raw,
        file.content_type,
        allow_images=True,
        max_pdf_bytes=10 * 1024 * 1024,
        max_image_bytes=5 * 1024 * 1024,
    )

    stored_ref = save_private_bytes(
        category="registration-proofs",
        owner_scope_id=pr.id,
        filename=file.filename or f"registration-proof{ext}",
        content=raw,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=pr.property_id,
        transaction_id=pr.id,
    )
    reg = db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id))
    if not reg:
        reg = RegistrationRecord(purchase_request_id=pr.id, property_id=pr.property_id)
        db.add(reg)
    old_reg_path = reg.proof_document_path
    reg.proof_document_path = stored_ref
    reg.proof_file_name = file.filename
    reg.updated_by = user.id

    _notify_once(
        db,
        user_id=pr.buyer_id,
        title="Registration proof uploaded",
        message="The owner uploaded property registration proof. You can review it securely in Registration Tracking.",
        reference_type="purchase",
        reference_id=pr.id,
    )
    commit_or_cleanup(db, stored_ref)
    if old_reg_path and old_reg_path != stored_ref:
        delete_stored_object(old_reg_path)
    db.refresh(pr)
    return {"success": True, "message": "Registration proof uploaded securely", "data": _serialize_purchase(db, pr, user), "meta": None}


@router.get("/{purchase_id}/registration/proof")
def download_registration_proof(purchase_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pr = _get_authorized_purchase(db, purchase_id, user)
    reg = db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id))
    if not reg or not reg.proof_document_path:
        raise HTTPException(404, "Registration proof not uploaded")
    raw = read_private_bytes(reg.proof_document_path)
    lower = (reg.proof_file_name or reg.proof_document_path).lower()
    media = "application/pdf" if lower.endswith(".pdf") else "image/png" if lower.endswith(".png") else "image/webp" if lower.endswith(".webp") else "image/jpeg"
    return Response(
        content=raw,
        media_type=media,
        headers={"Content-Disposition": f'inline; filename="{reg.proof_file_name or "registration-proof"}"'},
    )


@router.post("/{purchase_id}/handover/confirm")
def confirm_handover(
    purchase_id: str,
    data: HandoverConfirmRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    pr = _get_authorized_purchase(db, purchase_id, user)
    reg = db.scalar(select(RegistrationRecord).where(RegistrationRecord.purchase_request_id == pr.id))
    if not reg or reg.registration_status != "REGISTERED":
        raise HTTPException(409, "Registration must be completed (REGISTERED) before confirming property handover")
    _require_status(pr, {"REGISTERED", "POSSESSION_PENDING"}, "Handover is not active at the current stage")

    handover = db.scalar(select(PossessionHandover).where(PossessionHandover.purchase_request_id == pr.id))
    if not handover:
        handover = PossessionHandover(purchase_request_id=pr.id, property_id=pr.property_id, status="POSSESSION_PENDING")
        db.add(handover)

    now = datetime.utcnow()
    prop = db.get(Property, pr.property_id)

    if user.id == pr.owner_id:
        handover.owner_confirmed = True
        handover.owner_confirmed_at = now
        handover.owner_remarks = data.remarks.strip() if data.remarks else handover.owner_remarks
        if data.handover_date:
            handover.handover_date = data.handover_date
        if not handover.buyer_confirmed:
            pr.status = "POSSESSION_PENDING"
            _notify_once(
                db,
                user_id=pr.buyer_id,
                title="Owner confirmed possession handover",
                message=f"Confirm property handover for {prop.title if prop else 'your property'} to complete the transaction.",
                reference_type="purchase",
                reference_id=pr.id,
            )
    else:
        handover.buyer_confirmed = True
        handover.buyer_confirmed_at = now
        handover.buyer_remarks = data.remarks.strip() if data.remarks else handover.buyer_remarks
        if data.handover_date and not handover.handover_date:
            handover.handover_date = data.handover_date
        if not handover.owner_confirmed:
            pr.status = "POSSESSION_PENDING"
            _notify_once(
                db,
                user_id=pr.owner_id,
                title="Buyer confirmed possession handover",
                message=f"Confirm possession handover for {prop.title if prop else 'the property'} to finalize the sale.",
                reference_type="purchase",
                reference_id=pr.id,
            )

    if handover.owner_confirmed and handover.buyer_confirmed:
        handover.status = "TRANSACTION_COMPLETED"
        handover.handover_date = handover.handover_date or date.today()
        pr.status = "TRANSACTION_COMPLETED"
        if prop and prop.status != "SOLD":
            prop.status = "SOLD"

        terms = db.scalar(select(PurchaseTerms).where(PurchaseTerms.purchase_request_id == pr.id, PurchaseTerms.is_active.is_(True)))
        agreed_price = float(terms.final_price) if terms else float(pr.current_agreed_price or pr.offered_price)
        adv_amt = float(terms.advance_amount) if terms else 0.0
        bal_amt = max(agreed_price - adv_amt, 0.0)

        sale_tx = db.get(SaleTransaction, pr.sale_transaction_id) if pr.sale_transaction_id else None
        if not sale_tx:
            sale_tx = SaleTransaction(
                property_id=pr.property_id,
                seller_id=pr.owner_id,
                buyer_id=pr.buyer_id,
                agreed_sale_price=agreed_price,
                advance_amount=adv_amt,
                balance_amount=bal_amt,
                handover_date=handover.handover_date,
                transaction_status="COMPLETED",
                registration_status="COMPLETED",
            )
            db.add(sale_tx)
            db.flush()
            pr.sale_transaction_id = sale_tx.id
            db.add(
                SaleStatusHistory(
                    sale_transaction_id=sale_tx.id,
                    actor_id=user.id,
                    previous_status="DRAFT",
                    new_status="COMPLETED",
                )
            )
        else:
            prev_st = sale_tx.transaction_status
            sale_tx.transaction_status = "COMPLETED"
            sale_tx.registration_status = "COMPLETED"
            sale_tx.handover_date = handover.handover_date
            db.add(
                SaleStatusHistory(
                    sale_transaction_id=sale_tx.id,
                    actor_id=user.id,
                    previous_status=prev_st,
                    new_status="COMPLETED",
                )
            )

        for uid_val in (pr.buyer_id, pr.owner_id):
            _notify_once(
                db,
                user_id=uid_val,
                title="Property sale & handover completed (SOLD)",
                message=f"Handover confirmed by both parties for {prop.title if prop else 'the property'}. Status is now TRANSACTION COMPLETED and listing is SOLD.",
                reference_type="purchase",
                reference_id=pr.id,
            )
        db.add(AuditLog(actor_id=user.id, action="PURCHASE_TRANSACTION_COMPLETED", entity_type="purchase_request", entity_id=pr.id))

    db.commit()
    db.refresh(pr)
    return {"success": True, "message": "Handover confirmation saved", "data": _serialize_purchase(db, pr, user), "meta": None}
