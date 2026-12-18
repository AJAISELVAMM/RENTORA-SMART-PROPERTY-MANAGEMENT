from datetime import date
from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models.core import (
    AuditLog,
    Enquiry,
    Notification,
    OwnerIncomeRecord,
    Property,
    PropertyAmenity,
    PropertyImage,
    PropertyLocation,
    RentalContract,
    SaleAgreement,
    SaleStatusHistory,
    SaleTransaction,
    User,
)
from app.schemas.property import (
    EMPTY_LAND_CATEGORY,
    PropertyCreate,
    PropertyUpdate,
    convert_area_to_sqft,
    normalize_purpose,
)
from app.api.v1.property_images import cleanup_property_folder, resolve_property_image_url
from app.services.storage_service import delete_stored_object

router = APIRouter()

PUBLISHED_APPROVAL_STATUSES = ("APPROVED", "PUBLISHED")


def _resolve_optional_user(authorization: str | None, db: Session) -> User | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        return get_current_user(authorization=authorization, db=db)
    except HTTPException:
        return None


def _apply_purpose_visibility(stmt, *, requested_purpose: str | None, user: User | None):
    norm = normalize_purpose(requested_purpose) if requested_purpose and requested_purpose.lower() != "all" else None
    role = (user.role or "").upper() if user else ""
    if role == "BUYER":
        if norm == "RENT":
            return stmt.where(Property.id == "__none__"), "SALE"
        if norm == "BOTH":
            return stmt.where(Property.purpose == "BOTH"), "SALE"
        return stmt.where(Property.purpose.in_(("SALE", "BOTH"))), "SALE"
    if role == "TENANT":
        if norm == "SALE":
            return stmt.where(Property.id == "__none__"), "RENT"
        if norm == "BOTH":
            return stmt.where(Property.purpose == "BOTH"), "RENT"
        return stmt.where(Property.purpose.in_(("RENT", "BOTH"))), "RENT"
    if norm == "RENT":
        return stmt.where(Property.purpose.in_(("RENT", "BOTH"))), "RENT"
    if norm == "SALE":
        return stmt.where(Property.purpose.in_(("SALE", "BOTH"))), "SALE"
    if norm == "BOTH":
        return stmt.where(Property.purpose == "BOTH"), "BOTH"
    return stmt, None


def serialize_many(rows: list[Property], db: Session, include_private_location: bool = False) -> list[dict]:
    if not rows:
        return []
    private_location = {"owner_id", "address", "full_address", "pincode", "latitude", "longitude"}
    prop_ids = [p.id for p in rows]
    owner_ids = list({p.owner_id for p in rows if p.owner_id})

    images_by_prop: dict[str, list[dict]] = {pid: [] for pid in prop_ids}
    for img in db.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id.in_(prop_ids))
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ).all():
        images_by_prop.setdefault(img.property_id, []).append(
            {
                "id": img.id,
                "url": resolve_property_image_url(img),
                "room": img.room_category,
                "order": img.display_order,
                "isCover": img.is_cover,
            }
        )

    amenities_by_prop: dict[str, list[str]] = {pid: [] for pid in prop_ids}
    for prop_id, name in db.execute(
        select(PropertyAmenity.property_id, PropertyAmenity.name).where(PropertyAmenity.property_id.in_(prop_ids))
    ).all():
        amenities_by_prop.setdefault(prop_id, []).append(name)

    locations_by_prop = {
        loc.property_id: loc
        for loc in db.scalars(select(PropertyLocation).where(PropertyLocation.property_id.in_(prop_ids))).all()
    }
    owners_by_id = {
        u.id: u for u in db.scalars(select(User).where(User.id.in_(owner_ids))).all()
    } if owner_ids else {}

    enquiries_by_prop = dict(
        db.execute(
            select(Enquiry.property_id, func.count(Enquiry.id))
            .where(Enquiry.property_id.in_(prop_ids))
            .group_by(Enquiry.property_id)
        ).all()
    )

    tenants_by_prop: dict[str, dict] = {}
    if include_private_location:
        contracts = db.scalars(
            select(RentalContract).where(
                RentalContract.property_id.in_(prop_ids),
                RentalContract.contract_status == "ACTIVE",
            )
        ).all()
        tenant_ids = list({c.tenant_id for c in contracts if c.tenant_id})
        tenants_by_id = (
            {u.id: u for u in db.scalars(select(User).where(User.id.in_(tenant_ids))).all()} if tenant_ids else {}
        )
        for c in contracts:
            t = tenants_by_id.get(c.tenant_id)
            if t:
                tenants_by_prop[c.property_id] = {
                    "id": t.id,
                    "name": t.full_name,
                    "phone": t.phone,
                    "email": t.email,
                }

    results = []
    for p in rows:
        payload = {
            c.name: getattr(p, c.name)
            for c in p.__table__.columns
            if include_private_location or c.name not in private_location
        }
        payload["images"] = images_by_prop.get(p.id, [])
        payload["amenities"] = amenities_by_prop.get(p.id, [])
        loc = locations_by_prop.get(p.id)
        lat = loc.latitude if loc else p.latitude
        lng = loc.longitude if loc else p.longitude
        if include_private_location:
            payload["landmark"] = loc.landmark if loc else None
            if p.id in tenants_by_prop:
                payload["tenant_summary"] = tenants_by_prop[p.id]
        else:
            payload["approx_location"] = {
                "city": p.city,
                "state": p.state,
                "locality": p.locality,
                "landmark": loc.landmark if loc else None,
                "nearby_main_road": p.nearby_main_road,
                "lat": round(float(lat), 2) if lat is not None else None,
                "lng": round(float(lng), 2) if lng is not None else None,
            }
        owner = owners_by_id.get(p.owner_id)
        if owner:
            payload["owner_summary"] = {
                "name": owner.full_name,
                "verified": owner.is_verified,
                "memberSince": owner.created_at.date().isoformat() if owner.created_at else None,
            }
        payload["enquiries_count"] = enquiries_by_prop.get(p.id, 0)
        results.append(payload)
    return results


