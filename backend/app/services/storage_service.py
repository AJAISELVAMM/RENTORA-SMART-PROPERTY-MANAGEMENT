from __future__ import annotations

import io
import logging
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.integrations.supabase_client import create_supabase_client, is_supabase_storage_configured
from app.models.core import StorageRecord

logger = logging.getLogger(__name__)

BACKEND_ROOT = Path(__file__).resolve().parents[2]
PRIVATE_ROOT = BACKEND_ROOT / "private_documents"
UPLOAD_ROOT = BACKEND_ROOT / "uploads"

BUCKET_PROPERTY_IMAGES = "property-images"
BUCKET_OWNER_UPI_QR = "owner-upi-qr"
BUCKET_PROPERTY_DOCUMENTS = "property-documents"
BUCKET_AGREEMENT_DOCUMENTS = "agreement-documents"
BUCKET_PAYMENT_PROOFS = "payment-proofs"
BUCKET_MAINTENANCE_IMAGES = "maintenance-images"
BUCKET_PROFILE_IMAGES = "profile-images"

ALL_BUCKETS = (
    BUCKET_PROPERTY_IMAGES,
    BUCKET_OWNER_UPI_QR,
    BUCKET_PROPERTY_DOCUMENTS,
    BUCKET_AGREEMENT_DOCUMENTS,
    BUCKET_PAYMENT_PROOFS,
    BUCKET_MAINTENANCE_IMAGES,
    BUCKET_PROFILE_IMAGES,
)

PUBLIC_BUCKETS = {BUCKET_PROPERTY_IMAGES, BUCKET_PROFILE_IMAGES}
PRIVATE_BUCKETS = set(ALL_BUCKETS) - PUBLIC_BUCKETS

PIL_TO_MIME_EXT = {
    "JPEG": ("image/jpeg", ".jpg"),
    "PNG": ("image/png", ".png"),
    "WEBP": ("image/webp", ".webp"),
}

_ENSURED_BUCKETS: set[str] = set()
_WARNED_LOCAL_FALLBACK = False


@dataclass
class StoredFile:
    stored_ref: str
    bucket: str
    object_path: str
    public_url: str | None
    file_name: str
    file_type: str
    file_size: int
    record: StorageRecord


def resolve_bucket_name(logical_bucket: str) -> str:
    settings = get_settings()
    mapping = {
        BUCKET_PROPERTY_IMAGES: settings.supabase_bucket_property_images,
        BUCKET_OWNER_UPI_QR: settings.supabase_bucket_owner_upi_qr,
        BUCKET_PROPERTY_DOCUMENTS: settings.supabase_bucket_property_documents,
        BUCKET_AGREEMENT_DOCUMENTS: settings.supabase_bucket_agreement_documents,
        BUCKET_PAYMENT_PROOFS: settings.supabase_bucket_payment_proofs,
        BUCKET_MAINTENANCE_IMAGES: settings.supabase_bucket_maintenance_images,
        BUCKET_PROFILE_IMAGES: settings.supabase_bucket_profile_images,
    }
    return (mapping.get(logical_bucket) or logical_bucket).strip()


def _is_public_logical_bucket(logical_bucket: str) -> bool:
    return logical_bucket in PUBLIC_BUCKETS


def ensure_supabase_bucket(client, bucket_name: str, *, is_public: bool) -> None:
    if bucket_name in _ENSURED_BUCKETS:
        return
    try:
        client.storage.create_bucket(bucket_name, name=bucket_name, options={"public": is_public})
        _ENSURED_BUCKETS.add(bucket_name)
    except Exception as exc:
        msg = str(exc).lower()
        if "already exists" in msg or "duplicate" in msg or "409" in msg:
            _ENSURED_BUCKETS.add(bucket_name)
            return
        logger.warning("Could not auto-create Supabase bucket '%s': %s", bucket_name, exc)
        # Attempt to proceed in case bucket already exists under restricted list/create permissions
        _ENSURED_BUCKETS.add(bucket_name)


def storage_status_report() -> dict:
    settings = get_settings()
    configured = is_supabase_storage_configured()
    client = create_supabase_client() if configured else None
    buckets = []
    remote_reachable = False
    if client:
        try:
            existing = {b.name for b in (client.storage.list_buckets() or []) if getattr(b, "name", None)}
            remote_reachable = True
            for logical in ALL_BUCKETS:
                actual = resolve_bucket_name(logical)
                buckets.append({
                    "logical": logical,
                    "bucket": actual,
                    "public": _is_public_logical_bucket(logical),
                    "exists": actual in existing,
                })
        except Exception as exc:
            logger.warning("Supabase list_buckets failed: %s", exc)
            for logical in ALL_BUCKETS:
                buckets.append({
                    "logical": logical,
                    "bucket": resolve_bucket_name(logical),
                    "public": _is_public_logical_bucket(logical),
                    "exists": None,
                })
    else:
        for logical in ALL_BUCKETS:
            buckets.append({
                "logical": logical,
                "bucket": resolve_bucket_name(logical),
                "public": _is_public_logical_bucket(logical),
                "exists": False,
            })

    return {
        "provider": "supabase" if (configured and client) else "local_dev_fallback",
        "supabase_url_configured": bool(settings.supabase_url.strip()),
        "supabase_service_role_configured": bool(settings.supabase_service_role_key.strip()),
        "supabase_client_ready": client is not None,
        "remote_reachable": remote_reachable,
        "app_env": settings.app_env,
        "buckets": buckets,
    }


