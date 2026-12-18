from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta
from decimal import Decimal
import hashlib
import os
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.core import (
    AgreementEvent,
    AgreementParticipant,
    AgreementStatusHistory,
    AgreementVersion,
    Notification,
    Payment,
    Property,
    PropertyImage,
    RentBillingRecord,
    RentalAgreement,
    RentalContract,
    RentalRequest,
    RentalTenant,
    User,
)
from app.services.storage_service import (
    BUCKET_AGREEMENT_DOCUMENTS,
    resolve_public_url,
    upload_bytes,
)
from app.utils.pdf_generator import rental_agreement_pdf

BILLABLE_AGREEMENT_STATUSES = {
    "ACTIVE",
    "EXPIRING_SOON",
    "RENEWAL_REQUESTED",
    "RENEWAL_PENDING",
}


def app_today() -> date:
    settings = get_settings()
    try:
        return datetime.now(ZoneInfo(settings.app_timezone)).date()
    except Exception:
        return date.today()


def add_months(start: date, months: int) -> date:
    month_index = (start.month - 1) + months
    year = start.year + month_index // 12
    month = (month_index % 12) + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def next_billing_period(period: str) -> str:
    year_s, month_s = period.split("-", 1)
    y, m = int(year_s), int(month_s)
    if m == 12:
        return f"{y + 1:04d}-01"
    return f"{y:04d}-{m + 1:02d}"


def is_period_within_agreement(period: str, start_date: date, end_date: date) -> bool:
    try:
        year_s, month_s = period.split("-", 1)
        y, m = int(year_s), int(month_s)
        month_start = date(y, m, 1)
        month_end = date(y, m, calendar.monthrange(y, m)[1])
    except Exception:
        return False
    return month_start <= end_date and month_end >= start_date


def month_bounds_between(start: date, end: date) -> list[tuple[str, str, date]]:
    """Return list of (YYYY-MM, Month Year, billing_month_start) from start month to end month inclusive."""
    items: list[tuple[str, str, date]] = []
    cur_y, cur_m = start.year, start.month
    end_y, end_m = end.year, end.month
    while (cur_y, cur_m) <= (end_y, end_m):
        d = date(cur_y, cur_m, 1)
        items.append((f"{cur_y:04d}-{cur_m:02d}", d.strftime("%B %Y"), d))
        if cur_m == 12:
            cur_y += 1
            cur_m = 1
        else:
            cur_m += 1
    return items


def due_date_for_period(billing_period: str, rent_due_day: int) -> date:
    year_s, month_s = billing_period.split("-", 1)
    y, m = int(year_s), int(month_s)
    last_day = calendar.monthrange(y, m)[1]
    return date(y, m, max(1, min(int(rent_due_day or 5), last_day)))


def due_date_for_contract_period(
    billing_period: str,
    rent_due_day: int,
    start_date: date | None = None,
) -> date:
    due_d = due_date_for_period(billing_period, rent_due_day)
    if start_date and billing_period == start_date.strftime("%Y-%m") and due_d < start_date:
        return start_date
    return due_d


def get_property_cover_image(db: Session, property_id: str) -> str:
    cover = db.scalar(
        select(PropertyImage)
        .where(PropertyImage.property_id == property_id, PropertyImage.is_cover.is_(True))
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    )
    if not cover:
        cover = db.scalar(
            select(PropertyImage)
            .where(PropertyImage.property_id == property_id)
            .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
        )
    if not cover:
        return "/images/apartment-2.jpg"
    if (cover.storage_path or "").startswith("sb://"):
        resolved = resolve_public_url(cover.storage_path, cover.image_url)
        if resolved:
            return resolved
    return cover.image_url or f"/api/v1/properties/{cover.property_id}/images/{cover.id}/file"