def serialize(p: Property, include_private_location: bool = False, db: Session | None = None):
    if db is not None:
        return serialize_many([p], db, include_private_location=include_private_location)[0]
    private_location = {"owner_id", "address", "full_address", "pincode", "latitude", "longitude"}
    return {
        c.name: getattr(p, c.name)
        for c in p.__table__.columns
        if include_private_location or c.name not in private_location
    }


@router.post("")
def create_property(data: PropertyCreate, db: Session = Depends(get_db), user=Depends(require_role("OWNER", "ADMIN"))):
    purpose = normalize_purpose(data.purpose)
    if purpose not in {"RENT", "SALE", "BOTH"}:
        raise HTTPException(422, "purpose must be RENT, SALE, or BOTH")
    values = data.model_dump(exclude_none=True)
    amenities = values.pop("amenities", None)
    landmark = values.pop("landmark", None)
    intent = (values.pop("intent", None) or "").lower()
    values.pop("status", None)
    values["purpose"] = purpose
    if values.get("category") == EMPTY_LAND_CATEGORY:
        values["bedrooms"] = 0
        values["bathrooms"] = 0
        values["parking"] = False
        values.pop("furnishing", None)
        values.pop("floor_number", None)
        values.pop("total_floors", None)
        if values.get("land_type") and not values.get("property_type"):
            values["property_type"] = f"{values['land_type']} Plot"
        if values.get("land_area") is not None and values.get("area_unit"):
            values["area_sqft"] = convert_area_to_sqft(values["land_area"], values["area_unit"])
    if intent == "draft":
        values["approval_status"] = "DRAFT"
        values["status"] = "DRAFT"
    elif intent == "publish":
        values["approval_status"] = "APPROVED"
        values["status"] = "AVAILABLE"
    p = Property(owner_id=user.id, **values)
    db.add(p)
    db.flush()
    if amenities:
        seen = set()
        for item in amenities:
            cleaned = str(item).strip()
            if cleaned and cleaned not in seen:
                seen.add(cleaned)
                db.add(PropertyAmenity(property_id=p.id, name=cleaned[:100]))
    if p.latitude is not None and p.longitude is not None:
        db.add(
            PropertyLocation(
                property_id=p.id,
                latitude=p.latitude,
                longitude=p.longitude,
                address=p.address,
                city=p.city,
                state=p.state,
                pincode=p.pincode,
                landmark=landmark,
            )
        )
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_CREATED", entity_type="property", entity_id=p.id))
    db.commit()
    db.refresh(p)
    return {
        "success": True,
        "message": (
            "Draft saved successfully."
            if intent == "draft"
            else "Property published and now visible to matching users."
            if intent == "publish"
            else "Property created successfully"
        ),
        "data": serialize(p, include_private_location=True, db=db),
        "meta": None,
    }


