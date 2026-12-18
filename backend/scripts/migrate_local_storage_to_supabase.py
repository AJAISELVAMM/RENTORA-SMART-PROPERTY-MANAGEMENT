"""Migrate locally stored uploads (property images, agreements, owner UPI QR, etc.) to Supabase Storage.

Usage:
    python -m scripts.migrate_local_storage_to_supabase --dry-run
    python -m scripts.migrate_local_storage_to_supabase --apply

Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and DATABASE_URL to be configured.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import os
from pathlib import Path
import sys
from uuid import uuid4

from sqlalchemy import select

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
os.chdir(BACKEND_DIR)

from app.database import SessionLocal  # noqa: E402
from app.models.core import (  # noqa: E402
    AgreementVersion,
    OwnerPaymentSettings,
    PropertyImage,
    RentalAgreement,
    RentalContract,
    StorageRecord,
    User,
)
from app.services.storage_service import (  # noqa: E402
    BUCKET_AGREEMENT_DOCUMENTS,
    BUCKET_OWNER_UPI_QR,
    BUCKET_PROPERTY_IMAGES,
    PRIVATE_ROOT,
    UPLOAD_ROOT,
    _is_public_logical_bucket,
    _normalize_public_url,
    create_supabase_client,
    detect_media_type,
    ensure_supabase_bucket,
    parse_storage_ref,
    resolve_bucket_name,
    resolve_public_url,
)


@dataclass
class MigrationStats:
    migrated: int = 0
    skipped: int = 0
    missing_local: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def _locate_local_bytes(ref: str | None) -> tuple[bytes, str] | None:
    if not ref or ref.startswith(("sb://", "supabase://", "/images/", "http://", "https://")):
        return None
    provider, bucket, obj_path = parse_storage_ref(ref)
    candidates: list[Path] = []
    if provider == "local":
        candidates.extend([PRIVATE_ROOT / bucket / obj_path, UPLOAD_ROOT / bucket / obj_path])
    elif provider == "local_uploads":
        candidates.append(UPLOAD_ROOT / bucket / obj_path)
    else:
        clean = ref.lstrip("/")
        candidates.extend([
            PRIVATE_ROOT / clean,
            UPLOAD_ROOT / clean,
            PRIVATE_ROOT / obj_path,
            Path(ref),
        ])
    for candidate in candidates:
        try:
            resolved = candidate.resolve()
        except OSError:
            continue
        if resolved.is_file():
            return resolved.read_bytes(), resolved.name
    return None


def _upload_to_supabase(
    client,
    *,
    logical_bucket: str,
    scope_id: str,
    filename: str,
    raw: bytes,
) -> tuple[str, str | None, str]:
    actual_bucket = resolve_bucket_name(logical_bucket)
    is_public = _is_public_logical_bucket(logical_bucket)
    ensure_supabase_bucket(client, actual_bucket, is_public=is_public)
    safe_name = Path(filename or "file.bin").name.replace(" ", "_")
    object_path = f"{scope_id}/{uuid4().hex}-{safe_name}"
    media_type = detect_media_type(safe_name, raw)
    client.storage.from_(actual_bucket).upload(
        object_path,
        raw,
        {"content-type": media_type, "upsert": "false"},
    )
    stored_ref = f"sb://{actual_bucket}/{object_path}"
    public_url = None
    if is_public:
        raw_pub = client.storage.from_(actual_bucket).get_public_url(object_path)
        raw_str = raw_pub.get("publicUrl") if isinstance(raw_pub, dict) else str(raw_pub)
        public_url = _normalize_public_url(raw_str) or resolve_public_url(stored_ref)
    return stored_ref, public_url, media_type


def migrate(apply: bool) -> int:
    client = create_supabase_client()
    if apply and client is None:
        print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to run --apply.", file=sys.stderr)
        return 2

    stats = MigrationStats()
    with SessionLocal() as db:
        # 1. Property Images
        prop_images = db.scalars(select(PropertyImage)).all()
        for img in prop_images:
            ref = img.storage_path or img.image_url or ""
            if ref.startswith(("/images/", "sb://", "supabase://")):
                stats.skipped += 1
                continue
            found = _locate_local_bytes(ref) or _locate_local_bytes(img.image_url)
            if not found:
                stats.missing_local.append(f"PropertyImage {img.id} (property={img.property_id}): {ref}")
                continue
            raw, fname = found
            if not apply:
                print(f"[DRY-RUN] PropertyImage {img.id} -> {BUCKET_PROPERTY_IMAGES}/{img.property_id}/{fname} ({len(raw)} bytes)")
                stats.migrated += 1
                continue
            try:
                stored_ref, public_url, media_type = _upload_to_supabase(
                    client,
                    logical_bucket=BUCKET_PROPERTY_IMAGES,
                    scope_id=img.property_id,
                    filename=fname,
                    raw=raw,
                )
                old_ref = img.storage_path
                img.storage_path = stored_ref
                if public_url:
                    img.image_url = public_url
                img.file_size = len(raw)
                existing_rec = db.scalar(select(StorageRecord).where(StorageRecord.storage_path == old_ref))
                if existing_rec:
                    existing_rec.storage_bucket = resolve_bucket_name(BUCKET_PROPERTY_IMAGES)
                    existing_rec.storage_path = stored_ref
                    existing_rec.file_type = media_type
                    existing_rec.file_size = len(raw)
                stats.migrated += 1
            except Exception as exc:
                stats.errors.append(f"PropertyImage {img.id}: {exc}")

        # 2. Rental Agreements
        agreements = db.scalars(select(RentalAgreement)).all()
        for ag in agreements:
            contract = db.get(RentalContract, ag.rental_contract_id)
            for attr, scope_prefix in (
                ("original_document_path", f"rental/{ag.id}"),
                ("draft_document_path", f"rental/{ag.id}"),
                ("final_signed_document_path", f"rental-signed/{ag.id}"),
            ):
                ref = getattr(ag, attr)
                if not ref or ref.startswith(("sb://", "supabase://")):
                    if ref:
                        stats.skipped += 1
                    continue
                found = _locate_local_bytes(ref)
                if not found:
                    stats.missing_local.append(f"RentalAgreement {ag.id}.{attr}: {ref}")
                    continue
                raw, fname = found
                if not apply:
                    print(f"[DRY-RUN] RentalAgreement {ag.id}.{attr} -> {BUCKET_AGREEMENT_DOCUMENTS}/{scope_prefix}/{fname} ({len(raw)} bytes)")
                    stats.migrated += 1
                    continue
                try:
                    stored_ref, _, media_type = _upload_to_supabase(
                        client,
                        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
                        scope_id=scope_prefix,
                        filename=fname,
                        raw=raw,
                    )
                    old_ref = ref
                    setattr(ag, attr, stored_ref)
                    for ver in db.scalars(select(AgreementVersion).where(AgreementVersion.agreement_id == ag.id)).all():
                        if ver.draft_document_path == old_ref:
                            ver.draft_document_path = stored_ref
                        if ver.final_document_path == old_ref:
                            ver.final_document_path = stored_ref
                    existing_rec = db.scalar(select(StorageRecord).where(StorageRecord.storage_path == old_ref))
                    if existing_rec:
                        existing_rec.storage_bucket = resolve_bucket_name(BUCKET_AGREEMENT_DOCUMENTS)
                        existing_rec.storage_path = stored_ref
                        existing_rec.file_type = media_type
                        existing_rec.file_size = len(raw)
                    elif contract:
                        db.add(
                            StorageRecord(
                                user_id=contract.owner_id,
                                property_id=contract.property_id,
                                transaction_id=ag.id,
                                file_name=fname,
                                storage_bucket=resolve_bucket_name(BUCKET_AGREEMENT_DOCUMENTS),
                                storage_path=stored_ref,
                                file_type=media_type,
                                file_size=len(raw),
                            )
                        )
                    stats.migrated += 1
                except Exception as exc:
                    stats.errors.append(f"RentalAgreement {ag.id}.{attr}: {exc}")

        # 3. Owner UPI QR Codes (sync OwnerPaymentSettings and User.upi_qr_path)
        owner_ids_seen: set[str] = set()
        for row in db.scalars(select(OwnerPaymentSettings)).all():
            owner_ids_seen.add(row.owner_id)
        for u in db.scalars(select(User).where(User.upi_qr_path.is_not(None))).all():
            owner_ids_seen.add(u.id)

        for owner_id in sorted(owner_ids_seen):
            settings_row = db.scalar(select(OwnerPaymentSettings).where(OwnerPaymentSettings.owner_id == owner_id))
            user_row = db.get(User, owner_id)
            qr_ref = (settings_row.qr_storage_path if settings_row else None) or (user_row.upi_qr_path if user_row else None)
            if not qr_ref:
                continue
            if qr_ref.startswith(("sb://", "supabase://")):
                stats.skipped += 1
                continue
            found = _locate_local_bytes(qr_ref)
            if not found:
                stats.missing_local.append(f"OwnerQR owner={owner_id}: {qr_ref}")
                continue
            raw, fname = found
            if not apply:
                print(f"[DRY-RUN] OwnerQR {owner_id} -> {BUCKET_OWNER_UPI_QR}/{owner_id}/{fname} ({len(raw)} bytes)")
                stats.migrated += 1
                continue
            try:
                stored_ref, _, media_type = _upload_to_supabase(
                    client,
                    logical_bucket=BUCKET_OWNER_UPI_QR,
                    scope_id=owner_id,
                    filename=fname,
                    raw=raw,
                )
                if settings_row:
                    settings_row.qr_storage_path = stored_ref
                if user_row:
                    user_row.upi_qr_path = stored_ref
                existing_rec = db.scalar(select(StorageRecord).where(StorageRecord.storage_path == qr_ref))
                if existing_rec:
                    existing_rec.storage_bucket = resolve_bucket_name(BUCKET_OWNER_UPI_QR)
                    existing_rec.storage_path = stored_ref
                    existing_rec.file_type = media_type
                    existing_rec.file_size = len(raw)
                else:
                    db.add(
                        StorageRecord(
                            user_id=owner_id,
                            file_name=fname,
                            storage_bucket=resolve_bucket_name(BUCKET_OWNER_UPI_QR),
                            storage_path=stored_ref,
                            file_type=media_type,
                            file_size=len(raw),
                        )
                    )
                stats.migrated += 1
            except Exception as exc:
                stats.errors.append(f"OwnerQR {owner_id}: {exc}")

        if apply:
            db.commit()

    print(
        f"\nMigration summary ({'APPLIED' if apply else 'DRY-RUN'}): "
        f"migrated={stats.migrated}, skipped={stats.skipped}, "
        f"missing_local={len(stats.missing_local)}, errors={len(stats.errors)}"
    )
    if stats.missing_local:
        print("\nMissing local files (need re-upload via app):")
        for item in stats.missing_local:
            print(f"  - {item}")
    if stats.errors:
        print("\nErrors:")
        for item in stats.errors:
            print(f"  - {item}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Migrate Rentora local files to Supabase Storage")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Inspect local files without uploading (default)")
    mode.add_argument("--apply", action="store_true", help="Upload local files to Supabase Storage and update DB rows")
    args = parser.parse_args()
    return migrate(apply=bool(args.apply))


if __name__ == "__main__":
    raise SystemExit(main())
