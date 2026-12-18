import shutil
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import Property, PropertyImage, StorageRecord
from app.services.storage_service import (
    BUCKET_PROPERTY_IMAGES,
    commit_or_cleanup,
    delete_stored_object,
    detect_media_type,
    read_stored_bytes,
    resolve_public_url,
    upload_bytes,
    validate_image_bytes,
)

router = APIRouter()

UPLOAD_ROOT = Path(__file__).resolve().parents[3] / "uploads" / "property-images"
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def resolve_property_image_url(img: PropertyImage) -> str:
    if (img.image_url or "").startswith("/images/") or (img.storage_path or "").startswith("/images/"):
        return img.image_url
    if (img.storage_path or "").startswith("sb://"):
        resolved = resolve_public_url(img.storage_path, img.image_url)
        if resolved:
            return resolved
    return img.image_url or f"/api/v1/properties/{img.property_id}/images/{img.id}/file"


def serialize_property_images(db: Session, property_id: str) -> list[dict]:
    rows = db.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id == property_id)
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ).all()
    return [
        {
            "id": img.id,
            "url": resolve_property_image_url(img),
            "room": img.room_category,
            "order": img.display_order,
            "isCover": img.is_cover,
            "fileSize": img.file_size,
        }
        for img in rows
    ]


def cleanup_property_image_file(storage_path: str | None, db: Session, exclude_image_id: str | None = None) -> None:
    if not storage_path or storage_path.startswith("/images/"):
        return
    stmt = select(PropertyImage).where(PropertyImage.storage_path == storage_path)
    if exclude_image_id:
        stmt = stmt.where(PropertyImage.id != exclude_image_id)
    still_referenced = db.scalar(stmt)
    if still_referenced:
        return
    if storage_path.startswith("property-images/"):
        rel = storage_path.removeprefix("property-images/").lstrip("/")
        candidate = (UPLOAD_ROOT / rel).resolve()
        if candidate.is_file() and str(candidate).startswith(str(UPLOAD_ROOT.resolve())):
            candidate.unlink(missing_ok=True)
        return
    delete_stored_object(storage_path)


def cleanup_property_folder(property_id: str) -> None:
    folder = (UPLOAD_ROOT / property_id).resolve()
    if folder.is_dir() and str(folder).startswith(str(UPLOAD_ROOT.resolve())):
        shutil.rmtree(folder, ignore_errors=True)


class ImageReorderItem(BaseModel):
    id: str
    room_category: str | None = None
    is_cover: bool | None = None
    display_order: int | None = None


class ImageReorderRequest(BaseModel):
    items: list[ImageReorderItem]


class ImagePatchRequest(BaseModel):
    room_category: str | None = None
    is_cover: bool | None = None
    display_order: int | None = None


@router.post("/{property_id}/images")
async def upload(
    property_id: str,
    file: UploadFile = File(...),
    room_category: str = Form("Other"),
    is_cover: bool = Form(False),
    display_order: int | None = Form(None),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")

    content = await file.read(MAX_IMAGE_BYTES + 1)
    detected_mime, ext, _, _ = validate_image_bytes(
        content,
        file.content_type,
        allowed_mimes={"image/jpeg", "image/png", "image/webp"},
        max_bytes=MAX_IMAGE_BYTES,
    )

    stored = upload_bytes(
        logical_bucket=BUCKET_PROPERTY_IMAGES,
        scope_id=property_id,
        filename=file.filename or f"photo{ext}",
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=property_id,
    )
    storage_rel = stored.stored_ref
    image_url = stored.public_url or f"/uploads/{BUCKET_PROPERTY_IMAGES}/{stored.object_path}"

    existing = db.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id == property_id)
        .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
    ).all()

    should_be_cover = bool(is_cover) or len(existing) == 0
    if should_be_cover:
        for prev in existing:
            prev.is_cover = False

    order_value = display_order if (display_order is not None and display_order >= 0) else len(existing)
    clean_room = (room_category or "Other").strip()[:30] or "Other"

    image = PropertyImage(
        property_id=property_id,
        image_url=image_url,
        storage_path=storage_rel,
        room_category=clean_room,
        is_cover=should_be_cover,
        display_order=order_value,
        file_size=len(content),
    )
    db.add(image)
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(image)
    return {
        "success": True,
        "message": "Property image uploaded and saved",
        "data": {
            "id": image.id,
            "url": image.image_url,
            "room": image.room_category,
            "order": image.display_order,
            "isCover": image.is_cover,
            "fileSize": image.file_size,
        },
        "meta": None,
    }


