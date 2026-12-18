from typing import Literal
from fastapi import APIRouter,Depends,HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import require_role
from app.models.core import User,UserRole,Property,Payment,AuditLog
from app.api.v1.properties import serialize_many
from app.api.v1.payments import out as payment_out
from app.services.scheduler_service import get_scheduler_status, run_daily_rental_automation
router=APIRouter()

class UserRoleUpdate(BaseModel):
    role: Literal["OWNER", "TENANT", "BUYER"]

@router.get("/dashboard")
def dashboard(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    return {"success":True,"message":"Admin dashboard","data":{"users":db.query(User).count(),"properties":db.query(Property).count(),"payments":db.query(Payment).count()},"meta":None}

@router.get("/users")
def users(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    rows=db.scalars(select(User)).all();return {"success":True,"message":"Users","data":[{"id":r.id,"full_name":r.full_name,"email":r.email,"role":r.role,"is_verified":r.is_verified,"is_active":r.is_active} for r in rows],"meta":None}

@router.post("/users/{user_id}/verify")
def verify(user_id:str,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    u=db.get(User,user_id)
    if not u:raise HTTPException(404,"User not found")
    u.is_verified=True;db.add(AuditLog(actor_id=actor.id,action="USER_VERIFIED",entity_type="user",entity_id=u.id));db.commit()
    return {"success":True,"message":"User verified","data":{"id":u.id},"meta":None}

@router.post("/users/{user_id}/block")
def block(user_id:str,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    u=db.get(User,user_id)
    if not u:raise HTTPException(404,"User not found")
    u.is_active=False;db.add(AuditLog(actor_id=actor.id,action="USER_BLOCKED",entity_type="user",entity_id=u.id));db.commit()
    return {"success":True,"message":"User blocked","data":{"id":u.id},"meta":None}

@router.post("/users/{user_id}/unblock")
def unblock(user_id:str,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    u=db.get(User,user_id)
    if not u:raise HTTPException(404,"User not found")
    u.is_active=True;db.commit();return {"success":True,"message":"User unblocked","data":{"id":u.id},"meta":None}

@router.put("/users/{user_id}/role")
def update_user_role(user_id:str,data:UserRoleUpdate,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    target=db.get(User,user_id)
    if not target:raise HTTPException(404,"User not found")
    target.role=data.role
    for role in db.scalars(select(UserRole).where(UserRole.user_id==target.id)).all():
        db.delete(role)
    db.add(UserRole(user_id=target.id,role=data.role))
    db.add(AuditLog(actor_id=actor.id,action="USER_ROLE_UPDATED",entity_type="user",entity_id=target.id,details=data.role))
    db.commit()
    return {"success":True,"message":"User role updated","data":{"id":target.id,"role":target.role},"meta":None}

@router.get("/properties")
def properties(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    rows=db.scalars(select(Property).order_by(Property.created_at.desc())).all()
    return {"success":True,"message":"Properties","data":serialize_many(rows, db, include_private_location=True),"meta":None}

@router.get("/pending-properties")
def pending(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    rows=db.scalars(select(Property).where(Property.approval_status=="PENDING").order_by(Property.created_at.desc())).all()
    return {"success":True,"message":"Pending properties","data":serialize_many(rows, db, include_private_location=True),"meta":None}

@router.post("/properties/{property_id}/approve")
def approve(property_id:str,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    p=db.get(Property,property_id)
    if not p:raise HTTPException(404,"Property not found")
    p.approval_status="APPROVED";db.add(AuditLog(actor_id=actor.id,action="PROPERTY_APPROVED",entity_type="property",entity_id=p.id));db.commit()
    return {"success":True,"message":"Property approved","data":{"id":p.id},"meta":None}

@router.post("/properties/{property_id}/reject")
def reject(property_id:str,reason:str="",db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    p=db.get(Property,property_id)
    if not p:raise HTTPException(404,"Property not found")
    p.approval_status="REJECTED";db.add(AuditLog(actor_id=actor.id,action="PROPERTY_REJECTED",entity_type="property",entity_id=p.id,details=reason));db.commit()
    return {"success":True,"message":"Property rejected","data":{"id":p.id},"meta":None}

@router.get("/payments")
def payments(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    rows=db.scalars(select(Payment)).all();return {"success":True,"message":"Payment metadata","data":[payment_out(r, db) for r in rows],"meta":None}

@router.get("/payments/analytics")
def payment_analytics(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    total=db.scalar(select(func.count(Payment.id))) or 0
    verified=db.scalar(select(func.count(Payment.id)).where(Payment.payment_status=="PAID")) or 0
    pending=db.scalar(select(func.count(Payment.id)).where(Payment.payment_status=="VERIFICATION_PENDING")) or 0
    rejected=db.scalar(select(func.count(Payment.id)).where(Payment.payment_status=="REJECTED")) or 0
    volume=db.scalar(select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.payment_status=="PAID")) or 0
    return {
        "success":True,
        "message":"Admin payment metadata",
        "data":{"total_submissions":total,"verified_records":verified,"pending_verification":pending,"rejected_submissions":rejected,"recorded_payment_volume":str(volume)},
        "meta":{"verification_note":"PAID records are owner-confirmed manual records, not independent bank settlement verification"},
    }

@router.get("/reports")
def reports(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    return {"success":True,"message":"Reports","data":[],"meta":None}

@router.post("/reports/{report_id}/resolve")
def resolve(report_id:str,db:Session=Depends(get_db),actor=Depends(require_role("ADMIN"))):
    db.add(AuditLog(actor_id=actor.id,action="REPORT_RESOLVED",entity_type="report",entity_id=report_id));db.commit()
    return {"success":True,"message":"Report resolved","data":{"id":report_id},"meta":None}

@router.get("/analytics")
def analytics(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    return {"success":True,"message":"Admin analytics","data":{"users":db.query(User).count(),"properties":db.query(Property).count()},"meta":None}

@router.get("/storage")
def storage(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    return {"success":True,"message":"Admin storage","data":{},"meta":None}

@router.get("/scheduler/status")
def scheduler_status(user=Depends(require_role("ADMIN"))):
    return {"success":True,"message":"Scheduler status","data":get_scheduler_status(),"meta":None}

@router.post("/scheduler/run")
def scheduler_run_now(db:Session=Depends(get_db),user=Depends(require_role("ADMIN"))):
    summary = run_daily_rental_automation(db)
    return {"success":True,"message":"Daily rental automation completed","data":summary,"meta":None}