@router.get("")
def list_properties(
    db: Session = Depends(get_db),
    authorization: str | None = Header(default=None),
    purpose: str | None = None,
    city: str | None = None,
    district: str | None = None,
    locality: str | None = None,
    location_query: str | None = None,
    category: str | None = None,
    property_type: str | None = None,
    land_type: str | None = None,
    search: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    min_area: float | None = None,
    bedrooms: int | None = None,
    min_bedrooms: int | None = None,
    furnishing: str | None = None,
    available_from: date | None = None,
    sort: str = "created_at",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    current_user = _resolve_optional_user(authorization, db)
    stmt = select(Property).where(
        Property.approval_status.in_(PUBLISHED_APPROVAL_STATUSES),
        Property.status == "AVAILABLE",
    )
    stmt, price_mode = _apply_purpose_visibility(stmt, requested_purpose=purpose, user=current_user)
    if city:
        city_term = f"%{city.strip()}%"
        stmt = stmt.where(
            or_(
                Property.city.ilike(city_term),
                Property.locality.ilike(city_term),
                Property.address.ilike(city_term),
                Property.district.ilike(city_term),
            )
        )
    if district:
        stmt = stmt.where(Property.district.ilike(f"%{district.strip()}%"))
    if locality:
        stmt = stmt.where(Property.locality.ilike(f"%{locality.strip()}%"))
    if location_query:
        loc_term = f"%{location_query.strip()}%"
        loc_exists = select(PropertyLocation.property_id).where(
            PropertyLocation.property_id == Property.id,
            or_(
                PropertyLocation.landmark.ilike(loc_term),
                PropertyLocation.address.ilike(loc_term),
                PropertyLocation.city.ilike(loc_term),
                PropertyLocation.pincode.ilike(loc_term),
            ),
        ).exists()
        stmt = stmt.where(
            or_(
                Property.locality.ilike(loc_term),
                Property.city.ilike(loc_term),
                Property.district.ilike(loc_term),
                Property.address.ilike(loc_term),
                Property.pincode.ilike(loc_term),
                Property.nearby_main_road.ilike(loc_term),
                loc_exists,
            )
        )
    if category:
        stmt = stmt.where(Property.category.ilike(category.strip()))
    if property_type:
        stmt = stmt.where(Property.property_type.ilike(property_type.strip()))
    if land_type:
        stmt = stmt.where(Property.land_type.ilike(land_type.strip()))
    if bedrooms is not None:
        stmt = stmt.where(Property.bedrooms == bedrooms)
    if min_bedrooms is not None:
        stmt = stmt.where(Property.bedrooms >= min_bedrooms)
    if furnishing:
        stmt = stmt.where(Property.furnishing.ilike(furnishing.strip()))
    if min_area is not None:
        stmt = stmt.where(Property.area_sqft >= min_area)
    if available_from is not None:
        stmt = stmt.where(or_(Property.availability_date.is_(None), Property.availability_date <= available_from))
    if search:
        term = f"%{search.strip()}%"
        loc_match = select(PropertyLocation.property_id).where(
            PropertyLocation.property_id == Property.id,
            or_(
                PropertyLocation.landmark.ilike(term),
                PropertyLocation.address.ilike(term),
                PropertyLocation.city.ilike(term),
                PropertyLocation.pincode.ilike(term),
            ),
        ).exists()
        stmt = stmt.where(
            or_(
                Property.title.ilike(term),
                Property.description.ilike(term),
                Property.address.ilike(term),
                Property.full_address.ilike(term),
                Property.locality.ilike(term),
                Property.city.ilike(term),
                Property.district.ilike(term),
                Property.state.ilike(term),
                Property.pincode.ilike(term),
                Property.property_type.ilike(term),
                Property.land_type.ilike(term),
                Property.nearby_main_road.ilike(term),
                Property.survey_number.ilike(term),
                loc_match,
            )
        )
    if price_mode == "RENT":
        effective_price = func.coalesce(Property.monthly_rent, 0)
    elif price_mode == "SALE":
        effective_price = func.coalesce(Property.selling_price, 0)
    else:
        effective_price = case(
            (Property.purpose == "RENT", func.coalesce(Property.monthly_rent, 0)),
            else_=func.coalesce(Property.selling_price, 0),
        )
    if min_price is not None:
        stmt = stmt.where(effective_price >= min_price)
    if max_price is not None:
        stmt = stmt.where(effective_price <= max_price)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    if sort == "price_low":
        stmt = stmt.order_by(effective_price.asc())
    elif sort == "price_high":
        stmt = stmt.order_by(effective_price.desc())
    elif sort == "area":
        stmt = stmt.order_by(Property.area_sqft.desc())
    elif sort == "title":
        stmt = stmt.order_by(Property.title.asc())
    else:
        stmt = stmt.order_by(Property.created_at.desc())
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "success": True,
        "message": "Properties",
        "data": serialize_many(rows, db),
        "meta": {"page": page, "page_size": page_size, "total": total},
    }


