from datetime import date as date_cls, datetime, time, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import Enquiry, Notification, Property, PropertyImage, PurchaseRequest, RentalRequest, User
from app.schemas.visit import (
    BuyerVisitReschedule,
    VisitAccept,
    VisitCreate,
    VisitReject,
    VisitReschedule,
    VisitRescheduleRespond,
)

router = APIRouter()


def _parse_visit_datetime(d: date_cls, t_str: str | None) -> datetime:
    if not t_str:
        return datetime.combine(d, time(10, 0))
    raw = t_str.strip().upper()
    for fmt in ("%H:%M", "%I:%M %p", "%I:%M%p"):
        try:
            parsed_t = datetime.strptime(raw, fmt).time()
            return datetime.combine(d, parsed_t)
        except ValueError:
            continue
    return datetime.combine(d, time(10, 0))


def _notify_once(
    db: Session,
    *,
    user_id: str,
    title: str,
    message: str,
    reference_id: str,
):
    cutoff = datetime.utcnow() - timedelta(seconds=15)
    existing = db.scalar(
        select(Notification).where(
            Notification.user_id == user_id,
            Notification.title == title,
            Notification.message == message,
            Notification.reference_type == "visit",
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
                notification_type="ENQUIRY",
                reference_type="visit",
                reference_id=reference_id,
            )
        )


def _derive_visit_status(e: Enquiry) -> str:
    if e.visit_status:
        return e.visit_status
    if e.status == "VISIT_ACCEPTED":
        return "ACCEPTED"
    if e.status == "REJECTED":
        return "REJECTED"
    return "PENDING"


def _serialize_visits_batch(items: list[Enquiry], db: Session, include_owner_contact: bool = False) -> list[dict]:
    if not items:
        return []
    prop_ids = list({e.property_id for e in items})
    enq_ids = [e.id for e in items]
    props = {p.id: p for p in db.scalars(select(Property).where(Property.id.in_(prop_ids))).all()}
    user_ids = list({e.user_id for e in items} | {p.owner_id for p in props.values()})
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
    imgs = db.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id.in_(prop_ids))
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ).all()
    cover_map: dict[str, str] = {}
    for img in imgs:
        if img.property_id not in cover_map or img.is_cover:
            cover_map[img.property_id] = img.image_url
    pr_rows = db.scalars(select(PurchaseRequest).where(PurchaseRequest.enquiry_id.in_(enq_ids))).all()
    purchase_map = {pr.enquiry_id: pr.id for pr in pr_rows if pr.enquiry_id}
    rr_rows = db.scalars(
        select(RentalRequest)
        .where(RentalRequest.visit_request_id.in_(enq_ids))
        .order_by(RentalRequest.created_at.desc())
    ).all()
    rental_req_map: dict[str, RentalRequest] = {}
    for rr in rr_rows:
        if rr.visit_request_id and rr.visit_request_id not in rental_req_map:
            rental_req_map[rr.visit_request_id] = rr

    result = []
    for e in items:
        prop = props.get(e.property_id)
        buyer = users.get(e.user_id)
        owner = users.get(prop.owner_id) if prop else None
        purchase_id = purchase_map.get(e.id)
        rental_req = rental_req_map.get(e.id)
        vstatus = _derive_visit_status(e)
        req_date = e.requested_visit_date or (e.visit_date.date() if e.visit_date else None)
        req_time = e.requested_visit_time or (e.visit_date.strftime("%I:%M %p") if e.visit_date else None)
        show_owner = include_owner_contact or vstatus == "ACCEPTED" or bool(purchase_id) or bool(rental_req)

        result.append(
            {
                "id": e.id,
                "property_id": e.property_id,
                "buyer_id": e.user_id,
                "owner_id": prop.owner_id if prop else None,
                "visit_status": vstatus,
                "enquiry_status": e.status,
                "requested_visit_date": req_date.isoformat() if req_date else None,
                "requested_visit_time": req_time,
                "confirmed_visit_date": e.confirmed_visit_date.isoformat() if e.confirmed_visit_date else None,
                "confirmed_visit_time": e.confirmed_visit_time,
                "proposed_visit_date": e.proposed_visit_date.isoformat() if e.proposed_visit_date else None,
                "proposed_visit_time": e.proposed_visit_time,
                "visit_date": e.visit_date.isoformat() if e.visit_date else None,
                "message": e.message,
                "rejection_reason": e.rejection_reason,
                "owner_message": e.owner_message or e.owner_notes,
                "buyer_response": e.buyer_response,
                "visit_responded_at": e.visit_responded_at.isoformat() if e.visit_responded_at else None,
                "purchase_id": purchase_id,
                "rental_request_id": rental_req.id if rental_req else None,
                "rental_request_status": rental_req.status if rental_req else None,
                "created_at": e.created_at.isoformat() if e.created_at else None,
                "updated_at": e.updated_at.isoformat() if e.updated_at else None,
                "property_summary": (
                    {
                        "id": prop.id,
                        "title": prop.title,
                        "purpose": prop.purpose,
                        "property_type": prop.property_type,
                        "status": prop.status,
                        "address": prop.full_address or prop.address or prop.locality or prop.city,
                        "locality": prop.locality,
                        "city": prop.city,
                        "state": prop.state,
                        "pincode": prop.pincode,
                        "monthly_rent": float(prop.monthly_rent) if prop.monthly_rent is not None else None,
                        "security_deposit": float(prop.security_deposit) if prop.security_deposit is not None else 0.0,
                        "selling_price": float(prop.selling_price) if prop.selling_price is not None else None,
                        "cover_image": cover_map.get(prop.id) or "/images/apartment-2.jpg",
                    }
                    if prop
                    else None
                ),
                "buyer_summary": (
                    {
                        "id": buyer.id,
                        "name": buyer.full_name,
                        "email": buyer.email,
                        "phone": buyer.phone,
                    }
                    if buyer
                    else None
                ),
                "owner_summary": (
                    {
                        "id": owner.id,
                        "name": owner.full_name,
                        "email": owner.email,
                        "phone": owner.phone,
                    }
                    if owner and show_owner
                    else None
                ),
            }
        )
    return result