def get_contract_agreement(
    db: Session,
    contract_id: str,
    agreement_id: str | None = None,
) -> RentalAgreement | None:
    if agreement_id:
        ag = db.get(RentalAgreement, agreement_id)
        if ag and ag.rental_contract_id == contract_id:
            return ag
    return db.scalar(
        select(RentalAgreement)
        .where(RentalAgreement.rental_contract_id == contract_id)
        .order_by(RentalAgreement.created_at.desc())
    )


def resolve_agreement_billing_terms(
    db: Session,
    contract: RentalContract,
    agreement: RentalAgreement | None = None,
) -> tuple[Decimal, int, date, date, str | None]:
    ag = agreement or get_contract_agreement(db, contract.id)
    terms = (ag.structured_terms or {}) if ag and isinstance(ag.structured_terms, dict) else {}
    raw_rent = terms.get("monthly_rent")
    rent_amount = Decimal(str(raw_rent if raw_rent is not None else (contract.monthly_rent or 0)))
    raw_due_day = terms.get("rent_due_day")
    rent_due_day = int(raw_due_day if raw_due_day is not None else (contract.rent_due_day or 5))
    start_d = ag.start_date if ag else contract.start_date
    end_d = ag.end_date if ag else contract.end_date
    return rent_amount, rent_due_day, start_d, end_d, ag.id if ag else None


def sync_billing_record_totals(
    db: Session,
    record: RentBillingRecord,
    *,
    as_of_date: date | None = None,
) -> RentBillingRecord:
    """Recalculate paid_amount, outstanding_amount and billing_status strictly from verified (PAID) payments."""
    payments = db.scalars(
        select(Payment).where(
            Payment.rental_contract_id == record.rental_contract_id,
            Payment.payment_status.in_(["PAID", "VERIFIED"]),
            Payment.payment_type == "RENT",
        )
    ).all()
    paid_sum = Decimal("0.00")
    for p in payments:
        p_period = p.billing_period or (
            p.due_date.strftime("%Y-%m")
            if p.due_date
            else (p.payment_date.strftime("%Y-%m") if p.payment_date else None)
        )
        if p_period == record.billing_period:
            paid_sum += Decimal(str(p.amount or 0))

    total = Decimal(str(record.rent_amount or 0)) + Decimal(str(record.late_fee or 0))
    outstanding = max(Decimal("0.00"), total - paid_sum)
    today = as_of_date or app_today()
    if outstanding <= Decimal("0.00"):
        status = "PAID"
    elif paid_sum > Decimal("0.00"):
        status = "PARTIALLY_PAID"
    elif record.due_date < today:
        status = "OVERDUE"
    else:
        status = "PENDING"

    record.total_amount = total
    record.paid_amount = paid_sum
    record.outstanding_amount = outstanding
    record.billing_status = status
    return record


def _create_billing_record_row(
    db: Session,
    *,
    contract: RentalContract,
    agreement_id: str | None,
    period_key: str,
    rent_amount: Decimal,
    due_d: date,
    as_of_date: date,
) -> RentBillingRecord:
    year_s, month_s = period_key.split("-", 1)
    month_label = date(int(year_s), int(month_s), 1).strftime("%B %Y")
    rec = RentBillingRecord(
        rental_contract_id=contract.id,
        rental_agreement_id=agreement_id,
        property_id=contract.property_id,
        owner_id=contract.owner_id,
        tenant_id=contract.tenant_id,
        billing_period=period_key,
        billing_month_label=month_label,
        due_date=due_d,
        rent_amount=rent_amount,
        late_fee=Decimal("0.00"),
        total_amount=rent_amount,
        paid_amount=Decimal("0.00"),
        outstanding_amount=rent_amount,
        billing_status="OVERDUE" if due_d < as_of_date and rent_amount > 0 else "PENDING",
    )
    db.add(rec)
    db.flush()
    return rec


