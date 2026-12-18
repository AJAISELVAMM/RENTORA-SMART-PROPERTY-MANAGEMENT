from datetime import datetime, date as date_cls, time
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import Enquiry, Property, PropertyImage, Notification, User, PurchaseRequest
from app.schemas.enquiry import EnquiryCreate, EnquiryUpdate, VisitRespond, VisitSchedule

router = APIRouter()

def out(e, db: Session | None = None):
    data = {c.name: getattr(e, c.name) for c in e.__table__.columns}
    if db is not None:
        prop = db.get(Property, e.property_id)
        inquirer = db.get(User, e.user_id)
        cover = db.scalar(
            select(PropertyImage.image_url)
            .where(PropertyImage.property_id == e.property_id, PropertyImage.is_cover.is_(True))
            .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
        )
        if not cover:
            cover = db.scalar(
                select(PropertyImage.image_url)
                .where(PropertyImage.property_id == e.property_id)
                .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
            )
        data["property_summary"] = (
            {
                "id": prop.id,
                "title": prop.title,
                "purpose": prop.purpose,
                "city": prop.city,
                "state": prop.state,
                "locality": prop.locality,
                "monthly_rent": prop.monthly_rent,
                "selling_price": prop.selling_price,
                "cover_image": cover or "/images/apartment-2.jpg",
            }
            if prop
            else None
        )
        owner = db.get(User, prop.owner_id) if prop else None
        purchase_id = db.scalar(select(PurchaseRequest.id).where(PurchaseRequest.enquiry_id == e.id))
        data["purchase_id"] = purchase_id
        data["owner_summary"] = (
            {
                "id": owner.id,
                "name": owner.full_name,
                "email": owner.email,
                "phone": owner.phone,
            }
            if owner and (e.status in {"VISIT_ACCEPTED", "NEGOTIATION", "APPROVED"} or purchase_id)
            else None
        )
        data["user_summary"] = (
            {
                "id": inquirer.id,
                "name": inquirer.full_name,
                "email": inquirer.email,
                "phone": inquirer.phone,
            }
            if inquirer
            else None
        )
    return data

@router.post("")
def create(data: EnquiryCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, data.property_id)
    if not p or p.approval_status not in {"APPROVED", "PUBLISHED"} or p.status != "AVAILABLE":
        raise HTTPException(404, "Property not found or unavailable")
    prop_purpose = (p.purpose or "").upper()
    if prop_purpose == "BOTH":
        if user.role not in {"TENANT", "BUYER"}:
            raise HTTPException(422, "Only tenant or buyer accounts can enquire about listings")
        is_rental = user.role == "TENANT"
    else:
        is_rental = prop_purpose == "RENT"
    if is_rental and (user.role != "TENANT" or data.adult_count is None or data.child_count is None):
        raise HTTPException(422, "Rental enquiries require tenant member details")
    if not is_rental and (user.role != "BUYER" or prop_purpose not in {"SALE", "BOTH"}):
        raise HTTPException(422, "Buyer enquiries are only available for sale properties")
    if not is_rental and (data.adult_count is not None or data.child_count is not None):
        raise HTTPException(422, "Member details are only accepted for rental enquiries")
    total_members = (data.adult_count + data.child_count) if is_rental else None
    if is_rental and data.adult_count < 1:
        raise HTTPException(422, "At least one adult is required")
    if is_rental and p.maximum_occupancy is not None and total_members > p.maximum_occupancy:
        db.add(Notification(user_id=p.owner_id, title="Occupancy limit exceeded", message=f"A rental enquiry requested {total_members} members for {p.title}, above the configured limit of {p.maximum_occupancy}.", notification_type="ENQUIRY", reference_type="property", reference_id=p.id))
        db.commit()
        raise HTTPException(422, f"Requested occupancy ({total_members}) exceeds the maximum of {p.maximum_occupancy}")
    requested_visit = data.visit_date or data.preferred_visit_date
    if isinstance(requested_visit, date_cls) and not isinstance(requested_visit, datetime):
        requested_visit = datetime.combine(requested_visit, time(10, 0))
    e = Enquiry(
        property_id=p.id, user_id=user.id, message=data.message,
        visit_date=requested_visit,
        visit_status="PENDING" if requested_visit else None,
        requested_visit_date=requested_visit.date() if requested_visit else None,
        requested_visit_time=requested_visit.strftime("%I:%M %p") if requested_visit else None,
        adult_count=data.adult_count if is_rental else None,
        child_count=data.child_count if is_rental else None,
        total_members=total_members,
        occupancy_type=data.occupancy_type if is_rental else None,
        expected_move_in_date=data.expected_move_in_date if is_rental else None,
        additional_requirements=data.additional_requirements if is_rental else None,
    )
    db.add(e); db.flush()
    if requested_visit:
        notif_title = "New property visit request"
        notif_msg = f"{user.full_name} requested a visit on {requested_visit.strftime('%d %b %Y')} for {p.title}."
        ref_type = "visit"
    else:
        notif_title = "New property enquiry"
        notif_msg = f"{user.full_name} sent an enquiry for {p.title}."
        ref_type = "enquiry"
    db.add(Notification(user_id=p.owner_id, title=notif_title, message=notif_msg, notification_type="ENQUIRY", reference_type=ref_type, reference_id=e.id))
    db.commit(); db.refresh(e)
    return {"success": True, "message": "Visit request sent" if requested_visit else "Enquiry sent", "data": out(e, db), "meta": None}