@router.put("/{property_id}/images/reorder")
def reorder_images(
    property_id: str,
    data: ImageReorderRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")

    existing = db.scalars(
        select(PropertyImage).where(PropertyImage.property_id == property_id)
    ).all()
    by_id = {img.id: img for img in existing}
    if not existing:
        return {"success": True, "message": "No images to update", "data": [], "meta": None}

    cover_id = None
    for index, item in enumerate(data.items):
        img = by_id.get(item.id)
        if not img:
            continue
        img.display_order = item.display_order if (item.display_order is not None and item.display_order >= 0) else index
        if item.room_category:
            img.room_category = item.room_category.strip()[:30] or img.room_category
        if item.is_cover is True:
            cover_id = img.id

    if cover_id is not None:
        for img in existing:
            img.is_cover = img.id == cover_id
    elif not any(img.is_cover for img in existing):
        ordered_existing = sorted(existing, key=lambda x: (x.display_order, x.created_at))
        ordered_existing[0].is_cover = True

    db.commit()
    return {
        "success": True,
        "message": "Property images updated",
        "data": serialize_property_images(db, property_id),
        "meta": None,
    }


@router.patch("/{property_id}/images/{image_id}")
def update_image(
    property_id: str,
    image_id: str,
    data: ImagePatchRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")

    img = db.get(PropertyImage, image_id)
    if not img or img.property_id != property_id:
        raise HTTPException(404, "Property image not found")

    if data.room_category is not None:
        img.room_category = data.room_category.strip()[:30] or img.room_category
    if data.display_order is not None and data.display_order >= 0:
        img.display_order = data.display_order
    if data.is_cover is True:
        siblings = db.scalars(select(PropertyImage).where(PropertyImage.property_id == property_id)).all()
        for sibling in siblings:
            sibling.is_cover = sibling.id == img.id

    db.commit()
    db.refresh(img)
    return {
        "success": True,
        "message": "Property image updated",
        "data": serialize_property_images(db, property_id),
        "meta": None,
    }


@router.delete("/{property_id}/images/{image_id}")
def delete_image(
    property_id: str,
    image_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    p = db.get(Property, property_id)
    if not p:
        raise HTTPException(404, "Property not found")
    if p.owner_id != user.id and user.role != "ADMIN":
        raise HTTPException(403, "Not authorized")

    img = db.get(PropertyImage, image_id)
    if not img or img.property_id != property_id:
        raise HTTPException(404, "Property image not found")

    was_cover = bool(img.is_cover)
    storage_path = img.storage_path
    db.query(StorageRecord).filter(
        StorageRecord.property_id == property_id,
        StorageRecord.storage_path == storage_path,
    ).delete()
    db.delete(img)
    db.flush()

    if was_cover:
        next_img = db.scalar(
            select(PropertyImage)
            .where(PropertyImage.property_id == property_id)
            .order_by(PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
        )
        if next_img:
            next_img.is_cover = True

    db.commit()
    cleanup_property_image_file(storage_path, db, exclude_image_id=image_id)
    return {
        "success": True,
        "message": "Property image removed",
        "data": serialize_property_images(db, property_id),
        "meta": None,
    }


@router.get("/{property_id}/images/{image_id}/file")
def get_property_image_file(
    property_id: str,
    image_id: str,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    p = db.get(Property, property_id)
    img = db.get(PropertyImage, image_id)
    if not p or not img or img.property_id != property_id:
        raise HTTPException(404, "Property image not found")
    is_public = (p.approval_status or "").upper() in {"APPROVED", "PUBLISHED"} and (p.status or "").upper() != "DRAFT"
    if not is_public:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(403, "Not authorized")
        user = get_current_user(authorization=authorization, db=db)
        if user.role != "ADMIN" and p.owner_id != user.id:
            raise HTTPException(403, "Not authorized")
    raw = read_stored_bytes(img.storage_path)
    media = detect_media_type(img.storage_path, raw)
    cache_header = "public, max-age=3600" if is_public else "private, no-store"
    return Response(content=raw, media_type=media, headers={"Cache-Control": cache_header})