@router.get("/featured")
def featured(db: Session = Depends(get_db), authorization: str | None = Header(default=None)):
    current_user = _resolve_optional_user(authorization, db)
    stmt = select(Property).where(
        Property.approval_status.in_(PUBLISHED_APPROVAL_STATUSES),
        Property.status == "AVAILABLE",
    )
    stmt, _ = _apply_purpose_visibility(stmt, requested_purpose=None, user=current_user)
    rows = db.scalars(stmt.limit(10)).all()
    return {"success": True, "message": "Featured properties", "data": serialize_many(rows, db), "meta": None}


@router.get("/search")
def search(q: str = "", purpose: str | None = None, db: Session = Depends(get_db), authorization: str | None = Header(default=None)):
    current_user = _resolve_optional_user(authorization, db)
    stmt = select(Property).where(
        Property.approval_status.in_(PUBLISHED_APPROVAL_STATUSES),
        Property.status == "AVAILABLE",
    )
    stmt, _ = _apply_purpose_visibility(stmt, requested_purpose=purpose, user=current_user)
    if q:
        stmt = stmt.where(
            or_(
                Property.title.ilike(f"%{q}%"),
                Property.city.ilike(f"%{q}%"),
                Property.locality.ilike(f"%{q}%"),
                Property.district.ilike(f"%{q}%"),
                Property.land_type.ilike(f"%{q}%"),
                Property.survey_number.ilike(f"%{q}%"),
            )
        )
    rows = db.scalars(stmt.limit(50)).all()
    return {"success": True, "message": "Search results", "data": serialize_many(rows, db), "meta": None}


@router.get("/my-properties")
def my_properties(db: Session = Depends(get_db), user=Depends(require_role("OWNER", "ADMIN"))):
    rows = db.scalars(
        select(Property).where(Property.owner_id == user.id).order_by(Property.created_at.desc())
    ).all()
    return {
        "success": True,
        "message": "My properties",
        "data": serialize_many(rows, db, include_private_location=True),
        "meta": None,
    }