def _serialize_visit(e: Enquiry, db: Session, include_owner_contact: bool = False) -> dict:
    return _serialize_visits_batch([e], db, include_owner_contact=include_owner_contact)[0]


@router.post("")
def create_visit(data: VisitCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    prop = db.get(Property, data.property_id)
    if not prop or prop.approval_status not in {"APPROVED", "PUBLISHED"} or prop.status != "AVAILABLE":
        raise HTTPException(404, "Property not found or unavailable")
    if prop.owner_id == user.id:
        raise HTTPException(400, "Owners cannot schedule a visit to their own property")
    prop_purpose = (prop.purpose or "").upper()
    if user.role == "BUYER" and prop_purpose == "RENT":
        raise HTTPException(403, "Buyer accounts cannot schedule visits for rent-only properties")
    if user.role == "TENANT" and prop_purpose == "SALE":
        raise HTTPException(403, "Tenant accounts cannot schedule visits for sale-only properties")
    if data.preferred_visit_date < date_cls.today():
        raise HTTPException(422, "Preferred visit date cannot be in the past")

    combined_dt = _parse_visit_datetime(data.preferred_visit_date, data.preferred_visit_time)
    visit = Enquiry(
        property_id=prop.id,
        user_id=user.id,
        message=(data.message or "").strip() or "Property visit requested.",
        status="VISIT_SCHEDULED",
        visit_status="PENDING",
        visit_date=combined_dt,
        requested_visit_date=data.preferred_visit_date,
        requested_visit_time=data.preferred_visit_time.strip(),
    )
    db.add(visit)
    db.flush()

    _notify_once(
        db,
        user_id=prop.owner_id,
        title="New property visit request",
        message=f"{user.full_name} requested a visit for {prop.title} on {data.preferred_visit_date.strftime('%d %b %Y')} at {data.preferred_visit_time.strip()}.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Visit request sent", "data": _serialize_visit(visit, db), "meta": None}


@router.get("/buyer")
def list_buyer_visits(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    items = db.scalars(
        select(Enquiry)
        .where(
            Enquiry.user_id == user.id,
            (Enquiry.visit_status.is_not(None)) | (Enquiry.visit_date.is_not(None)),
        )
        .order_by(Enquiry.created_at.desc())
    ).all()
    return {"success": True, "message": "Buyer visits loaded", "data": _serialize_visits_batch(items, db), "meta": None}


@router.get("/owner")
def list_owner_visits(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = (
        select(Enquiry)
        .join(Property, Enquiry.property_id == Property.id)
        .where((Enquiry.visit_status.is_not(None)) | (Enquiry.visit_date.is_not(None)))
        .order_by(Enquiry.created_at.desc())
    )
    if user.role != "ADMIN":
        stmt = stmt.where(Property.owner_id == user.id)
    items = db.scalars(stmt).all()
    return {
        "success": True,
        "message": "Owner visit requests loaded",
        "data": _serialize_visits_batch(items, db, include_owner_contact=True),
        "meta": None,
    }


def _get_owner_visit(visit_id: str, db: Session, user: User) -> tuple[Enquiry, Property]:
    visit = db.get(Enquiry, visit_id)
    prop = db.get(Property, visit.property_id) if visit else None
    if not visit or not prop:
        raise HTTPException(404, "Visit request not found")
    if user.role != "ADMIN" and prop.owner_id != user.id:
        raise HTTPException(403, "Only the property owner can manage this visit request")
    return visit, prop


@router.patch("/{visit_id}/accept")
def accept_visit(visit_id: str, data: VisitAccept, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    visit, prop = _get_owner_visit(visit_id, db, user)
    current = _derive_visit_status(visit)
    if current == "RESCHEDULE_REQUESTED":
        raise HTTPException(409, "Cannot accept until the buyer responds to the proposed reschedule")
    if current == "REJECTED":
        raise HTTPException(409, "Rejected visit request cannot be accepted directly")

    conf_date = data.confirmed_visit_date or visit.requested_visit_date or (visit.visit_date.date() if visit.visit_date else date_cls.today())
    conf_time = (data.confirmed_visit_time or visit.requested_visit_time or (visit.visit_date.strftime("%I:%M %p") if visit.visit_date else "10:00 AM")).strip()
    visit.confirmed_visit_date = conf_date
    visit.confirmed_visit_time = conf_time
    visit.visit_date = _parse_visit_datetime(conf_date, conf_time)
    visit.visit_status = "ACCEPTED"
    visit.status = "VISIT_ACCEPTED"
    if data.owner_message and data.owner_message.strip():
        visit.owner_message = data.owner_message.strip()
        visit.owner_notes = data.owner_message.strip()
    visit.visit_responded_at = datetime.utcnow()

    _notify_once(
        db,
        user_id=visit.user_id,
        title="Property visit accepted",
        message=f"The owner accepted your visit to {prop.title} on {conf_date.strftime('%d %b %Y')} at {conf_time}.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Visit accepted", "data": _serialize_visit(visit, db, include_owner_contact=True), "meta": None}


@router.patch("/{visit_id}/reject")
def reject_visit(visit_id: str, data: VisitReject, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    visit, prop = _get_owner_visit(visit_id, db, user)
    reason = (data.rejection_reason or "").strip() or None
    visit.visit_status = "REJECTED"
    visit.status = "REJECTED"
    visit.rejection_reason = reason
    if reason:
        visit.owner_notes = reason
    visit.visit_responded_at = datetime.utcnow()

    reason_suffix = f" Reason: {reason}" if reason else ""
    _notify_once(
        db,
        user_id=visit.user_id,
        title="Property visit declined",
        message=f"The owner declined your visit request for {prop.title}.{reason_suffix}",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Visit rejected", "data": _serialize_visit(visit, db, include_owner_contact=True), "meta": None}


@router.patch("/{visit_id}/reschedule")
def reschedule_visit(visit_id: str, data: VisitReschedule, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    visit, prop = _get_owner_visit(visit_id, db, user)
    if data.proposed_visit_date < date_cls.today():
        raise HTTPException(422, "Proposed visit date cannot be in the past")
    was_accepted = _derive_visit_status(visit) == "ACCEPTED"
    visit.proposed_visit_date = data.proposed_visit_date
    visit.proposed_visit_time = data.proposed_visit_time.strip()
    visit.confirmed_visit_date = None
    visit.confirmed_visit_time = None
    visit.visit_status = "RESCHEDULE_REQUESTED"
    visit.status = "VISIT_SCHEDULED"
    if data.owner_message and data.owner_message.strip():
        visit.owner_message = data.owner_message.strip()
        visit.owner_notes = data.owner_message.strip()
    visit.visit_responded_at = datetime.utcnow()

    title = "Confirmed visit schedule updated" if was_accepted else "New visit schedule proposed"
    _notify_once(
        db,
        user_id=visit.user_id,
        title=title,
        message=f"The owner proposed {data.proposed_visit_date.strftime('%d %b %Y')} at {visit.proposed_visit_time} for {prop.title}. Please accept or reject the schedule.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Reschedule request sent to buyer", "data": _serialize_visit(visit, db, include_owner_contact=True), "meta": None}


@router.patch("/{visit_id}/accept-reschedule")
def buyer_accept_reschedule(
    visit_id: str,
    data: VisitRescheduleRespond,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    visit = db.get(Enquiry, visit_id)
    prop = db.get(Property, visit.property_id) if visit else None
    if not visit or not prop:
        raise HTTPException(404, "Visit request not found")
    if visit.user_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Only the requesting buyer can accept this schedule")
    if _derive_visit_status(visit) != "RESCHEDULE_REQUESTED" or not visit.proposed_visit_date:
        raise HTTPException(409, "No pending reschedule proposal to accept")

    visit.confirmed_visit_date = visit.proposed_visit_date
    visit.confirmed_visit_time = visit.proposed_visit_time or "10:00 AM"
    visit.visit_date = _parse_visit_datetime(visit.confirmed_visit_date, visit.confirmed_visit_time)
    visit.visit_status = "ACCEPTED"
    visit.status = "VISIT_ACCEPTED"
    visit.buyer_response = (data.buyer_response or "").strip() or "Accepted proposed schedule"
    visit.visit_responded_at = datetime.utcnow()

    date_txt = visit.confirmed_visit_date.strftime("%d %b %Y")
    _notify_once(
        db,
        user_id=prop.owner_id,
        title="Rescheduled visit accepted",
        message=f"{user.full_name} accepted the proposed visit schedule ({date_txt} at {visit.confirmed_visit_time}) for {prop.title}.",
        reference_id=visit.id,
    )
    _notify_once(
        db,
        user_id=visit.user_id,
        title="Property visit confirmed",
        message=f"Your visit to {prop.title} is confirmed for {date_txt} at {visit.confirmed_visit_time}.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Proposed schedule accepted", "data": _serialize_visit(visit, db), "meta": None}


@router.patch("/{visit_id}/reject-reschedule")
def buyer_reject_reschedule(
    visit_id: str,
    data: VisitRescheduleRespond,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    visit = db.get(Enquiry, visit_id)
    prop = db.get(Property, visit.property_id) if visit else None
    if not visit or not prop:
        raise HTTPException(404, "Visit request not found")
    if visit.user_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Only the requesting buyer can reject this schedule")
    if _derive_visit_status(visit) != "RESCHEDULE_REQUESTED":
        raise HTTPException(409, "No pending reschedule proposal to reject")

    visit.visit_status = "RESCHEDULE_REJECTED"
    visit.status = "VISIT_SCHEDULED"
    visit.buyer_response = (data.buyer_response or "").strip() or "Proposed schedule declined"
    visit.visit_responded_at = datetime.utcnow()

    _notify_once(
        db,
        user_id=prop.owner_id,
        title="Proposed visit schedule declined",
        message=f"{user.full_name} declined the proposed schedule for {prop.title}.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "Proposed schedule declined", "data": _serialize_visit(visit, db), "meta": None}


@router.patch("/{visit_id}/buyer-reschedule")
def buyer_request_new_schedule(
    visit_id: str,
    data: BuyerVisitReschedule,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    visit = db.get(Enquiry, visit_id)
    prop = db.get(Property, visit.property_id) if visit else None
    if not visit or not prop:
        raise HTTPException(404, "Visit request not found")
    if visit.user_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Only the requesting buyer can reschedule this visit")
    if _derive_visit_status(visit) not in {"RESCHEDULE_REJECTED", "PENDING"}:
        raise HTTPException(409, "This visit cannot be rescheduled at its current stage")
    if data.preferred_visit_date < date_cls.today():
        raise HTTPException(422, "Preferred visit date cannot be in the past")

    visit.requested_visit_date = data.preferred_visit_date
    visit.requested_visit_time = data.preferred_visit_time.strip()
    visit.visit_date = _parse_visit_datetime(data.preferred_visit_date, data.preferred_visit_time)
    visit.proposed_visit_date = None
    visit.proposed_visit_time = None
    visit.confirmed_visit_date = None
    visit.confirmed_visit_time = None
    visit.visit_status = "PENDING"
    visit.status = "VISIT_SCHEDULED"
    if data.message and data.message.strip():
        visit.message = data.message.strip()
    visit.visit_responded_at = datetime.utcnow()

    _notify_once(
        db,
        user_id=prop.owner_id,
        title="Updated visit request received",
        message=f"{user.full_name} requested a new visit time ({data.preferred_visit_date.strftime('%d %b %Y')} at {visit.requested_visit_time}) for {prop.title}.",
        reference_id=visit.id,
    )
    db.commit()
    db.refresh(visit)
    return {"success": True, "message": "New visit schedule requested", "data": _serialize_visit(visit, db), "meta": None}
