import asyncio
import httpx
import math
import time
from collections import OrderedDict
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.config import get_settings
from app.models.core import Property, PropertyLocation
from app.schemas.location import LocationUpdate

router = APIRouter()

_NOMINATIM_LOCK = asyncio.Lock()
_NOMINATIM_CACHE = OrderedDict()
_NOMINATIM_CACHE_TTL = 24 * 60 * 60
_NOMINATIM_CACHE_LIMIT = 256
_NOMINATIM_LAST_REQUEST = 0.0


async def _request_nominatim(endpoint: str, params: dict):
    global _NOMINATIM_LAST_REQUEST
    cache_key = (endpoint, tuple(sorted(params.items())))
    now = time.monotonic()
    cached = _NOMINATIM_CACHE.get(cache_key)
    if cached and now - cached[0] < _NOMINATIM_CACHE_TTL:
        _NOMINATIM_CACHE.move_to_end(cache_key)
        return cached[1]

    async with _NOMINATIM_LOCK:
        now = time.monotonic()
        cached = _NOMINATIM_CACHE.get(cache_key)
        if cached and now - cached[0] < _NOMINATIM_CACHE_TTL:
            _NOMINATIM_CACHE.move_to_end(cache_key)
            return cached[1]

        wait = 1 - (now - _NOMINATIM_LAST_REQUEST)
        if wait > 0:
            await asyncio.sleep(wait)

        _NOMINATIM_LAST_REQUEST = time.monotonic()
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(
                    f"https://nominatim.openstreetmap.org/{endpoint}",
                    params=params,
                    headers={
                        "User-Agent": get_settings().geocoding_user_agent,
                        "Accept": "application/json",
                        "Accept-Language": "en-IN",
                    },
                )
                response.raise_for_status()
                result = response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise HTTPException(status_code=502, detail="OpenStreetMap location service is temporarily unavailable.") from error

        _NOMINATIM_CACHE[cache_key] = (time.monotonic(), result)
        _NOMINATIM_CACHE.move_to_end(cache_key)
        while len(_NOMINATIM_CACHE) > _NOMINATIM_CACHE_LIMIT:
            _NOMINATIM_CACHE.popitem(last=False)
        return result


@router.get("/geocode")
@router.post("/geocode")
async def geocode(q: str = Query(min_length=3, max_length=200)):
    query = " ".join(q.split())
    if len(query) < 3:
        raise HTTPException(status_code=422, detail="Enter at least 3 characters to search.")
    results = await _request_nominatim(
        "search",
        {
            "q": query,
            "format": "jsonv2",
            "addressdetails": "1",
            "limit": "5",
            "countrycodes": "in",
        },
    )
    return {"success": True, "message": "Geocoding results", "data": results, "meta": None}


@router.get("/reverse-geocode")
@router.post("/reverse-geocode")
async def reverse_geocode(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
):
    result = await _request_nominatim(
        "reverse",
        {"lat": str(lat), "lon": str(lon), "format": "jsonv2", "addressdetails": "1"},
    )
    return {"success": True, "message": "Reverse geocoding result", "data": result, "meta": None}

@router.get("/property/{property_id}")
def get_location(property_id: str, db: Session = Depends(get_db), authorization: str | None = Header(default=None)):
    p = db.get(Property, property_id)
    if not p or p.approval_status not in {"APPROVED", "PUBLISHED"}: raise HTTPException(404, "Approved property not found")
    loc = db.scalar(select(PropertyLocation).where(PropertyLocation.property_id == property_id))
    latitude = loc.latitude if loc else p.latitude
    longitude = loc.longitude if loc else p.longitude
    is_owner = False
    if authorization:
        user = get_current_user(authorization=authorization, db=db)
        is_owner = user.role == "ADMIN" or user.id == p.owner_id
    location = None
    if latitude is not None and longitude is not None:
        location = {"latitude": float(latitude), "longitude": float(longitude)}
        if not is_owner:
            location["latitude"] = round(location["latitude"], 2)
            location["longitude"] = round(location["longitude"], 2)
        if loc and is_owner:
            location.update({
                "address": loc.address,
                "city": loc.city,
                "state": loc.state,
                "pincode": loc.pincode,
                "landmark": loc.landmark,
                "location_accuracy": loc.location_accuracy,
            })
        else:
            location.update({"city": p.city, "state": p.state})
    return {"success": True, "message": "Property location", "data": location, "meta": None}

@router.put("/property/{property_id}")
def update_location(property_id: str, data: LocationUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = db.get(Property, property_id)
    if not p or (p.owner_id != user.id and user.role != "ADMIN"): raise HTTPException(403, "Not authorized")
    loc = db.scalar(select(PropertyLocation).where(PropertyLocation.property_id == property_id))
    if not loc:
        loc = PropertyLocation(property_id=property_id); db.add(loc)
    for k, v in data.model_dump().items(): setattr(loc, k, v)
    p.latitude, p.longitude = data.latitude, data.longitude
    db.commit()
    return {"success": True, "message": "Location saved", "data": data.model_dump(), "meta": None}

@router.get("/nearby")
def nearby(lat: float, lon: float, radius_km: float = 10, db: Session = Depends(get_db)):
    if not -90 <= lat <= 90 or not -180 <= lon <= 180: raise HTTPException(422, "Invalid coordinates")
    if not 0 < radius_km <= 500: raise HTTPException(422, "Radius must be between 0 and 500 km")
    rows = db.scalars(select(Property).where(Property.approval_status.in_(("APPROVED", "PUBLISHED")), Property.status == "AVAILABLE",
                                              Property.latitude.is_not(None), Property.longitude.is_not(None))).all()
    result = []
    for p in rows:
        dlat = math.radians(float(p.latitude) - lat)
        dlon = math.radians(float(p.longitude) - lon)
        a = math.sin(dlat/2)**2 + math.cos(math.radians(lat))*math.cos(math.radians(float(p.latitude)))*math.sin(dlon/2)**2
        distance = 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
        if distance <= radius_km:
            result.append({"property_id": p.id, "title": p.title, "distance_km": round(distance, 2)})
    return {"success": True, "message": "Nearby properties", "data": result, "meta": None}