@router.get("")
def list_enquiries(db: Session = Depends(get_db), user=Depends(get_current_user)):
    stmt = select(Enquiry)
    if user.role == "ADMIN": pass
    elif user.role == "OWNER":
        stmt = stmt.join(Property, Enquiry.property_id == Property.id).where(Property.owner_id == user.id)
    else: stmt = stmt.where(Enquiry.user_id == user.id)
    rows = db.scalars(stmt.order_by(Enquiry.created_at.desc())).all()
    return {"success": True, "message": "Enquiries", "data": [out(e, db) for e in rows], "meta": None}

@router.get("/{enquiry_id}")
def get_one(enquiry_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    e = db.get(Enquiry, enquiry_id)
    if not e: raise HTTPException(404, "Enquiry not found")
    p = db.get(Property, e.property_id)
    if user.role != "ADMIN" and e.user_id != user.id and p.owner_id != user.id: raise HTTPException(403, "Not authorized")
    return {"success": True, "message": "Enquiry", "data": out(e, db), "meta": None}

@router.put("/{enquiry_id}")
def update(enquiry_id: str, data: EnquiryUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    e = db.get(Enquiry, enquiry_id)
    p = db.get(Property, e.property_id) if e else None
    if not e or not p: raise HTTPException(404, "Enquiry not found")
    changes = data.model_dump(exclude_unset=True)
    if user.role == "TENANT" and e.user_id == user.id:
        member_fields = {"adult_count", "child_count", "occupancy_type", "expected_move_in_date", "additional_requirements"}
        if not changes or set(changes) - member_fields or p.purpose.upper() not in {"RENT", "BOTH"}:
            raise HTTPException(403, "Tenants may only update their rental occupancy details")
        adults = changes.get("adult_count", e.adult_count)
        children = changes.get("child_count", e.child_count)
        if adults is None or adults < 1 or children is None or children < 0:
            raise HTTPException(422, "At least one adult and a non-negative child count are required")
        total_members = adults + children
        if p.maximum_occupancy is not None and total_members > p.maximum_occupancy:
            db.add(Notification(user_id=p.owner_id, title="Occupancy limit exceeded", message=f"An enquiry update requests {total_members} members for {p.title}, above the configured limit of {p.maximum_occupancy}.", notification_type="ENQUIRY", reference_type="enquiry", reference_id=e.id))
            db.commit()
            raise HTTPException(422, f"Requested occupancy ({total_members}) exceeds the maximum of {p.maximum_occupancy}")
        for key, value in changes.items(): setattr(e, key, value)
        e.total_members = total_members
        db.add(Notification(user_id=p.owner_id, title="Rental occupancy details updated", message="A tenant updated member details in a rental enquiry.", notification_type="ENQUIRY", reference_type="enquiry", reference_id=e.id))
    elif user.role == "ADMIN" or (user.role == "OWNER" and p.owner_id == user.id):
        if "adult_count" in changes or "child_count" in changes or "occupancy_type" in changes or "expected_move_in_date" in changes or "additional_requirements" in changes:
            raise HTTPException(403, "Owners cannot edit tenant-submitted occupancy details")
        if changes.get("status") not in {None, "NEW", "CONTACTED", "VISIT_SCHEDULED", "VISIT_ACCEPTED", "NEGOTIATION", "APPROVED", "REJECTED", "REQUESTED_INFO", "CLOSED"}:
            raise HTTPException(422, "Invalid enquiry status")
        for k, v in changes.items(): setattr(e, k, v)
        if changes.get("status") in {"VISIT_SCHEDULED", "VISIT_ACCEPTED", "APPROVED", "REJECTED", "REQUESTED_INFO"}:
            titles = {
                "VISIT_SCHEDULED": "Property visit scheduled",
                "VISIT_ACCEPTED": "Property visit accepted",
                "APPROVED": "Enquiry approved",
                "REJECTED": "Visit / enquiry rejected",
                "REQUESTED_INFO": "More information requested",
            }
            messages = {
                "VISIT_SCHEDULED": f"The owner scheduled your property visit for {p.title}.",
                "VISIT_ACCEPTED": f"The owner accepted your visit request for {p.title}. You can now proceed to purchase.",
                "APPROVED": f"The property owner approved your enquiry for {p.title}.",
                "REJECTED": f"The property owner declined your request for {p.title}.",
                "REQUESTED_INFO": f"The owner requested more information regarding {p.title}.",
            }
            ref_type = "visit" if changes["status"] in {"VISIT_SCHEDULED", "VISIT_ACCEPTED"} or e.visit_date else "enquiry"
            db.add(Notification(user_id=e.user_id, title=titles[changes["status"]], message=messages[changes["status"]], notification_type="ENQUIRY", reference_type=ref_type, reference_id=e.id))
    else:
        raise HTTPException(403, "Not authorized")
    db.commit(); db.refresh(e)
    return {"success": True, "message": "Enquiry updated", "data": out(e, db), "meta": None}

@router.post("/{enquiry_id}/respond-visit")
def respond_visit(enquiry_id: str, data: VisitRespond, db: Session = Depends(get_db), user=Depends(get_current_user)):
    e = db.get(Enquiry, enquiry_id)
    p = db.get(Property, e.property_id) if e else None
    if not e or not p or (p.owner_id != user.id and user.role != "ADMIN"):
        raise HTTPException(403, "Not authorized")
    if data.visit_date:
        e.visit_date = data.visit_date
    if data.owner_notes is not None and data.owner_notes.strip():
        e.owner_notes = data.owner_notes.strip()
    if data.action == "accept":
        if e.visit_status == "RESCHEDULE_REQUESTED":
            raise HTTPException(409, "Cannot accept until buyer responds to the proposed reschedule")
        e.status = "VISIT_ACCEPTED"
        e.visit_status = "ACCEPTED"
        if e.visit_date:
            e.confirmed_visit_date = e.visit_date.date()
            e.confirmed_visit_time = e.confirmed_visit_time or e.requested_visit_time or e.visit_date.strftime("%I:%M %p")
        e.visit_responded_at = datetime.utcnow()
        title = "Property visit accepted"
        date_str = e.visit_date.strftime("%d %b %Y") if e.visit_date else "the requested date"
        msg = f"The owner accepted your visit to {p.title} on {date_str}."
    else:
        e.status = "REJECTED"
        e.visit_status = "REJECTED"
        if data.owner_notes and data.owner_notes.strip():
            e.rejection_reason = data.owner_notes.strip()
        e.visit_responded_at = datetime.utcnow()
        title = "Property visit declined"
        msg = f"The owner could not approve your visit request for {p.title}."
    db.add(Notification(user_id=e.user_id, title=title, message=msg, notification_type="ENQUIRY", reference_type="visit", reference_id=e.id))
    db.commit(); db.refresh(e)
    return {"success": True, "message": title, "data": out(e, db), "meta": None}

@router.post("/{enquiry_id}/schedule-visit")
def schedule(enquiry_id: str, data: VisitSchedule, db: Session = Depends(get_db), user=Depends(get_current_user)):
    e = db.get(Enquiry, enquiry_id); p = db.get(Property, e.property_id) if e else None
    if not e or not p or (p.owner_id != user.id and user.role != "ADMIN"): raise HTTPException(403, "Not authorized")
    e.visit_date, e.status = data.visit_date, "VISIT_SCHEDULED"
    db.add(Notification(
        user_id=e.user_id,
        title="Property visit scheduled",
        message=f"The owner scheduled your visit to {p.title} on {data.visit_date.strftime('%d %b %Y')}.",
        notification_type="ENQUIRY",
        reference_type="visit",
        reference_id=e.id,
    ))
    db.commit(); db.refresh(e)
    return {"success": True, "message": "Visit scheduled", "data": out(e, db), "meta": None}

@router.post("/{enquiry_id}/cancel")
def cancel(enquiry_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    e = db.get(Enquiry, enquiry_id)
    p = db.get(Property, e.property_id) if e else None
    if not e or (p.owner_id != user.id and e.user_id != user.id and user.role != "ADMIN"): raise HTTPException(403, "Not authorized")
    e.status = "CLOSED"; db.commit()
    return {"success": True, "message": "Enquiry cancelled", "data": out(e), "meta": None}