def ensure_billing_records_for_contract(
    db: Session,
    contract: RentalContract,
    agreement_id: str | None = None,
    *,
    as_of_date: date | None = None,
    commit: bool = True,
) -> list[RentBillingRecord]:
    """Ensure monthly RentBillingRecord rows exist for an active tenancy and refresh balances."""
    today = as_of_date or app_today()
    existing_rows = {
        rec.billing_period: rec
        for rec in db.scalars(
            select(RentBillingRecord).where(RentBillingRecord.rental_contract_id == contract.id)
        ).all()
    }

    ag = get_contract_agreement(db, contract.id, agreement_id)
    if contract.contract_status != "ACTIVE" or (
        ag is not None and ag.agreement_status not in BILLABLE_AGREEMENT_STATUSES
    ):
        # Preserve history; refresh totals on existing rows without generating new months.
        changed = False
        records = sorted(existing_rows.values(), key=lambda r: r.billing_period)
        for rec in records:
            before = (rec.paid_amount, rec.outstanding_amount, rec.billing_status)
            sync_billing_record_totals(db, rec, as_of_date=today)
            if (rec.paid_amount, rec.outstanding_amount, rec.billing_status) != before:
                changed = True
        if changed and commit:
            db.commit()
            for rec in records:
                db.refresh(rec)
        return records

    rent_amt, due_day, start_d, end_d, resolved_ag_id = resolve_agreement_billing_terms(db, contract, ag)
    target_end = min(today, end_d)
    if target_end < start_d:
        target_end = start_d

    periods = month_bounds_between(start_d, target_end)
    changed = False
    for period_key, _, _ in periods:
        if not is_period_within_agreement(period_key, start_d, end_d):
            continue
        if period_key not in existing_rows:
            due_d = due_date_for_contract_period(period_key, due_day, start_d)
            rec = _create_billing_record_row(
                db,
                contract=contract,
                agreement_id=resolved_ag_id,
                period_key=period_key,
                rent_amount=rent_amt,
                due_d=due_d,
                as_of_date=today,
            )
            existing_rows[period_key] = rec
            changed = True

    records = sorted(existing_rows.values(), key=lambda r: r.billing_period)
    for rec in records:
        before = (rec.paid_amount, rec.outstanding_amount, rec.billing_status)
        sync_billing_record_totals(db, rec, as_of_date=today)
        if (rec.paid_amount, rec.outstanding_amount, rec.billing_status) != before:
            changed = True

    if changed and commit:
        db.commit()
        for rec in records:
            db.refresh(rec)
    return records


def advance_next_billing_period_after_verification(
    db: Session,
    billing_record: RentBillingRecord,
    *,
    as_of_date: date | None = None,
) -> RentBillingRecord | None:
    """When a billing period becomes PAID after owner verification, automatically create the next billing period if within the agreement period."""
    today = as_of_date or app_today()
    sync_billing_record_totals(db, billing_record, as_of_date=today)
    if billing_record.billing_status != "PAID" or Decimal(str(billing_record.outstanding_amount or 0)) > 0:
        return None

    contract = db.get(RentalContract, billing_record.rental_contract_id)
    if not contract or contract.contract_status != "ACTIVE":
        return None

    ag = get_contract_agreement(db, contract.id, billing_record.rental_agreement_id)
    if ag is not None and ag.agreement_status not in BILLABLE_AGREEMENT_STATUSES:
        return None

    rent_amt, due_day, start_d, end_d, resolved_ag_id = resolve_agreement_billing_terms(db, contract, ag)
    next_period = next_billing_period(billing_record.billing_period)
    if not is_period_within_agreement(next_period, start_d, end_d):
        return None

    existing = db.scalar(
        select(RentBillingRecord).where(
            RentBillingRecord.rental_contract_id == contract.id,
            RentBillingRecord.billing_period == next_period,
        )
    )
    if existing:
        sync_billing_record_totals(db, existing, as_of_date=today)
        return existing

    due_d = due_date_for_contract_period(next_period, due_day, start_d)
    rec = _create_billing_record_row(
        db,
        contract=contract,
        agreement_id=resolved_ag_id,
        period_key=next_period,
        rent_amount=rent_amt,
        due_d=due_d,
        as_of_date=today,
    )
    sync_billing_record_totals(db, rec, as_of_date=today)
    return rec


