from datetime import date, datetime, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    Enquiry,
    Notification,
    OwnerPaymentSettings,
    Payment,
    Property,
    RentBillingRecord,
    RentalAgreement,
    RentalContract,
    RentalRequest,
    User,
)
from app.schemas.rental import (
    RentalRequestAccept,
    RentalRequestCreate,
    RentalRequestModifyTerms,
    RentalRequestReject,
)
from app.services.rental_service import (
    app_today,
    create_contract_and_agreement_from_request,
    ensure_billing_records_for_contract,
    get_property_cover_image,
    record_agreement_status_change,
    restore_agreement_status_from_dates,
)
from app.services.storage_service import get_signed_url_if_available

router = APIRouter()

ACTIVE_REQUEST_STATUSES = {
    "PENDING",
    "OWNER_ACCEPTED",
    "TERMS_UPDATED",
    "TENANT_ACCEPTED",
    "AGREEMENT_PENDING",
}


def _derive_visit_status(e: Enquiry | None) -> str | None:
    if not e:
        return None
    if e.visit_status:
        return e.visit_status
    if e.status == "VISIT_ACCEPTED":
        return "ACCEPTED"
    if e.status == "REJECTED":
        return "REJECTED"
    return "PENDING"


def _serialize_request(rr: RentalRequest, db: Session) -> dict:
    prop = db.get(Property, rr.property_id)
    owner = db.get(User, rr.owner_id)
    tenant = db.get(User, rr.tenant_id)
    visit = db.get(Enquiry, rr.visit_request_id) if rr.visit_request_id else None
    agreement = db.get(RentalAgreement, rr.rental_agreement_id) if rr.rental_agreement_id else None
    prev_agreement = db.get(RentalAgreement, rr.previous_agreement_id) if rr.previous_agreement_id else None
    contract = db.get(RentalContract, rr.rental_contract_id) if rr.rental_contract_id else None
    cover = get_property_cover_image(db, rr.property_id)
    return {
        "id": rr.id,
        "property_id": rr.property_id,
        "owner_id": rr.owner_id,
        "tenant_id": rr.tenant_id,
        "visit_request_id": rr.visit_request_id,
        "rental_contract_id": rr.rental_contract_id,
        "rental_agreement_id": rr.rental_agreement_id,
        "request_type": rr.request_type or "NEW",
        "previous_agreement_id": rr.previous_agreement_id,
        "previous_contract_id": rr.previous_contract_id,
        "previous_agreement_number": prev_agreement.agreement_number if prev_agreement else None,
        "requested_rent": float(rr.requested_rent or 0),
        "security_deposit": float(rr.security_deposit or 0),
        "rental_duration_months": rr.rental_duration_months,
        "expected_move_in_date": rr.expected_move_in_date.isoformat() if rr.expected_move_in_date else None,
        "rent_due_day": rr.rent_due_day,
        "additional_message": rr.additional_message,
        "owner_notes": rr.owner_notes,
        "rejection_reason": rr.rejection_reason,
        "status": rr.status,
        "terms_version": rr.terms_version,
        "owner_responded_at": rr.owner_responded_at.isoformat() if rr.owner_responded_at else None,
        "tenant_responded_at": rr.tenant_responded_at.isoformat() if rr.tenant_responded_at else None,
        "created_at": rr.created_at.isoformat() if rr.created_at else None,
        "updated_at": rr.updated_at.isoformat() if rr.updated_at else None,
        "property_summary": (
            {
                "id": prop.id,
                "title": prop.title,
                "purpose": prop.purpose,
                "property_type": prop.property_type,
                "category": prop.category,
                "city": prop.city,
                "state": prop.state,
                "address": prop.full_address or prop.address or f"{prop.locality or ''}, {prop.city or ''}".strip(", "),
                "monthly_rent": float(prop.monthly_rent or 0),
                "security_deposit": float(prop.security_deposit or 0),
                "status": prop.status,
                "cover_image": cover,
            }
            if prop
            else None
        ),
        "owner_summary": (
            {
                "id": owner.id,
                "name": owner.full_name,
                "email": owner.email,
                "phone": owner.phone,
                "verified": owner.is_verified,
            }
            if owner
            else None
        ),
        "tenant_summary": (
            {
                "id": tenant.id,
                "name": tenant.full_name,
                "email": tenant.email,
                "phone": tenant.phone,
                "verified": tenant.is_verified,
            }
            if tenant
            else None
        ),
        "visit_summary": (
            {
                "id": visit.id,
                "visit_status": _derive_visit_status(visit),
                "confirmed_visit_date": visit.confirmed_visit_date.isoformat() if visit.confirmed_visit_date else None,
                "confirmed_visit_time": visit.confirmed_visit_time,
            }
            if visit
            else None
        ),
        "agreement_summary": (
            {
                "id": agreement.id,
                "agreement_number": agreement.agreement_number,
                "agreement_status": agreement.agreement_status,
                "owner_signature_status": agreement.owner_signature_status,
                "tenant_signature_status": agreement.tenant_signature_status,
            }
            if agreement
            else None
        ),
        "contract_status": contract.contract_status if contract else None,
    }