def validate_image_bytes(
    content: bytes,
    declared_type: str | None,
    *,
    allowed_mimes: set[str] | None = None,
    max_bytes: int = 5 * 1024 * 1024,
) -> tuple[str, str, int, int]:
    allowed = allowed_mimes or {"image/jpeg", "image/png", "image/webp"}
    if not content:
        raise HTTPException(422, "Uploaded image file is empty")
    if len(content) > max_bytes:
        limit_mb = round(max_bytes / (1024 * 1024))
        raise HTTPException(413, f"Image exceeds {limit_mb} MB limit")

    ct = (declared_type or "").lower().strip()
    if ct == "image/jpg":
        ct = "image/jpeg"
    if ct and ct != "application/octet-stream" and ct not in allowed:
        raise HTTPException(415, "Unsupported image format")

    try:
        with Image.open(io.BytesIO(content)) as img:
            fmt = img.format
            img.verify()
        with Image.open(io.BytesIO(content)) as img2:
            width, height = img2.size
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise HTTPException(422, "Uploaded file is not a valid image")

    if fmt not in PIL_TO_MIME_EXT:
        raise HTTPException(415, "Only JPG, PNG, or WEBP images are supported")
    detected_mime, ext = PIL_TO_MIME_EXT[fmt]
    if detected_mime not in allowed:
        raise HTTPException(415, "Image format is not permitted for this upload")
    if ct and ct != "application/octet-stream" and ct != detected_mime:
        raise HTTPException(415, "Uploaded image signature does not match declared file type")
    if width < 1 or height < 1:
        raise HTTPException(422, "Uploaded image has invalid dimensions")
    return detected_mime, ext, width, height


def validate_document_bytes(
    content: bytes,
    declared_type: str | None,
    *,
    allow_images: bool = True,
    max_pdf_bytes: int = 10 * 1024 * 1024,
    max_image_bytes: int = 5 * 1024 * 1024,
) -> tuple[str, str]:
    if not content:
        raise HTTPException(422, "Uploaded file is empty")
    ct = (declared_type or "").lower().strip()
    if ct == "image/jpg":
        ct = "image/jpeg"
    allowed = {"application/pdf"} | ({"image/jpeg", "image/png", "image/webp"} if allow_images else set())
    if ct and ct != "application/octet-stream" and ct not in allowed:
        raise HTTPException(415, "Only PDF" + (", JPG, PNG, or WEBP" if allow_images else "") + " files are accepted")

    if content.startswith(b"%PDF"):
        if len(content) > max_pdf_bytes:
            raise HTTPException(413, "PDF exceeds 10 MB limit")
        if ct and ct != "application/octet-stream" and ct != "application/pdf":
            raise HTTPException(415, "File signature does not match declared file type")
        return "application/pdf", ".pdf"

    if not allow_images:
        raise HTTPException(415, "A valid PDF file is required")

    detected_mime, ext, _, _ = validate_image_bytes(
        content,
        ct,
        allowed_mimes={"image/jpeg", "image/png", "image/webp"},
        max_bytes=max_image_bytes,
    )
    return detected_mime, ext


def parse_storage_ref(stored_ref: str) -> tuple[str, str, str]:
    """Return (provider, bucket, object_path) for any stored reference."""
    settings = get_settings()
    if stored_ref.startswith("sb://"):
        rest = stored_ref.removeprefix("sb://")
        bucket, _, obj_path = rest.partition("/")
        return "supabase", bucket, obj_path
    if stored_ref.startswith("supabase://"):
        rest = stored_ref.removeprefix("supabase://")
        return "supabase", settings.supabase_storage_bucket, rest
    if stored_ref.startswith("local://"):
        rest = stored_ref.removeprefix("local://")
        bucket, _, obj_path = rest.partition("/")
        return "local", bucket, obj_path
    if stored_ref.startswith("/uploads/"):
        rest = stored_ref.removeprefix("/uploads/").lstrip("/")
        bucket, _, obj_path = rest.partition("/")
        return "local_uploads", bucket, obj_path
    return "legacy_private", settings.supabase_storage_bucket, stored_ref.lstrip("/")