def record_agreement_status_change(
    db: Session,
    agreement: RentalAgreement,
    new_status: str,
    *,
    actor_id: str | None = None,
    action_note: str | None = None,
) -> bool:
    prev_status = agreement.agreement_status
    if prev_status == new_status:
        return False
    agreement.agreement_status = new_status
    db.add(
        AgreementStatusHistory(
            agreement_id=agreement.id,
            actor_id=actor_id,
            previous_status=prev_status,
            new_status=new_status,
        )
    )
    if action_note or actor_id:
        contract = db.get(RentalContract, agreement.rental_contract_id)
        resolved_actor = actor_id or (contract.owner_id if contract else None)
        if resolved_actor:
            db.add(
                AgreementEvent(
                    agreement_id=agreement.id,
                    actor_id=resolved_actor,
                    action=action_note or f"Agreement status changed from {prev_status} to {new_status}",
                    version=agreement.version,
                )
            )
    return True


def restore_agreement_status_from_dates(
    agreement: RentalAgreement,
    *,
    as_of_date: date | None = None,
) -> str:
    today = as_of_date or app_today()
    reminder_days = get_settings().agreement_expiry_reminder_days
    days_left = (agreement.end_date - today).days
    if days_left < 0:
        return "EXPIRED"
    if days_left <= reminder_days:
        return "EXPIRING_SOON"
    return "ACTIVE"


def has_completed_or_signed_successor_renewal(db: Session, agreement_id: str) -> bool:
    successor = db.scalar(
        select(RentalAgreement).where(
            RentalAgreement.previous_agreement_id == agreement_id,
            RentalAgreement.agreement_status.in_(
                ["SIGNED", "ACTIVE", "EXPIRING_SOON", "RENEWAL_REQUESTED", "RENEWAL_PENDING"]
            ),
        )
    )
    return successor is not None


def activate_agreement_and_contract(
    db: Session,
    agreement: RentalAgreement,
    contract: RentalContract,
    *,
    actor_id: str | None = None,
    as_of_date: date | None = None,
    force_immediate: bool = False,
) -> str:
    """Activate a dual-signed agreement according to configured activation rules.

    Returns the resulting agreement_status ('ACTIVE' or 'SIGNED' if scheduled for a future start_date).
    """
    today = as_of_date or app_today()
    settings = get_settings()
    is_renewal = bool(agreement.previous_agreement_id or contract.previous_contract_id)

    prev_ag = db.get(RentalAgreement, agreement.previous_agreement_id) if agreement.previous_agreement_id else None
    prev_contract = db.get(RentalContract, contract.previous_contract_id) if contract.previous_contract_id else None

    if (
        is_renewal
        and not force_immediate
        and settings.renewal_activation_mode.upper() == "ON_START_DATE"
        and agreement.start_date > today
        and prev_ag is not None
        and prev_ag.agreement_status not in {"EXPIRED", "TERMINATED"}
        and prev_ag.end_date >= today
    ):
        agreement.agreement_status = "SIGNED"
        contract.contract_status = "PENDING_ACTIVATION"
        db.add(
            AgreementEvent(
                agreement_id=agreement.id,
                actor_id=actor_id or contract.owner_id,
                action=f"Renewed agreement signed; scheduled for activation on {agreement.start_date.isoformat()}",
                version=agreement.version,
            )
        )
        return "SIGNED"

    if prev_contract and prev_contract.id != contract.id:
        if prev_contract.end_date < today:
            prev_contract.contract_status = "EXPIRED"
        elif prev_contract.contract_status == "ACTIVE":
            prev_contract.contract_status = "COMPLETED"

    if prev_ag and prev_ag.id != agreement.id and prev_ag.agreement_status not in {"EXPIRED", "TERMINATED"}:
        record_agreement_status_change(
            db,
            prev_ag,
            "EXPIRED",
            actor_id=actor_id,
            action_note=f"Superseded by activated renewal agreement {agreement.agreement_number or agreement.id}",
        )

    other_active = db.scalar(
        select(RentalContract).where(
            RentalContract.property_id == contract.property_id,
            RentalContract.id != contract.id,
            RentalContract.contract_status == "ACTIVE",
        )
    )
    prop = db.get(Property, contract.property_id)
    if not prop or other_active or prop.status not in {"AVAILABLE", "OCCUPIED"}:
        agreement.agreement_status = "SIGNED"
        return "SIGNED"

    target_status = restore_agreement_status_from_dates(agreement, as_of_date=today)
    if target_status == "EXPIRED":
        target_status = "ACTIVE"
    record_agreement_status_change(
        db,
        agreement,
        target_status,
        actor_id=actor_id,
        action_note="Tenancy & agreement activated",
    )
    contract.contract_status = "ACTIVE"
    prop.status = "OCCUPIED"
    if contract.rental_request_id:
        rr = db.get(RentalRequest, contract.rental_request_id)
        if rr:
            rr.status = "ACTIVE"

    ensure_billing_records_for_contract(db, contract, agreement.id, as_of_date=today, commit=False)
    return agreement.agreement_status