def out(r: RentalContract, db: Session | None = None):
    data = {c.name: getattr(r, c.name) for c in r.__table__.columns}
    if db is not None:
        prop = db.get(Property, r.property_id)
        owner = db.get(User, r.owner_id)
        tenant = db.get(User, r.tenant_id)
        cover = get_property_cover_image(db, r.property_id)
        agreement = db.scalar(
            select(RentalAgreement)
            .where(RentalAgreement.rental_contract_id == r.id)
            .order_by(RentalAgreement.created_at.desc())
        )
        billing_records = ensure_billing_records_for_contract(db, r, agreement.id if agreement else None)
        current_period = app_today().strftime("%Y-%m")
        pending_bills = [b for b in billing_records if b.billing_status != "PAID" and Decimal(str(b.outstanding_amount or 0)) > 0]
        due_now_bills = [b for b in pending_bills if b.billing_period <= current_period]
        next_bill = pending_bills[0] if pending_bills else (billing_records[-1] if billing_records else None)
        total_outstanding = sum((Decimal(str(b.outstanding_amount or 0)) for b in due_now_bills), Decimal("0.00"))

        data["property_summary"] = (
            {
                "id": prop.id,
                "title": prop.title,
                "purpose": prop.purpose,
                "property_type": prop.property_type,
                "category": prop.category,
                "city": prop.city,
                "state": prop.state,
                "address": prop.full_address or prop.address or f"{prop.locality or ''}, {prop.city or ''}".strip(", "),
                "pincode": prop.pincode,
                "monthly_rent": prop.monthly_rent,
                "security_deposit": prop.security_deposit,
                "status": prop.status,
                "cover_image": cover,
            }
            if prop
            else None
        )
        data["owner_summary"] = (
            {"id": owner.id, "name": owner.full_name, "email": owner.email, "phone": owner.phone, "verified": owner.is_verified}
            if owner
            else None
        )
        data["tenant_summary"] = (
            {"id": tenant.id, "name": tenant.full_name, "email": tenant.email, "phone": tenant.phone, "verified": tenant.is_verified}
            if tenant
            else None
        )
        data["agreement_summary"] = (
            {
                "id": agreement.id,
                "agreement_number": agreement.agreement_number,
                "agreement_status": agreement.agreement_status,
                "owner_signature_status": agreement.owner_signature_status,
                "tenant_signature_status": agreement.tenant_signature_status,
                "start_date": agreement.start_date.isoformat() if agreement.start_date else None,
                "end_date": agreement.end_date.isoformat() if agreement.end_date else None,
                "previous_agreement_id": agreement.previous_agreement_id,
                "renewed_from_request_id": agreement.renewed_from_request_id,
                "has_final_document": bool(agreement.final_signed_document_path),
                "has_draft_document": bool(agreement.draft_document_path),
                "download_url": f"/api/v1/agreements/{agreement.id}/download",
            }
            if agreement
            else None
        )
        data["next_due_date"] = next_bill.due_date.isoformat() if next_bill else None
        data["next_billing_period"] = next_bill.billing_period if next_bill else None
        data["next_billing_month"] = next_bill.billing_month_label if next_bill else None
        data["next_billing_status"] = next_bill.billing_status if next_bill else None
        data["next_billing_amount"] = float(next_bill.outstanding_amount or 0) if next_bill else 0.0
        data["outstanding_amount"] = float(total_outstanding)
    return data


# =====================================================================
# RENTAL REQUEST WORKFLOW
# =====================================================================


