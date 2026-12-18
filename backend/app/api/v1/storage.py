from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database import get_db
from app.dependencies import require_role
from app.models.core import StorageRecord
from app.services.storage_service import delete_stored_object, storage_status_report

router = APIRouter()
settings = get_settings()


def summary(db, user_id=None):
    stmt = select(func.coalesce(func.sum(StorageRecord.file_size), 0), func.count(StorageRecord.id))
    if user_id:
        stmt = stmt.where(StorageRecord.user_id == user_id)
    total, count = db.execute(stmt).one()
    quota = settings.storage_quota_mb * 1024 * 1024
    pct = round(total / quota * 100, 2) if quota else 0
    level = "NONE" if pct < 70 else "WARNING" if pct < 85 else "HIGH" if pct < 95 else "CRITICAL" if pct < 100 else "RESTRICT"
    return {"used_bytes": int(total), "file_count": int(count), "quota_bytes": quota, "usage_percent": pct, "level": level}


@router.get("/status")
def status(user=Depends(require_role("ADMIN"))):
    return {"success": True, "message": "Storage provider status", "data": storage_status_report(), "meta": None}


@router.get("/summary")
def admin_summary(db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    return {"success": True, "message": "Storage summary", "data": summary(db), "meta": None}


@router.get("/user/{user_id}")
def user_summary(user_id: str, db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    return {"success": True, "message": "User storage", "data": summary(db, user_id), "meta": None}


@router.get("/files")
def files(db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    rows = db.scalars(select(StorageRecord).order_by(StorageRecord.created_at.desc())).all()
    data = [{c.name: getattr(r, c.name) for c in r.__table__.columns} for r in rows]
    return {"success": True, "message": "Storage files", "data": data, "meta": None}


@router.get("/alerts")
def alerts(db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    s = summary(db)
    return {"success": True, "message": "Storage alert", "data": s, "meta": None}


@router.delete("/files/{file_id}")
def delete(file_id: str, db: Session = Depends(get_db), user=Depends(require_role("ADMIN"))):
    r = db.get(StorageRecord, file_id)
    if not r:
        raise HTTPException(404, "Storage record not found")
    stored_ref = r.storage_path
    db.delete(r)
    db.commit()
    delete_stored_object(stored_ref)
    return {"success": True, "message": "Storage record deleted", "data": None, "meta": None}