def build_agreement_pdf_bytes(
    db: Session,
    agreement: RentalAgreement,
    contract: RentalContract,
    *,
    owner_signature_path: str | None = None,
    tenant_signature_path: str | None = None,
    owner_signed_at: datetime | None = None,
    tenant_signed_at: datetime | None = None,
    document_hash: str | None = None,
) -> bytes:
    owner = db.get(User, contract.owner_id)
    tenant = db.get(User, contract.tenant_id)
    prop = db.get(Property, contract.property_id)
    terms = agreement.structured_terms or {}
    return rental_agreement_pdf(
        {
            "title": agreement.agreement_type or "Residential Rental Agreement",
            "agreement_id": agreement.id,
            "agreement_number": agreement.agreement_number or agreement.id,
            "agreement_date": agreement.created_at.date().isoformat() if agreement.created_at else app_today().isoformat(),
            "agreement_type": agreement.agreement_type,
            "rental_duration_months": terms.get("rental_duration_months") or contract.rental_duration_months or "",
            "start_date": agreement.start_date.isoformat(),
            "end_date": agreement.end_date.isoformat(),
            "property_name": prop.title if prop else "",
            "property_address": (prop.full_address or prop.address or f"{prop.city or ''}, {prop.state or ''}") if prop else "",
            "property_type": prop.property_type if prop else "",
            "rooms": prop.bedrooms if prop else "",
            "furnishing": prop.furnishing if prop else "",
            "owner_name": owner.full_name if owner else "",
            "owner_email": owner.email if owner else "",
            "owner_phone": owner.phone if owner else "",
            "tenant_name": tenant.full_name if tenant else "",
            "tenant_email": tenant.email if tenant else "",
            "tenant_phone": tenant.phone if tenant else "",
            "monthly_rent": str(contract.monthly_rent),
            "security_deposit": str(contract.security_deposit),
            "rent_due_day": str(contract.rent_due_day),
            "owner_signature_path": owner_signature_path,
            "tenant_signature_path": tenant_signature_path,
            "owner_signed_at": owner_signed_at.isoformat(sep=" ") if owner_signed_at else "",
            "tenant_signed_at": tenant_signed_at.isoformat(sep=" ") if tenant_signed_at else "",
            "document_hash": document_hash or "Generated after both parties sign",
            **terms,
        }
    )