def _local_dest_for(logical_bucket: str, object_path: str) -> Path:
    root = UPLOAD_ROOT if _is_public_logical_bucket(logical_bucket) else PRIVATE_ROOT
    dest = (root / logical_bucket / object_path).resolve()
    base = (root / logical_bucket).resolve()
    if not str(dest).startswith(str(base)):
        raise HTTPException(400, "Invalid storage path")
    return dest


def _normalize_public_url(url: str | None) -> str | None:
    if not url:
        return None
    cleaned = str(url).strip()
    if cleaned.endswith("?"):
        cleaned = cleaned[:-1]
    return cleaned or None


def resolve_public_url(stored_ref: str | None, fallback_url: str | None = None) -> str | None:
    if stored_ref:
        provider, bucket, obj_path = parse_storage_ref(stored_ref)
        if provider == "supabase":
            supa_url = get_settings().supabase_url.strip().rstrip("/")
            if supa_url:
                return f"{supa_url}/storage/v1/object/public/{bucket}/{obj_path.lstrip('/')}"
            if fallback_url and fallback_url.startswith(("http://", "https://")):
                return _normalize_public_url(fallback_url)
    if fallback_url and fallback_url.startswith(("http://", "https://")):
        return _normalize_public_url(fallback_url)
    return fallback_url