@router.get("/{property_id}")
def get_property(property_id: str, db: Session = Depends(get_db), authorization: str | None = Header(default=None)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")

    is_owner_or_admin = False
    is_active_tenant = False
    user = _resolve_optional_user(authorization, db)
    if user:
        is_owner_or_admin = user.role == "ADMIN" or user.id == p.owner_id
        if user.role == "TENANT":
            active_contract = db.scalar(
                select(RentalContract).where(
                    RentalContract.property_id == p.id,
                    RentalContract.tenant_id == user.id,
                    RentalContract.contract_status == "ACTIVE",
                )
            )
            is_active_tenant = active_contract is not None

    if not is_owner_or_admin:
        if p.approval_status not in PUBLISHED_APPROVAL_STATUSES or p.status not in {"AVAILABLE", "OCCUPIED", "RENTED", "SOLD"}:
            raise HTTPException(404, "Property not found")
        if user and user.role == "BUYER" and (p.purpose or "").upper() == "RENT":
            raise HTTPException(404, "Property not found")
        if user and user.role == "TENANT" and not is_active_tenant and (p.purpose or "").upper() == "SALE":
            raise HTTPException(404, "Property not found")

    return {
        "success": True,
        "message": "Property",
        "data": serialize(p, include_private_location=(is_owner_or_admin or is_active_tenant), db=db),
        "meta": None,
    }


@router.put("/{property_id}")
def update_property(property_id: str, data: PropertyUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    raw = data.model_dump(exclude_unset=True)
    amenities = raw.pop("amenities", None)
    landmark = raw.pop("landmark", None)
    intent = (raw.pop("intent", None) or "").lower()
    requested_status = raw.pop("status", None)

    nullable_fields = {
        "description",
        "furnishing",
        "floor_number",
        "total_floors",
        "monthly_rent",
        "security_deposit",
        "selling_price",
        "maintenance_charge",
        "address",
        "full_address",
        "locality",
        "city",
        "district",
        "state",
        "country",
        "pincode",
        "latitude",
        "longitude",
        "availability_date",
        "maximum_occupancy",
        "land_type",
        "land_area",
        "area_unit",
        "land_length",
        "land_width",
        "facing",
        "corner_plot",
        "road_access",
        "road_width",
        "road_type",
        "nearby_main_road",
        "water_availability",
        "electricity_availability",
        "drainage_availability",
        "boundary_wall",
        "fencing",
        "street_lights",
        "patta_available",
        "dtcp_approval",
        "cmda_approval",
        "ec_available",
        "ownership_type",
        "legal_dispute",
        "document_availability",
        "survey_number",
        "sub_division_number",
        "layout_approval_number",
        "soil_type",
        "irrigation_availability",
        "borewell_available",
        "open_well_available",
        "water_source",
        "agricultural_access_road",
        "electricity_connection",
    }
    for k, v in raw.items():
        if k == "maximum_occupancy":
            p.maximum_occupancy = v
        elif k == "purpose" and v is not None:
            p.purpose = normalize_purpose(v) or p.purpose
        elif k in nullable_fields or v is not None:
            setattr(p, k, v)

    if p.category == EMPTY_LAND_CATEGORY:
        if p.land_type and (not p.property_type or p.property_type == "Apartment" or "land_type" in raw):
            p.property_type = f"{p.land_type} Plot"
        if p.land_area is not None and p.area_unit:
            p.area_sqft = convert_area_to_sqft(p.land_area, p.area_unit)
        is_draft = intent == "draft" or (intent == "" and p.approval_status == "DRAFT")
        if not is_draft:
            if not p.land_type:
                raise HTTPException(422, "Land type is mandatory for Empty Land / Plot")
            if p.land_area is None or p.land_area <= 0:
                raise HTTPException(422, "Total land area must be greater than zero")
            if not p.area_unit:
                raise HTTPException(422, "Area unit is mandatory for Empty Land / Plot")
            if (p.purpose or "").upper() in {"SALE", "BOTH"} and (p.selling_price is None or p.selling_price <= 0):
                raise HTTPException(422, "Expected sale price must be greater than zero")
            if not p.address or not p.city or not p.state or not p.pincode:
                raise HTTPException(422, "Address, City / Town, State, and 6-digit PIN code are required")

    if intent == "draft":
        p.approval_status = "DRAFT"
        p.status = "DRAFT"
    elif intent == "publish":
        if p.approval_status == "REJECTED" and user.role != "ADMIN":
            p.approval_status = "PENDING"
            if p.status in {"DRAFT", "REJECTED", "PENDING_APPROVAL"}:
                p.status = "AVAILABLE"
        else:
            p.approval_status = "APPROVED"
            if p.status in {"DRAFT", "REJECTED", "PENDING_APPROVAL", "WITHDRAWN"}:
                p.status = "AVAILABLE"
    elif intent == "submit" and p.approval_status in {"DRAFT", "REJECTED"}:
        p.approval_status = "PENDING"
        if p.status in {"DRAFT", "REJECTED"}:
            p.status = "AVAILABLE"

    if requested_status is not None:
        normalized_status = str(requested_status).upper()
        if normalized_status == "SOLD":
            raise HTTPException(422, "Use the confirm sale workflow to mark a property as SOLD")
        if normalized_status in {"AVAILABLE", "OCCUPIED", "RENTED", "RESERVED", "WITHDRAWN", "DRAFT", "PENDING_APPROVAL"} and p.status != "SOLD":
            p.status = normalized_status
            if normalized_status == "PENDING_APPROVAL" and user.role != "ADMIN":
                p.approval_status = "PENDING"
            elif normalized_status == "DRAFT":
                p.approval_status = "DRAFT"

    if amenities is not None:
        db.query(PropertyAmenity).filter(PropertyAmenity.property_id == p.id).delete()
        seen = set()
        for item in amenities:
            cleaned = str(item).strip()
            if cleaned and cleaned not in seen:
                seen.add(cleaned)
                db.add(PropertyAmenity(property_id=p.id, name=cleaned[:100]))

    if p.latitude is not None and p.longitude is not None:
        loc = db.scalar(select(PropertyLocation).where(PropertyLocation.property_id == p.id))
        if loc:
            loc.latitude = p.latitude
            loc.longitude = p.longitude
            loc.address = p.address
            loc.city = p.city
            loc.state = p.state
            loc.pincode = p.pincode
            if landmark is not None:
                loc.landmark = landmark
        else:
            db.add(
                PropertyLocation(
                    property_id=p.id,
                    latitude=p.latitude,
                    longitude=p.longitude,
                    address=p.address,
                    city=p.city,
                    state=p.state,
                    pincode=p.pincode,
                    landmark=landmark,
                )
            )

    db.commit()
    db.refresh(p)
    return {
        "success": True,
        "message": "Property updated",
        "data": serialize(p, include_private_location=True, db=db),
        "meta": None,
    }


@router.delete("/{property_id}")
def delete_property(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    image_paths = [
        img.storage_path
        for img in db.scalars(select(PropertyImage).where(PropertyImage.property_id == property_id)).all()
        if img.storage_path
    ]
    db.delete(p)
    db.commit()
    for sp in image_paths:
        if not sp.startswith("/images/"):
            delete_stored_object(sp)
    cleanup_property_folder(property_id)
    return {"success": True, "message": "Property deleted", "data": None, "meta": None}


@router.post("/{property_id}/submit-for-approval")
def submit(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p or (p.owner_id != user.id and user.role != "ADMIN"):
        raise HTTPException(404, "Property not found or unauthorized")
    p.approval_status = "PENDING"
    if p.status in {"DRAFT", "REJECTED"}:
        p.status = "AVAILABLE"
    db.commit()
    return {"success": True, "message": "Submitted for approval", "data": {"approval_status": p.approval_status}, "meta": None}


@router.post("/{property_id}/publish")
def publish_property(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    if p.status == "SOLD":
        raise HTTPException(409, "Sold properties cannot be republished")
    if p.approval_status == "REJECTED" and user.role != "ADMIN":
        raise HTTPException(403, "Rejected listings must be updated and resubmitted for Admin approval")
    p.approval_status = "APPROVED"
    p.status = "AVAILABLE"
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_PUBLISHED", entity_type="property", entity_id=p.id))
    db.commit()
    db.refresh(p)
    return {"success": True, "message": "Property published", "data": serialize(p, include_private_location=True, db=db), "meta": None}


@router.post("/{property_id}/withdraw")
def withdraw_property(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    if p.status == "SOLD":
        raise HTTPException(409, "Sold properties cannot be withdrawn")
    p.status = "WITHDRAWN"
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_WITHDRAWN", entity_type="property", entity_id=p.id))
    db.commit()
    db.refresh(p)
    return {"success": True, "message": "Property withdrawn from public search", "data": serialize(p, include_private_location=True, db=db), "meta": None}


@router.post("/{property_id}/mark-rented")
def mark_rented(property_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")
    if (p.purpose or "").upper() not in {"RENT", "BOTH"}:
        raise HTTPException(422, "Only rental listings can be marked as rented")
    p.status = "RENTED"
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_MARKED_RENTED", entity_type="property", entity_id=p.id))
    db.commit()
    db.refresh(p)
    return {"success": True, "message": "Property marked as RENTED", "data": serialize(p, include_private_location=True, db=db), "meta": None}


@router.post("/{property_id}/approve")
def approve(property_id: str, db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    p.approval_status = "APPROVED"
    if p.status in {"DRAFT", "REJECTED", "PENDING_APPROVAL"}:
        p.status = "AVAILABLE"
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_APPROVED", entity_type="property", entity_id=p.id))
    db.add(
        Notification(
            user_id=p.owner_id,
            title="Property approved",
            message=f"'{p.title}' has been approved and is now visible in public property search.",
            notification_type="SYSTEM",
            reference_type="property",
            reference_id=p.id,
        )
    )
    db.commit()
    db.refresh(p)
    return {"success": True, "message": "Property approved and published", "data": serialize(p, include_private_location=True, db=db), "meta": None}


@router.post("/{property_id}/reject")
def reject(property_id: str, reason: str = "", db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    p.approval_status = "REJECTED"
    p.status = "REJECTED"
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_REJECTED", entity_type="property", entity_id=p.id, details=reason))
    db.add(
        Notification(
            user_id=p.owner_id,
            title="Property requires changes",
            message=reason.strip() or f"'{p.title}' was returned by review.",
            notification_type="SYSTEM",
            reference_type="property",
            reference_id=p.id,
        )
    )
    db.commit()
    db.refresh(p)
    return {"success": True, "message": "Property rejected", "data": serialize(p, include_private_location=True, db=db), "meta": None}


class MarkSoldRequest(BaseModel):
    buyer_id: str | None = None
    agreed_sale_price: float | None = None
    notes: str | None = None


@router.post("/{property_id}/mark-sold")
def mark_sold(
    property_id: str,
    data: MarkSoldRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    if not p or (p.owner_id != user.id and user.role != "ADMIN"):
        raise HTTPException(403, "Not authorized")
    if p.status == "SOLD":
        raise HTTPException(409, "Property is already sold")
    if (p.purpose or "").upper() not in {"SALE", "BOTH"}:
        raise HTTPException(422, "Only sale listings can be marked as sold")

    buyer_id = data.buyer_id if data else None
    agreed_price = (
        data.agreed_sale_price
        if (data and data.agreed_sale_price is not None)
        else float(p.selling_price or 0)
    )

    if not buyer_id:
        signed_sa = db.scalar(
            select(SaleAgreement)
            .where(SaleAgreement.property_id == p.id)
            .order_by(SaleAgreement.created_at.desc())
        )
        if signed_sa:
            buyer_id = signed_sa.buyer_id
        else:
            buyer_enq = db.scalar(
                select(Enquiry)
                .where(Enquiry.property_id == p.id)
                .order_by(Enquiry.created_at.desc())
            )
            if buyer_enq:
                buyer_id = buyer_enq.user_id

    p.status = "SOLD"
    sale_tx = db.scalar(select(SaleTransaction).where(SaleTransaction.property_id == p.id))
    if sale_tx:
        prev_status = sale_tx.transaction_status
        sale_tx.transaction_status = "COMPLETED"
        sale_tx.registration_status = "COMPLETED"
        sale_tx.handover_date = sale_tx.handover_date or date.today()
        if agreed_price > 0:
            sale_tx.agreed_sale_price = agreed_price
        db.add(
            SaleStatusHistory(
                sale_transaction_id=sale_tx.id,
                actor_id=user.id,
                previous_status=prev_status,
                new_status="COMPLETED",
            )
        )
    elif buyer_id:
        sale_tx = SaleTransaction(
            property_id=p.id,
            seller_id=p.owner_id,
            buyer_id=buyer_id,
            agreed_sale_price=max(agreed_price, 0),
            advance_amount=max(agreed_price, 0),
            balance_amount=0,
            handover_date=date.today(),
            transaction_status="COMPLETED",
            registration_status="COMPLETED",
        )
        db.add(sale_tx)
        db.flush()
        db.add(
            SaleStatusHistory(
                sale_transaction_id=sale_tx.id,
                actor_id=user.id,
                previous_status="DRAFT",
                new_status="COMPLETED",
            )
        )

    if agreed_price > 0:
        db.add(
            OwnerIncomeRecord(
                owner_id=p.owner_id,
                property_id=p.id,
                amount=agreed_price,
                transaction_date=date.today(),
            )
        )

    db.add(
        Notification(
            user_id=p.owner_id,
            title="Property marked as SOLD",
            message=f"{p.title} has been permanently marked as SOLD and removed from public search.",
            notification_type="GENERAL",
            reference_type="property",
            reference_id=p.id,
        )
    )
    if buyer_id and buyer_id != p.owner_id:
        db.add(
            Notification(
                user_id=buyer_id,
                title="Property sale completed",
                message=f"The sale of {p.title} has been finalized and the listing is now SOLD.",
                notification_type="GENERAL",
                reference_type="property",
                reference_id=p.id,
            )
        )
    db.add(AuditLog(actor_id=user.id, action="PROPERTY_MARKED_SOLD", entity_type="property", entity_id=p.id))
    db.commit()
    db.refresh(p)
    return {
        "success": True,
        "message": "Property marked as SOLD",
        "data": serialize(p, include_private_location=True, db=db),
        "meta": {"sale_transaction_id": sale_tx.id if sale_tx else None},
    }