def create_contract_and_agreement_from_request(
    db: Session,
    rr: RentalRequest,
    actor_id: str,
    *,
    maintenance_responsibility: str = "Tenant",
    notice_period_days: int = 60,
    payment_terms: str | None = None,
    additional_conditions: str | None = None,
) -> tuple[RentalContract, RentalAgreement]:
    """Create a pending Tenancy (RentalContract) and RentalAgreement + persistent PDF after mutual terms acceptance."""
    if rr.rental_contract_id and rr.rental_agreement_id:
        existing_contract = db.get(RentalContract, rr.rental_contract_id)
        existing_agreement = db.get(RentalAgreement, rr.rental_agreement_id)
        if existing_contract and existing_agreement:
            return existing_contract, existing_agreement

    prop = db.get(Property, rr.property_id)
    owner = db.get(User, rr.owner_id)
    tenant = db.get(User, rr.tenant_id)
    start_d = rr.expected_move_in_date
    end_d = add_months(start_d, rr.rental_duration_months) - timedelta(days=1)
    if end_d <= start_d:
        end_d = add_months(start_d, max(1, rr.rental_duration_months))

    is_renewal = (rr.request_type or "NEW").upper() == "RENEWAL"
    contract = RentalContract(
        property_id=rr.property_id,
        owner_id=rr.owner_id,
        tenant_id=rr.tenant_id,
        rental_request_id=rr.id,
        previous_contract_id=rr.previous_contract_id,
        monthly_rent=rr.requested_rent,
        security_deposit=rr.security_deposit,
        rental_duration_months=rr.rental_duration_months,
        start_date=start_d,
        end_date=end_d,
        rent_due_day=rr.rent_due_day or 5,
        contract_status="PENDING_AGREEMENT",
    )
    db.add(contract)
    db.flush()
    db.add(RentalTenant(rental_contract_id=contract.id, tenant_id=rr.tenant_id))

    ag_num = f"RA-{datetime.utcnow().strftime('%Y%m%d')}-{hashlib.sha1(os.urandom(8)).hexdigest()[:6].upper()}"
    resolved_payment_terms = (
        payment_terms
        or f"Monthly rent of INR {rr.requested_rent} payable on or before the {rr.rent_due_day or 5}th of each month via Owner's registered UPI / payment method."
    )
    resolved_conditions = additional_conditions or rr.owner_notes or rr.additional_message or "Standard residential rental terms apply."
    clauses = [
        resolved_payment_terms,
        f"Security deposit of INR {rr.security_deposit} is refundable at end of tenancy after deducting verified unpaid dues or documented damages.",
        f"Notice period for termination is {notice_period_days} days in writing.",
        f"Maintenance responsibility: {maintenance_responsibility}.",
    ]
    if resolved_conditions and resolved_conditions not in clauses:
        clauses.append(resolved_conditions)

    structured_terms = {
        "monthly_rent": float(rr.requested_rent),
        "security_deposit": float(rr.security_deposit),
        "rental_duration_months": rr.rental_duration_months,
        "rent_due_day": rr.rent_due_day or 5,
        "notice_period_days": notice_period_days,
        "maintenance_responsibility": maintenance_responsibility,
        "payment_terms": resolved_payment_terms,
        "additional_terms": resolved_conditions,
        "clauses": clauses,
        "property_name": prop.title if prop else "",
        "property_address": (prop.full_address or prop.address or "") if prop else "",
        "owner_contact": {"name": owner.full_name, "email": owner.email, "phone": owner.phone} if owner else {},
        "tenant_contact": {"name": tenant.full_name, "email": tenant.email, "phone": tenant.phone} if tenant else {},
        "rental_request_id": rr.id,
        "terms_version": rr.terms_version,
        "request_type": rr.request_type or "NEW",
        "previous_agreement_id": rr.previous_agreement_id,
    }

    agreement = RentalAgreement(
        rental_contract_id=contract.id,
        previous_agreement_id=rr.previous_agreement_id,
        renewed_from_request_id=rr.id if is_renewal else None,
        agreement_number=ag_num,
        agreement_type=f"{prop.category or 'Residential'} Rental Agreement" if prop else "Residential Rental Agreement",
        agreement_status="PENDING_TENANT_SIGNATURE",
        owner_signature_status="PENDING",
        tenant_signature_status="PENDING" if is_renewal else "ACCEPTED",
        start_date=start_d,
        end_date=end_d,
        structured_terms=structured_terms,
        version=1,
    )
    db.add(agreement)
    db.flush()

    db.add(AgreementParticipant(agreement_id=agreement.id, user_id=rr.owner_id, role="OWNER"))
    db.add(AgreementParticipant(agreement_id=agreement.id, user_id=rr.tenant_id, role="TENANT"))
    db.add(
        AgreementEvent(
            agreement_id=agreement.id,
            actor_id=actor_id,
            action="Renewed agreement generated from agreed terms" if is_renewal else "Agreement generated from agreed terms",
            version=1,
        )
    )

    pdf_bytes = build_agreement_pdf_bytes(db, agreement, contract)
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"rental/{agreement.id}",
        filename=f"{ag_num}-v1.pdf",
        content=pdf_bytes,
        content_type="application/pdf",
        db=db,
        actor_id=actor_id,
        property_id=rr.property_id,
        transaction_id=agreement.id,
    )
    agreement.draft_document_path = stored.stored_ref
    db.add(
        AgreementVersion(
            agreement_id=agreement.id,
            version=1,
            draft_document_path=stored.stored_ref,
            content=structured_terms,
        )
    )

    if is_renewal and rr.previous_agreement_id:
        prev_ag = db.get(RentalAgreement, rr.previous_agreement_id)
        if prev_ag and prev_ag.agreement_status not in {"EXPIRED", "TERMINATED"}:
            record_agreement_status_change(
                db,
                prev_ag,
                "RENEWAL_PENDING",
                actor_id=actor_id,
                action_note=f"Renewal agreement {ag_num} generated and awaiting dual signatures",
            )

    rr.rental_contract_id = contract.id
    rr.rental_agreement_id = agreement.id
    rr.status = "AGREEMENT_PENDING"

    db.add(
        Notification(
            user_id=rr.tenant_id,
            recipient_role="TENANT",
            tenancy_id=contract.id,
            property_id=rr.property_id,
            agreement_id=agreement.id,
            event_key="RENEWAL_AGREEMENT_GENERATED" if is_renewal else "AGREEMENT_GENERATED",
            title="Renewed rental agreement ready for signature" if is_renewal else "Rental agreement ready for signature",
            message=f"Your {'renewed ' if is_renewal else ''}rental agreement ({ag_num}) for {prop.title if prop else 'property'} is generated and ready for review and signing.",
            notification_type="AGREEMENT",
            reference_type="agreement",
            reference_id=agreement.id,
            metadata_json={
                "property_id": rr.property_id,
                "property_name": prop.title if prop else "",
                "agreement_id": agreement.id,
                "agreement_number": ag_num,
                "actions": [
                    {"label": "View Agreement", "action": "view_agreement", "route": f"/user/rentals?tab=agreements&agreementId={agreement.id}"},
                ],
                "primary_route": f"/user/rentals?tab=agreements&agreementId={agreement.id}",
            },
        )
    )
    db.add(
        Notification(
            user_id=rr.owner_id,
            recipient_role="OWNER",
            tenancy_id=contract.id,
            property_id=rr.property_id,
            agreement_id=agreement.id,
            event_key="OWNER_RENEWAL_AGREEMENT_GENERATED" if is_renewal else "OWNER_AGREEMENT_GENERATED",
            title="Renewed rental agreement generated" if is_renewal else "Rental agreement generated",
            message=f"{'Renewed r' if is_renewal else 'R'}ental agreement ({ag_num}) for {prop.title if prop else 'property'} has been generated for signing.",
            notification_type="AGREEMENT",
            reference_type="agreement",
            reference_id=agreement.id,
            metadata_json={
                "property_id": rr.property_id,
                "property_name": prop.title if prop else "",
                "agreement_id": agreement.id,
                "agreement_number": ag_num,
                "actions": [
                    {"label": "View Agreement", "action": "view_agreement", "route": f"/owner/rental-management?tab=agreements&agreementId={agreement.id}"},
                ],
                "primary_route": f"/owner/rental-management?tab=agreements&agreementId={agreement.id}",
            },
        )
    )
    return contract, agreement
