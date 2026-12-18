from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.v1.auth import build_user_out
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import StorageRecord, User, UserProfile
from app.services.storage_service import (
    BUCKET_PROFILE_IMAGES,
    commit_or_cleanup,
    delete_stored_object,
    upload_bytes,
    validate_image_bytes,
)

router = APIRouter()

UPLOAD_ROOT = Path(__file__).resolve().parents[3] / "uploads" / "avatars"
MAX_AVATAR_BYTES = 5 * 1024 * 1024


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str | None = None
    address: str | None = Field(default=None, max_length=500)
    city: str | None = Field(default=None, max_length=120)
    landmark: str | None = Field(default=None, max_length=255)
    bio: str | None = Field(default=None, max_length=500)


def _get_or_create_profile(db: Session, user_id: str) -> UserProfile:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    if not profile:
        profile = UserProfile(user_id=user_id)
        db.add(profile)
        db.flush()
    return profile


@router.get("/me")
def my_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"success": True, "message": "Profile", "data": build_user_out(user, db), "meta": None}


@router.put("/me")
def update_my_profile(
    data: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if data.full_name is not None:
        cleaned_name = data.full_name.strip()
        if len(cleaned_name) < 2:
            raise HTTPException(422, "Full name must be at least 2 characters")
        user.full_name = cleaned_name

    if data.email is not None:
        next_email = str(data.email).strip().lower()
        if next_email != user.email:
            existing = db.scalar(select(User).where(User.email == next_email, User.id != user.id))
            if existing:
                raise HTTPException(409, "That email address is already registered to another account")
            user.email = next_email

    if data.phone is not None:
        raw_phone = data.phone.strip().replace("+91", "").replace(" ", "").replace("-", "")
        if raw_phone and (not raw_phone.isdigit() or len(raw_phone) < 10 or len(raw_phone) > 15):
            raise HTTPException(422, "Enter a valid phone number")
        user.phone = raw_phone or None

    profile = _get_or_create_profile(db, user.id)
    if data.address is not None:
        profile.address = data.address.strip() or None
    if data.city is not None:
        profile.city = data.city.strip() or None
        if data.address is None and not profile.address:
            profile.address = profile.city
    if data.landmark is not None:
        profile.landmark = data.landmark.strip() or None
    if data.bio is not None:
        profile.bio = data.bio.strip() or None

    db.commit()
    db.refresh(user)
    return {"success": True, "message": "Profile updated", "data": build_user_out(user, db), "meta": None}


@router.post("/me/avatar")
async def upload_my_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    raw = await file.read(MAX_AVATAR_BYTES + 1)
    detected_mime, ext, _, _ = validate_image_bytes(
        raw,
        file.content_type,
        allowed_mimes={"image/jpeg", "image/png", "image/webp"},
        max_bytes=MAX_AVATAR_BYTES,
    )

    stored = upload_bytes(
        logical_bucket=BUCKET_PROFILE_IMAGES,
        scope_id=user.id,
        filename=file.filename or f"avatar{ext}",
        content=raw,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
    )
    avatar_url = stored.public_url or f"/uploads/{BUCKET_PROFILE_IMAGES}/{stored.object_path}"
    profile = _get_or_create_profile(db, user.id)
    old_url = profile.avatar_url or ""
    old_records = db.scalars(
        select(StorageRecord).where(
            StorageRecord.user_id == user.id,
            StorageRecord.storage_bucket.in_(["avatars", BUCKET_PROFILE_IMAGES]),
            StorageRecord.storage_path != stored.stored_ref,
        )
    ).all()
    old_refs = [r.storage_path for r in old_records if r.storage_path]
    profile.avatar_url = avatar_url
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(user)

    for rec in old_records:
        db.delete(rec)
    if old_records:
        db.commit()
    for ref in old_refs:
        delete_stored_object(ref)

    if old_url.startswith("/uploads/avatars/"):
        old_rel = old_url.removeprefix("/uploads/avatars/").lstrip("/")
        old_path = (UPLOAD_ROOT / old_rel).resolve()
        if old_path.is_file() and str(old_path).startswith(str(UPLOAD_ROOT.resolve())):
            old_path.unlink(missing_ok=True)

    return {
        "success": True,
        "message": "Profile image saved",
        "data": build_user_out(user, db),
        "meta": {"avatar_url": avatar_url},
    }


@router.delete("/me/avatar")
def remove_my_avatar(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    profile = _get_or_create_profile(db, user.id)
    old_url = profile.avatar_url or ""
    old_records = db.scalars(
        select(StorageRecord).where(
            StorageRecord.user_id == user.id,
            StorageRecord.storage_bucket.in_(["avatars", BUCKET_PROFILE_IMAGES]),
        )
    ).all()
    old_refs = [r.storage_path for r in old_records if r.storage_path]
    profile.avatar_url = None
    for rec in old_records:
        db.delete(rec)
    db.commit()
    db.refresh(user)

    for ref in old_refs:
        delete_stored_object(ref)

    if old_url.startswith("/uploads/avatars/"):
        old_rel = old_url.removeprefix("/uploads/avatars/").lstrip("/")
        old_path = (UPLOAD_ROOT / old_rel).resolve()
        if old_path.is_file() and str(old_path).startswith(str(UPLOAD_ROOT.resolve())):
            old_path.unlink(missing_ok=True)

    return {
        "success": True,
        "message": "Profile image removed",
        "data": build_user_out(user, db),
        "meta": None,
    }