@router.post("/requests")
def create_rental_request(
    data: RentalRequestCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role not in {"TENANT", "BUYER"}:
        raise HTTPException(403, "Only tenant accounts can submit a rental request")

    visit: Enquiry | None = None
    prop: Property | None = None
    if data.visit_request_id:
        visit = db.get(Enquiry, data.visit_request_id)
        if not visit or visit.user_id != user.id:
            raise HTTPException(404, "Visit request not found")
        if _derive_visit_status(visit) != "ACCEPTED":
            raise HTTPException(409, "A rental request can only be submitted after the owner accepts your visit")
        prop = db.get(Property, visit.property_id)
    elif data.property_id:
        prop = db.get(Property, data.property_id)
        # Check if user has an accepted visit for this property
        visit = db.scalar(
            select(Enquiry)
            .where(
                Enquiry.property_id == data.property_id,
                Enquiry.user_id == user.id,
            )
            .order_by(Enquiry.created_at.desc())
        )
        if not visit or _derive_visit_status(visit) != "ACCEPTED":
            raise HTTPException(409, "An accepted property visit is required before proceeding with rental")
    else:
        raise HTTPException(422, "visit_request_id or property_id is required")

    if not prop or prop.approval_status not in {"APPROVED", "PUBLISHED"} or prop.status != "AVAILABLE":
        raise HTTPException(409, "This property is no longer available for rent")
    if (prop.purpose or "").upper() not in {"RENT", "BOTH"}:
        raise HTTPException(422, "This property is not listed for rent")
    if prop.owner_id == user.id:
        raise HTTPException(400, "You cannot submit a rental request for your own property")

    dup = db.scalar(
        select(RentalRequest).where(
            RentalRequest.tenant_id == user.id,
            RentalRequest.property_id == prop.id,
            RentalRequest.status.in_(list(ACTIVE_REQUEST_STATUSES)),
        )
    )
    if dup:
        raise HTTPException(409, "You already have an active or pending rental request for this property")

    active_contract = db.scalar(
        select(RentalContract).where(
            RentalContract.tenant_id == user.id,
            RentalContract.property_id == prop.id,
            RentalContract.contract_status == "ACTIVE",
        )
    )
    if active_contract:
        raise HTTPException(409, "You already have an active tenancy for this property")

    rr = RentalRequest(
        property_id=prop.id,
        owner_id=prop.owner_id,
        tenant_id=user.id,
        visit_request_id=visit.id if visit else None,
        requested_rent=data.requested_rent,
        security_deposit=data.security_deposit,
        rental_duration_months=data.rental_duration_months,
        expected_move_in_date=data.expected_move_in_date,
        rent_due_day=data.rent_due_day,
        additional_message=(data.additional_message or "").strip() or None,
        status="PENDING",
        terms_version=1,
    )
    db.add(rr)
    db.flush()
    db.add(
        Notification(
            user_id=prop.owner_id,
            title="New rental request received",
            message=f"{user.full_name} submitted a rental request for {prop.title} at INR {data.requested_rent}/month for {data.rental_duration_months} months.",
            notification_type="RENTAL",
            reference_type="rental_request",
            reference_id=rr.id,
        )
    )
    db.commit()
    db.refresh(rr)
    return {"success": True, "message": "Rental request submitted", "data": _serialize_request(rr, db), "meta": None}


@router.get("/requests")
def list_rental_requests(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = select(RentalRequest).order_by(RentalRequest.created_at.desc())
    if user.role == "OWNER":
        stmt = stmt.where(RentalRequest.owner_id == user.id)
    elif user.role in {"TENANT", "BUYER"}:
        stmt = stmt.where(RentalRequest.tenant_id == user.id)
    elif user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    rows = db.scalars(stmt).all()
    return {"success": True, "message": "Rental requests loaded", "data": [_serialize_request(r, db) for r in rows], "meta": None}


@router.get("/requests/{request_id}")
def get_rental_request(request_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and user.id not in {rr.owner_id, rr.tenant_id}):
        raise HTTPException(404, "Rental request not found or unauthorized")
    return {"success": True, "message": "Rental request", "data": _serialize_request(rr, db), "meta": None}


@router.post("/requests/{request_id}/accept")
def owner_accept_rental_request(
    request_id: str,
    data: RentalRequestAccept | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.owner_id != user.id):
        raise HTTPException(403, "Only the property owner can accept this rental request")
    if rr.status not in {"PENDING", "TENANT_ACCEPTED", "OWNER_ACCEPTED"}:
        raise HTTPException(409, f"Cannot accept rental request in status {rr.status}")

    prop = db.get(Property, rr.property_id)
    is_renewal = (rr.request_type or "NEW").upper() == "RENEWAL"
    if not prop or (not is_renewal and prop.status != "AVAILABLE") or (is_renewal and prop.status not in {"AVAILABLE", "OCCUPIED"}):
        raise HTTPException(409, "Property is no longer available for rent")

    payload = data or RentalRequestAccept()
    if payload.owner_notes and payload.owner_notes.strip():
        rr.owner_notes = payload.owner_notes.strip()
    rr.status = "OWNER_ACCEPTED"
    rr.owner_responded_at = datetime.utcnow()
    db.flush()

    contract, agreement = create_contract_and_agreement_from_request(
        db,
        rr,
        user.id,
        maintenance_responsibility=payload.maintenance_responsibility,
        notice_period_days=payload.notice_period_days,
        payment_terms=payload.payment_terms,
        additional_conditions=payload.additional_conditions,
    )
    db.commit()
    db.refresh(rr)
    return {
        "success": True,
        "message": "Rental request accepted and rental agreement generated",
        "data": _serialize_request(rr, db),
        "meta": {"rental_contract_id": contract.id, "rental_agreement_id": agreement.id},
    }


@router.post("/requests/{request_id}/reject")
def owner_reject_rental_request(
    request_id: str,
    data: RentalRequestReject,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.owner_id != user.id):
        raise HTTPException(403, "Only the property owner can reject this rental request")
    if rr.status in {"OWNER_REJECTED", "TENANT_REJECTED", "ACTIVE"}:
        raise HTTPException(409, f"Cannot reject rental request in status {rr.status}")
    rr.status = "OWNER_REJECTED"
    rr.rejection_reason = data.rejection_reason.strip()
    rr.owner_responded_at = datetime.utcnow()
    if (rr.request_type or "NEW").upper() == "RENEWAL" and rr.previous_agreement_id:
        prev_ag = db.get(RentalAgreement, rr.previous_agreement_id)
        if prev_ag and prev_ag.agreement_status in {"RENEWAL_REQUESTED", "RENEWAL_PENDING"}:
            record_agreement_status_change(
                db,
                prev_ag,
                restore_agreement_status_from_dates(prev_ag),
                actor_id=user.id,
                action_note="Renewal request declined by owner",
            )
    prop = db.get(Property, rr.property_id)
    db.add(
        Notification(
            user_id=rr.tenant_id,
            recipient_role="TENANT",
            property_id=rr.property_id,
            agreement_id=rr.previous_agreement_id,
            title="Renewal request declined" if (rr.request_type or "NEW").upper() == "RENEWAL" else "Rental request declined",
            message=f"Your {'renewal' if (rr.request_type or 'NEW').upper() == 'RENEWAL' else 'rental'} request for {prop.title if prop else 'the property'} was declined. Reason: {rr.rejection_reason}",
            notification_type="AGREEMENT" if (rr.request_type or "NEW").upper() == "RENEWAL" else "RENTAL",
            reference_type="rental_request",
            reference_id=rr.id,
            metadata_json={"property_id": rr.property_id, "primary_route": "/user/rentals?tab=rentals"},
        )
    )
    db.commit()
    db.refresh(rr)
    return {"success": True, "message": "Rental request rejected", "data": _serialize_request(rr, db), "meta": None}


@router.post("/requests/{request_id}/modify-terms")
def owner_modify_rental_terms(
    request_id: str,
    data: RentalRequestModifyTerms,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.owner_id != user.id):
        raise HTTPException(403, "Only the property owner can modify rental terms")
    if rr.status not in {"PENDING", "TERMS_UPDATED", "TENANT_REJECTED"}:
        raise HTTPException(409, f"Cannot modify terms when request is {rr.status}")

    rr.requested_rent = data.requested_rent
    rr.security_deposit = data.security_deposit
    rr.rental_duration_months = data.rental_duration_months
    rr.expected_move_in_date = data.expected_move_in_date
    rr.rent_due_day = data.rent_due_day
    if data.owner_notes is not None:
        rr.owner_notes = data.owner_notes.strip() or None
    rr.terms_version = (rr.terms_version or 1) + 1
    rr.status = "TERMS_UPDATED"
    rr.owner_responded_at = datetime.utcnow()

    is_renewal = (rr.request_type or "NEW").upper() == "RENEWAL"
    if is_renewal and rr.previous_agreement_id:
        prev_ag = db.get(RentalAgreement, rr.previous_agreement_id)
        if prev_ag and prev_ag.agreement_status not in {"EXPIRED", "TERMINATED"}:
            record_agreement_status_change(
                db,
                prev_ag,
                "RENEWAL_PENDING",
                actor_id=user.id,
                action_note="Owner proposed updated renewal terms",
            )

    prop = db.get(Property, rr.property_id)
    db.add(
        Notification(
            user_id=rr.tenant_id,
            recipient_role="TENANT",
            property_id=rr.property_id,
            agreement_id=rr.previous_agreement_id,
            title="Updated renewal terms received" if is_renewal else "Updated rental terms received",
            message=f"The owner proposed updated {'renewal' if is_renewal else 'rental'} terms for {prop.title if prop else 'property'}: INR {rr.requested_rent}/month, Deposit INR {rr.security_deposit}, Duration {rr.rental_duration_months} months. Please review and respond.",
            notification_type="AGREEMENT" if is_renewal else "RENTAL",
            reference_type="rental_request",
            reference_id=rr.id,
            metadata_json={"property_id": rr.property_id, "primary_route": "/user/rentals?tab=rentals"},
        )
    )
    db.commit()
    db.refresh(rr)
    return {"success": True, "message": "Updated terms sent to tenant for acceptance", "data": _serialize_request(rr, db), "meta": None}


@router.post("/requests/{request_id}/tenant-accept")
def tenant_accept_updated_terms(
    request_id: str,
    data: RentalRequestAccept | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.tenant_id != user.id):
        raise HTTPException(403, "Only the requesting tenant can accept these terms")
    if rr.status != "TERMS_UPDATED":
        raise HTTPException(409, "No updated terms are awaiting tenant acceptance")

    prop = db.get(Property, rr.property_id)
    is_renewal = (rr.request_type or "NEW").upper() == "RENEWAL"
    if not prop or (not is_renewal and prop.status != "AVAILABLE") or (is_renewal and prop.status not in {"AVAILABLE", "OCCUPIED"}):
        raise HTTPException(409, "Property is no longer available for rent")

    rr.status = "TENANT_ACCEPTED"
    rr.tenant_responded_at = datetime.utcnow()
    db.flush()

    payload = data or RentalRequestAccept()
    contract, agreement = create_contract_and_agreement_from_request(
        db,
        rr,
        user.id,
        maintenance_responsibility=payload.maintenance_responsibility,
        notice_period_days=payload.notice_period_days,
        payment_terms=payload.payment_terms,
        additional_conditions=payload.additional_conditions,
    )
    db.commit()
    db.refresh(rr)
    return {
        "success": True,
        "message": "Updated terms accepted and rental agreement generated",
        "data": _serialize_request(rr, db),
        "meta": {"rental_contract_id": contract.id, "rental_agreement_id": agreement.id},
    }


@router.post("/requests/{request_id}/tenant-reject")
def tenant_reject_updated_terms(
    request_id: str,
    data: RentalRequestReject,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.tenant_id != user.id):
        raise HTTPException(403, "Only the requesting tenant can reject these terms")
    if rr.status != "TERMS_UPDATED":
        raise HTTPException(409, "No updated terms are awaiting tenant decision")

    rr.status = "TENANT_REJECTED"
    rr.rejection_reason = data.rejection_reason.strip()
    rr.tenant_responded_at = datetime.utcnow()

    prop = db.get(Property, rr.property_id)
    db.add(
        Notification(
            user_id=rr.owner_id,
            title="Updated rental terms declined",
            message=f"The tenant declined the updated rental terms for {prop.title if prop else 'property'}. Reason: {rr.rejection_reason}",
            notification_type="RENTAL",
            reference_type="rental_request",
            reference_id=rr.id,
        )
    )
    db.commit()
    db.refresh(rr)
    return {"success": True, "message": "Updated terms rejected", "data": _serialize_request(rr, db), "meta": None}


@router.post("/requests/{request_id}/generate-agreement")
def generate_agreement_for_accepted_request(
    request_id: str,
    data: RentalRequestAccept | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rr = db.get(RentalRequest, request_id)
    if not rr or (user.role != "ADMIN" and rr.owner_id != user.id):
        raise HTTPException(403, "Only the property owner can generate the rental agreement")
    if rr.status not in {"OWNER_ACCEPTED", "TENANT_ACCEPTED", "AGREEMENT_PENDING"}:
        raise HTTPException(409, "Both owner and tenant must accept rental terms before generating the agreement")

    payload = data or RentalRequestAccept()
    contract, agreement = create_contract_and_agreement_from_request(
        db,
        rr,
        user.id,
        maintenance_responsibility=payload.maintenance_responsibility,
        notice_period_days=payload.notice_period_days,
        payment_terms=payload.payment_terms,
        additional_conditions=payload.additional_conditions,
    )
    db.commit()
    db.refresh(rr)
    return {
        "success": True,
        "message": "Rental agreement ready",
        "data": _serialize_request(rr, db),
        "meta": {"rental_contract_id": contract.id, "rental_agreement_id": agreement.id},
    }


# =====================================================================
# TENANCIES, MULTI-PROPERTY PAYMENT CONTEXT & BILLING RECORDS
# =====================================================================


@router.get("/my-rentals")
def my_rentals(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(
        select(RentalContract)
        .where((RentalContract.owner_id == user.id) | (RentalContract.tenant_id == user.id))
        .order_by(RentalContract.created_at.desc())
    ).all()
    return {"success": True, "message": "My rentals", "data": [out(r, db) for r in rows], "meta": None}


@router.get("/my-rentals/{rental_id}/payment-context")
def get_rental_payment_context(
    rental_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    contract = db.get(RentalContract, rental_id)
    if not contract or (user.role != "ADMIN" and contract.tenant_id != user.id and contract.owner_id != user.id):
        raise HTTPException(404, "Tenancy not found or unauthorized")
    if contract.contract_status != "ACTIVE":
        raise HTTPException(409, "Rent payments are only available for active tenancies")

    prop = db.get(Property, contract.property_id)
    owner = db.get(User, contract.owner_id)
    if not prop or prop.owner_id != contract.owner_id:
        raise HTTPException(404, "Property or owner mismatch")

    agreement = db.scalar(
        select(RentalAgreement)
        .where(RentalAgreement.rental_contract_id == contract.id)
        .order_by(RentalAgreement.created_at.desc())
    )
    billing_records = ensure_billing_records_for_contract(db, contract, agreement.id if agreement else None)

    pending_payments = db.scalars(
        select(Payment).where(
            Payment.rental_contract_id == contract.id,
            Payment.payment_status.in_(["VERIFICATION_PENDING", "PENDING_VERIFICATION"]),
        )
    ).all()
    pending_periods = {
        (p.billing_period or (p.due_date.strftime("%Y-%m") if p.due_date else p.payment_date.strftime("%Y-%m")))
        for p in pending_payments
    }

    settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == contract.owner_id))
    qr_path = (settings_row.qr_storage_path if settings_row else None) or (owner.upi_qr_path if owner else None)
    upi_id = (settings_row.upi_id if settings_row and settings_row.upi_id else None) or (owner.upi_id if owner else None)
    upi_configured = bool(upi_id or qr_path)

    serialized_bills = []
    for b in billing_records:
        serialized_bills.append(
            {
                "id": b.id,
                "rental_contract_id": b.rental_contract_id,
                "rental_agreement_id": b.rental_agreement_id,
                "billing_period": b.billing_period,
                "billing_month_label": b.billing_month_label,
                "due_date": b.due_date.isoformat(),
                "rent_amount": float(b.rent_amount or 0),
                "late_fee": float(b.late_fee or 0),
                "total_amount": float(b.total_amount or 0),
                "paid_amount": float(b.paid_amount or 0),
                "outstanding_amount": float(b.outstanding_amount or 0),
                "billing_status": b.billing_status,
                "has_pending_verification": b.billing_period in pending_periods,
            }
        )

    current_period = app_today().strftime("%Y-%m")
    unpaid_bills = [b for b in serialized_bills if b["outstanding_amount"] > 0]
    due_now_bills = [b for b in unpaid_bills if b["billing_period"] <= current_period]
    default_bill = unpaid_bills[0] if unpaid_bills else (serialized_bills[-1] if serialized_bills else None)
    total_outstanding = round(sum(b["outstanding_amount"] for b in due_now_bills), 2)

    return {
        "success": True,
        "message": "Property-specific rent payment details",
        "data": {
            "tenancy_id": contract.id,
            "agreement_id": agreement.id if agreement else None,
            "agreement_number": agreement.agreement_number if agreement else None,
            "monthly_rent": float(contract.monthly_rent or 0),
            "security_deposit": float(contract.security_deposit or 0),
            "rent_due_day": contract.rent_due_day,
            "start_date": contract.start_date.isoformat(),
            "end_date": contract.end_date.isoformat(),
            "property": {
                "id": prop.id,
                "title": prop.title,
                "address": prop.full_address or prop.address or f"{prop.locality or ''}, {prop.city or ''}".strip(", "),
                "city": prop.city,
                "state": prop.state,
                "cover_image": get_property_cover_image(db, prop.id),
            },
            "owner": {
                "id": owner.id if owner else contract.owner_id,
                "name": owner.full_name if owner else "Property Owner",
                "email": owner.email if owner else None,
                "phone": owner.phone if owner else None,
                "upi_configured": upi_configured,
                "upi_id": upi_id or None,
                "display_name": (settings_row.display_name if settings_row and settings_row.display_name else (owner.full_name if owner else None)),
                "instructions": settings_row.instructions if settings_row else None,
                "accepted_methods": [x for x in (settings_row.accepted_methods if settings_row else "UPI").split(",") if x],
                "has_qr": bool(qr_path),
                "qr_url": f"/api/v1/payments/upi-qr/{prop.id}" if qr_path else None,
                "qr_signed_url": get_signed_url_if_available(qr_path) if qr_path else None,
                "unconfigured_message": None if upi_configured else "Owner has not configured UPI payment details yet.",
            },
            "billing_records": serialized_bills,
            "current_bill": default_bill,
            "total_outstanding": total_outstanding,
        },
        "meta": None,
    }


@router.get("/billing-records")
def list_billing_records(
    rental_contract_id: str | None = None,
    property_id: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = select(RentalContract)
    if user.role == "OWNER":
        stmt = stmt.where(RentalContract.owner_id == user.id)
    elif user.role in {"TENANT", "BUYER"}:
        stmt = stmt.where(RentalContract.tenant_id == user.id)
    elif user.role != "ADMIN":
        raise HTTPException(403, "No rental access")
    if rental_contract_id:
        stmt = stmt.where(RentalContract.id == rental_contract_id)
    if property_id:
        stmt = stmt.where(RentalContract.property_id == property_id)

    contracts = db.scalars(stmt).all()
    all_records = []
    for c in contracts:
        recs = ensure_billing_records_for_contract(db, c)
        for b in recs:
            all_records.append(
                {
                    "id": b.id,
                    "rental_contract_id": b.rental_contract_id,
                    "rental_agreement_id": b.rental_agreement_id,
                    "property_id": b.property_id,
                    "owner_id": b.owner_id,
                    "tenant_id": b.tenant_id,
                    "billing_period": b.billing_period,
                    "billing_month_label": b.billing_month_label,
                    "due_date": b.due_date.isoformat(),
                    "rent_amount": float(b.rent_amount or 0),
                    "late_fee": float(b.late_fee or 0),
                    "total_amount": float(b.total_amount or 0),
                    "paid_amount": float(b.paid_amount or 0),
                    "outstanding_amount": float(b.outstanding_amount or 0),
                    "billing_status": b.billing_status,
                }
            )
    return {"success": True, "message": "Billing records", "data": all_records, "meta": None}


@router.post("")
def create(
    property_id: str,
    tenant_id: str,
    start_date: date,
    end_date: date,
    monthly_rent: Decimal,
    security_deposit: Decimal,
    rent_due_day: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    tenant = db.get(User, tenant_id)
    if not p or p.owner_id != user.id:
        raise HTTPException(403, "Only the property owner can create a rental")
    if not tenant or tenant.role not in {"TENANT", "BUYER"} or not tenant.is_active:
        raise HTTPException(404, "Valid tenant not found")
    active = db.scalar(select(RentalContract).where(RentalContract.property_id == property_id, RentalContract.contract_status == "ACTIVE"))
    if active:
        raise HTTPException(409, "Property already has an active tenant")
    if not 1 <= rent_due_day <= 28:
        raise HTTPException(422, "rent_due_day must be between 1 and 28")
    r = RentalContract(
        property_id=property_id,
        owner_id=user.id,
        tenant_id=tenant_id,
        monthly_rent=monthly_rent,
        security_deposit=security_deposit,
        start_date=start_date,
        end_date=end_date,
        rent_due_day=rent_due_day,
    )
    p.status = "OCCUPIED"
    db.add(r)
    db.flush()
    db.add(
        Notification(
            user_id=tenant_id,
            title="Rental assigned",
            message="A rental contract was created for you",
            notification_type="RENTAL",
            reference_type="rental",
            reference_id=r.id,
        )
    )
    db.commit()
    db.refresh(r)
    ensure_billing_records_for_contract(db, r)
    return {"success": True, "message": "Rental contract created", "data": out(r), "meta": None}


@router.get("")
def list_rentals(db: Session = Depends(get_db), user=Depends(get_current_user)):
    stmt = select(RentalContract).order_by(RentalContract.created_at.desc())
    if user.role == "OWNER":
        stmt = stmt.where(RentalContract.owner_id == user.id)
    elif user.role == "TENANT":
        stmt = stmt.where(RentalContract.tenant_id == user.id)
    elif user.role != "ADMIN":
        raise HTTPException(403, "No rental access")
    rows = db.scalars(stmt).all()
    return {"success": True, "message": "Rental contracts", "data": [out(r, db) for r in rows], "meta": None}


@router.get("/{rental_id}")
def get_rental(rental_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    r = db.get(RentalContract, rental_id)
    if not r or (user.role != "ADMIN" and user.id not in {r.owner_id, r.tenant_id}):
        raise HTTPException(404, "Rental not found or unauthorized")
    return {"success": True, "message": "Rental contract", "data": out(r, db), "meta": None}


@router.put("/{rental_id}")
def update(
    rental_id: str,
    monthly_rent: Decimal | None = None,
    end_date: date | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    r = db.get(RentalContract, rental_id)
    if not r or r.owner_id != user.id:
        raise HTTPException(403, "Not authorized")
    if monthly_rent is not None:
        r.monthly_rent = monthly_rent
    if end_date is not None:
        r.end_date = end_date
    db.commit()
    db.refresh(r)
    return {"success": True, "message": "Rental updated", "data": out(r), "meta": None}


@router.post("/{rental_id}/terminate")
def terminate(rental_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    r = db.get(RentalContract, rental_id)
    if not r or r.owner_id != user.id:
        raise HTTPException(403, "Not authorized")
    r.contract_status = "TERMINATED"
    p = db.get(Property, r.property_id)
    if p:
        p.status = "AVAILABLE"
    for ag in db.scalars(select(RentalAgreement).where(RentalAgreement.rental_contract_id == r.id)).all():
        if ag.agreement_status in {"ACTIVE", "SIGNED", "PENDING_TENANT_SIGNATURE", "PENDING_OWNER_SIGNATURE"}:
            ag.agreement_status = "TERMINATED"
    db.commit()
    return {"success": True, "message": "Rental terminated", "data": out(r), "meta": None}


@router.post("/{rental_id}/renew")
def renew(rental_id: str, new_end_date: date, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Initiate a formal renewal proposal instead of silently extending an agreement without approval & signatures."""
    r = db.get(RentalContract, rental_id)
    if not r or r.owner_id != user.id:
        raise HTTPException(403, "Not authorized")
    ag = db.scalar(
        select(RentalAgreement)
        .where(RentalAgreement.rental_contract_id == r.id)
        .order_by(RentalAgreement.created_at.desc())
    )
    if not ag:
        raise HTTPException(409, "No rental agreement found to renew")
    if new_end_date <= ag.end_date:
        raise HTTPException(422, "New end date must be after the current agreement end date")
    existing_open = db.scalar(
        select(RentalRequest).where(
            RentalRequest.previous_agreement_id == ag.id,
            RentalRequest.request_type == "RENEWAL",
            RentalRequest.status.in_(list(ACTIVE_REQUEST_STATUSES)),
        )
    )
    if existing_open:
        raise HTTPException(409, "A renewal request for this agreement is already in progress")

    start_d = max(app_today(), ag.end_date + timedelta(days=1))
    months = max(1, (new_end_date.year - start_d.year) * 12 + (new_end_date.month - start_d.month) + (1 if new_end_date.day >= start_d.day else 0))
    rr = RentalRequest(
        property_id=r.property_id,
        owner_id=r.owner_id,
        tenant_id=r.tenant_id,
        request_type="RENEWAL",
        previous_agreement_id=ag.id,
        previous_contract_id=r.id,
        requested_rent=r.monthly_rent,
        security_deposit=r.security_deposit,
        rental_duration_months=months,
        expected_move_in_date=start_d,
        rent_due_day=r.rent_due_day or 5,
        owner_notes=f"Owner initiated renewal through {new_end_date.isoformat()}.",
        status="TERMS_UPDATED",
        terms_version=1,
        owner_responded_at=datetime.utcnow(),
    )
    db.add(rr)
    db.flush()
    record_agreement_status_change(db, ag, "RENEWAL_PENDING", actor_id=user.id, action_note="Owner initiated renewal proposal")
    prop = db.get(Property, r.property_id)
    db.add(
        Notification(
            user_id=r.tenant_id,
            recipient_role="TENANT",
            tenancy_id=r.id,
            property_id=r.property_id,
            agreement_id=ag.id,
            title="Agreement renewal terms proposed",
            message=f"The owner proposed renewing your agreement for {prop.title if prop else 'property'} until {new_end_date.strftime('%d %B %Y')}. Please review and accept before signing.",
            notification_type="AGREEMENT",
            reference_type="rental_request",
            reference_id=rr.id,
            metadata_json={"property_id": r.property_id, "agreement_id": ag.id, "primary_route": "/user/rentals?tab=rentals"},
        )
    )
    db.commit()
    db.refresh(rr)
    return {"success": True, "message": "Renewal proposal sent to tenant for acceptance and signatures", "data": _serialize_request(rr, db), "meta": {"requires_approval_and_signature": True}}