def upload_bytes(
    *,
    logical_bucket: str,
    scope_id: str,
    filename: str,
    content: bytes,
    content_type: str,
    db: Session,
    actor_id: str,
    property_id: str | None = None,
    document_id: str | None = None,
    transaction_id: str | None = None,
) -> StoredFile:
    global _WARNED_LOCAL_FALLBACK

    settings = get_settings()
    safe_name = Path(filename or "file.bin").name.replace(" ", "_")
    object_path = f"{scope_id}/{uuid4().hex}-{safe_name}"
    actual_bucket = resolve_bucket_name(logical_bucket)
    is_public = _is_public_logical_bucket(logical_bucket)
    client = create_supabase_client()

    if client is not None:
        ensure_supabase_bucket(client, actual_bucket, is_public=is_public)
        try:
            client.storage.from_(actual_bucket).upload(
                object_path,
                content,
                {"content-type": content_type, "upsert": "false"},
            )
        except Exception as exc:
            logger.exception("Supabase upload failed for bucket=%s path=%s", actual_bucket, object_path)
            raise HTTPException(502, f"Failed to upload file to Supabase storage: {exc}") from exc

        stored_ref = f"sb://{actual_bucket}/{object_path}"
        public_url: str | None = None
        if is_public:
            raw_pub = client.storage.from_(actual_bucket).get_public_url(object_path)
            raw_str = raw_pub.get("publicUrl") if isinstance(raw_pub, dict) else str(raw_pub)
            public_url = _normalize_public_url(raw_str) or resolve_public_url(stored_ref)
    else:
        if settings.app_env.lower() == "production":
            raise HTTPException(
                503,
                "Persistent cloud storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
            )
        if not _WARNED_LOCAL_FALLBACK:
            logger.warning(
                "Supabase Storage credentials are not set; using local persistent fallback under %s",
                BACKEND_ROOT,
            )
            _WARNED_LOCAL_FALLBACK = True

        dest = _local_dest_for(logical_bucket, object_path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(content)
        stored_ref = f"local://{logical_bucket}/{object_path}"
        public_url = f"/uploads/{logical_bucket}/{object_path}" if is_public else None

    record = StorageRecord(
        user_id=actor_id,
        property_id=property_id,
        document_id=document_id,
        transaction_id=transaction_id,
        file_name=safe_name,
        storage_bucket=actual_bucket,
        storage_path=stored_ref,
        file_type=content_type,
        file_size=len(content),
    )
    db.add(record)
    return StoredFile(
        stored_ref=stored_ref,
        bucket=actual_bucket,
        object_path=object_path,
        public_url=public_url,
        file_name=safe_name,
        file_type=content_type,
        file_size=len(content),
        record=record,
    )


def commit_or_cleanup(db: Session, *stored_refs: str | None) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        for ref in stored_refs:
            if ref:
                delete_stored_object(ref)
        raise


def read_stored_bytes(stored_ref: str) -> bytes:
    if not stored_ref:
        raise HTTPException(404, "Stored file reference not found")

    provider, bucket, obj_path = parse_storage_ref(stored_ref)

    if provider == "supabase":
        client = create_supabase_client()
        if not client:
            raise HTTPException(503, "Supabase Storage is not configured to read this file")
        try:
            data = client.storage.from_(bucket).download(obj_path)
            if data is not None:
                return bytes(data)
        except Exception as exc:
            raise HTTPException(404, "Could not retrieve file from Supabase storage") from exc
        raise HTTPException(404, "Stored file not found in Supabase storage")

    if provider == "local":
        for root in (PRIVATE_ROOT, UPLOAD_ROOT):
            candidate = (root / bucket / obj_path).resolve()
            if str(candidate).startswith(str(root.resolve())) and candidate.is_file():
                return candidate.read_bytes()
        raise HTTPException(404, "Stored file not found")

    if provider == "local_uploads":
        candidate = (UPLOAD_ROOT / bucket / obj_path).resolve()
        if str(candidate).startswith(str(UPLOAD_ROOT.resolve())) and candidate.is_file():
            return candidate.read_bytes()
        raise HTTPException(404, "Uploaded file not found")

    # Legacy private path or absolute path
    candidate = (PRIVATE_ROOT / obj_path).resolve()
    if str(candidate).startswith(str(PRIVATE_ROOT.resolve())) and candidate.is_file():
        return candidate.read_bytes()

    abs_path = Path(stored_ref)
    if abs_path.is_file():
        return abs_path.read_bytes()

    # Legacy paths sometimes stored without supabase:// prefix if uploaded earlier
    client = create_supabase_client()
    if client:
        try:
            data = client.storage.from_(bucket).download(obj_path)
            if data:
                return bytes(data)
        except Exception:
            pass

    raise HTTPException(404, "Stored file not found")


def get_signed_url_if_available(
    stored_ref: str | None,
    expires_in: int = 300,
    *,
    download: bool | str = False,
) -> str | None:
    if not stored_ref:
        return None
    provider, bucket, obj_path = parse_storage_ref(stored_ref)
    if provider != "supabase":
        return None
    client = create_supabase_client()
    if not client:
        return None
    ttl = max(60, min(int(expires_in or 300), 3600))
    try:
        storage_bucket = client.storage.from_(bucket)
        if download:
            try:
                res = storage_bucket.create_signed_url(obj_path, ttl, {"download": download})
            except TypeError:
                res = storage_bucket.create_signed_url(obj_path, ttl)
        else:
            res = storage_bucket.create_signed_url(obj_path, ttl)
        signed: str | None = None
        if isinstance(res, dict):
            signed = res.get("signedURL") or res.get("signedUrl") or res.get("signed_url")
        elif hasattr(res, "signed_url"):
            signed = getattr(res, "signed_url", None)
        if not signed:
            return None
        signed = str(signed).strip()
        if signed.startswith("/"):
            supa_url = get_settings().supabase_url.strip().rstrip("/")
            if not supa_url:
                return None
            if signed.startswith("/object/"):
                return f"{supa_url}/storage/v1{signed}"
            if signed.startswith("/storage/v1/"):
                return f"{supa_url}{signed}"
            return f"{supa_url}/storage/v1/{signed.lstrip('/')}"
        return signed
    except Exception:
        logger.warning("Failed to create signed URL for bucket=%s path=%s", bucket, obj_path)
        return None


def delete_stored_object(stored_ref: str | None) -> None:
    if not stored_ref:
        return
    provider, bucket, obj_path = parse_storage_ref(stored_ref)
    if provider == "supabase":
        client = create_supabase_client()
        if client:
            try:
                client.storage.from_(bucket).remove([obj_path])
            except Exception:
                logger.warning("Failed to remove Supabase object %s/%s", bucket, obj_path)
        return

    if provider == "local":
        for root in (PRIVATE_ROOT, UPLOAD_ROOT):
            candidate = (root / bucket / obj_path).resolve()
            if str(candidate).startswith(str(root.resolve())) and candidate.is_file():
                candidate.unlink(missing_ok=True)
        return

    if provider == "local_uploads":
        candidate = (UPLOAD_ROOT / bucket / obj_path).resolve()
        if str(candidate).startswith(str(UPLOAD_ROOT.resolve())) and candidate.is_file():
            candidate.unlink(missing_ok=True)
        return

    candidate = (PRIVATE_ROOT / obj_path).resolve()
    if str(candidate).startswith(str(PRIVATE_ROOT.resolve())) and candidate.is_file():
        candidate.unlink(missing_ok=True)


def detect_media_type(stored_ref: str, raw: bytes | None = None) -> str:
    lower = (stored_ref or "").lower()
    if lower.endswith(".pdf") or (raw and raw.startswith(b"%PDF")):
        return "application/pdf"
    if lower.endswith(".png") or (raw and raw.startswith(b"\x89PNG\r\n\x1a\n")):
        return "image/png"
    if lower.endswith(".webp") or (raw and len(raw) >= 12 and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"):
        return "image/webp"
    return "image/jpeg"
