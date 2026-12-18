from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    MaintenanceRequest,
    MaintenanceUpdate,
    MaintenanceExpense,
    MaintenanceImage,
    RentalContract,
    Property,
    Notification,
    User,
)
from app.schemas.maintenance import MaintenanceCreate, MaintenanceUpdate as MaintenanceUpdateSchema, ExpenseCreate, WorkerAssignment, ScheduleVisit
from app.integrations.firebase_client import send_push_notification
from app.services.storage_service import (
    BUCKET_MAINTENANCE_IMAGES,
    commit_or_cleanup,
    detect_media_type,
    read_stored_bytes,
    upload_bytes,
    validate_image_bytes,
)

router=APIRouter()
def out(r, db: Session | None = None):
    data = {
        c.name:getattr(r,c.name)
        for c in r.__table__.columns
        if c.name not in {"problem_images","completion_images"}
    }
    valid_prefixes = ("/uploads/", "/images/", "/api/v1/maintenance/")
    data["public_images"] = [
        p for p in (r.problem_images or []) if isinstance(p, str) and (p.startswith(valid_prefixes) or p.startswith("http"))
    ]
    data["completion_images"] = [
        p for p in (r.completion_images or []) if isinstance(p, str) and (p.startswith(valid_prefixes) or p.startswith("http"))
    ]
    if db is not None:
        prop = db.get(Property, r.property_id)
        tenant = db.get(User, r.tenant_id)
        updates = db.scalars(
            select(MaintenanceUpdate)
            .where(MaintenanceUpdate.maintenance_id == r.id)
            .order_by(MaintenanceUpdate.created_at.asc())
        ).all()
        data["property_summary"] = (
            {"id": prop.id, "title": prop.title, "city": prop.city}
            if prop
            else None
        )
        data["tenant_summary"] = (
            {"id": tenant.id, "name": tenant.full_name, "email": tenant.email, "phone": tenant.phone}
            if tenant
            else None
        )
        data["timeline"] = [
            {"status": u.status, "at": u.created_at, "note": u.note or ""}
            for u in updates
        ]
    return data

def upload_maintenance_image_record(
    *,
    request_id: str,
    property_id: str,
    file: UploadFile,
    content: bytes,
    image_type: str,
    db: Session,
    actor_id: str,
) -> tuple[str, str]:
    detected_mime, ext, _, _ = validate_image_bytes(
        content,
        file.content_type,
        allowed_mimes={"image/jpeg", "image/png", "image/webp"},
        max_bytes=5 * 1024 * 1024,
    )
    stored = upload_bytes(
        logical_bucket=BUCKET_MAINTENANCE_IMAGES,
        scope_id=f"{request_id}/{image_type.lower()}",
        filename=file.filename or f"{image_type.lower()}{ext}",
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=actor_id,
        property_id=property_id,
        transaction_id=request_id,
    )
    img_row = MaintenanceImage(
        maintenance_id=request_id,
        storage_path=stored.stored_ref,
        image_type=image_type,
        file_size=len(content),
    )
    db.add(img_row)
    db.flush()
    return f"/api/v1/maintenance/{request_id}/images/{img_row.id}", stored.stored_ref

@router.post("")
@router.post("/requests")
def create(data:MaintenanceCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    p=db.get(Property,data.property_id)
    if not p:raise HTTPException(404,"Property not found")
    active=db.scalar(select(RentalContract).where(RentalContract.property_id==p.id,RentalContract.tenant_id==user.id,RentalContract.contract_status=="ACTIVE"))
    if not active and p.owner_id!=user.id and user.role!="ADMIN":raise HTTPException(403,"Only the active tenant or owner can submit")
    r=MaintenanceRequest(property_id=p.id,tenant_id=user.id if user.role=="TENANT" else p.owner_id,owner_id=p.owner_id,
                         category=data.category,
                         problem_location=data.problem_location,problem_description=data.problem_description,
                         description=data.problem_description,priority=data.priority,
                         problem_images=data.problem_image_paths,additional_notes=data.additional_notes)
    db.add(r);db.flush();db.add(Notification(user_id=p.owner_id,title="Maintenance request",message=data.description[:200],notification_type="MAINTENANCE",reference_type="maintenance",reference_id=r.id))
    db.commit();db.refresh(r)
    return {"success":True,"message":"Maintenance request submitted","data":out(r, db),"meta":None}

@router.get("")
def list_maintenance(db:Session=Depends(get_db),user=Depends(get_current_user)):
    stmt=select(MaintenanceRequest)
    if user.role=="OWNER":stmt=stmt.where(MaintenanceRequest.owner_id==user.id)
    elif user.role=="TENANT":stmt=stmt.where(MaintenanceRequest.tenant_id==user.id)
    elif user.role!="ADMIN":raise HTTPException(403,"Not authorized")
    rows=db.scalars(stmt).all()
    return {"success":True,"message":"Maintenance requests","data":[out(r, db) for r in rows],"meta":None}

@router.get("/tenant")
def tenant_maintenance(db:Session=Depends(get_db),user=Depends(get_current_user)):
    if user.role not in {"TENANT","ADMIN"}:raise HTTPException(403,"Tenant access required")
    stmt=select(MaintenanceRequest)
    if user.role=="TENANT":stmt=stmt.where(MaintenanceRequest.tenant_id==user.id)
    rows=db.scalars(stmt.order_by(MaintenanceRequest.created_at.desc())).all()
    return {"success":True,"message":"Tenant maintenance requests","data":[out(r, db) for r in rows],"meta":None}

@router.get("/owner")
def owner_maintenance(db:Session=Depends(get_db),user=Depends(get_current_user)):
    if user.role not in {"OWNER","ADMIN"}:raise HTTPException(403,"Owner access required")
    stmt=select(MaintenanceRequest)
    if user.role=="OWNER":stmt=stmt.where(MaintenanceRequest.owner_id==user.id)
    rows=db.scalars(stmt.order_by(MaintenanceRequest.created_at.desc())).all()
    return {"success":True,"message":"Owner maintenance requests","data":[out(r, db) for r in rows],"meta":None}

@router.get("/{request_id}")
def get(request_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or (user.role!="ADMIN" and user.id not in {r.owner_id,r.tenant_id}):raise HTTPException(404,"Request not found or unauthorized")
    return {"success":True,"message":"Maintenance request","data":out(r, db),"meta":None}

@router.put("/{request_id}")
def update(request_id:str,data:MaintenanceUpdateSchema,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can update")
    for k,v in data.model_dump(exclude_unset=True).items():setattr(r,k,v)
    db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status=r.status,note="Request details updated"))
    db.commit();db.refresh(r)
    return {"success":True,"message":"Maintenance request updated","data":out(r, db),"meta":None}

@router.post("/{request_id}/assign")
def assign(request_id:str,provider_name:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can assign")
    r.assigned_provider_name=provider_name;r.status="ASSIGNED"
    db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status="ASSIGNED",note=provider_name));db.commit()
    return {"success":True,"message":"Provider assigned","data":out(r, db),"meta":None}

@router.post("/{request_id}/update-status")
def status(request_id:str,status:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can update")
    allowed={"REVIEWING","ASSIGNED","IN_PROGRESS","COMPLETED","REJECTED"}
    if status.upper() not in allowed:raise HTTPException(422,"Invalid status")
    r.status=status.upper();db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status=r.status));db.commit()
    return {"success":True,"message":"Status updated","data":out(r, db),"meta":None}

@router.post("/{request_id}/upload-image")
async def upload(request_id:str,file:UploadFile=File(...),db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or (user.id not in {r.owner_id,r.tenant_id} and user.role!="ADMIN"):raise HTTPException(403,"Not authorized")
    content=await file.read(5*1024*1024+1)
    url, stored_ref = upload_maintenance_image_record(
        request_id=request_id,
        property_id=r.property_id,
        file=file,
        content=content,
        image_type="PROBLEM",
        db=db,
        actor_id=user.id,
    )
    existing=[p for p in (r.problem_images or []) if isinstance(p,str) and not p.startswith("pending:") and p!="/images/kitchen-1.jpg"]
    r.problem_images=[*existing,url]
    commit_or_cleanup(db, stored_ref)
    db.refresh(r)
    return {"success":True,"message":"Image uploaded and stored securely","data":{"url":url,"request":out(r, db)},"meta":None}


@router.get("/{request_id}/images/{image_id}")
def get_maintenance_image(request_id: str, image_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    r = db.get(MaintenanceRequest, request_id)
    if not r or (user.role != "ADMIN" and user.id not in {r.owner_id, r.tenant_id}):
        raise HTTPException(404, "Maintenance request not found or unauthorized")
    img = db.get(MaintenanceImage, image_id)
    if not img or img.maintenance_id != request_id:
        raise HTTPException(404, "Maintenance image not found")
    raw = read_stored_bytes(img.storage_path)
    media = detect_media_type(img.storage_path, raw)
    return Response(content=raw, media_type=media, headers={"Cache-Control": "no-store"})

@router.post("/{request_id}/assign-worker")
def assign_worker(request_id:str,data:WorkerAssignment,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the property owner can assign a worker")
    r.worker_name=data.worker_name.strip()
    r.worker_mobile=data.worker_mobile
    r.assigned_provider_name=data.worker_name.strip()
    r.assigned_service_category=data.service_category
    r.expected_visit_date=data.expected_visit_date
    r.expected_visit_time=data.expected_visit_time
    r.estimated_cost=data.estimated_cost
    r.assigned_at=datetime.utcnow()
    r.status="WORKER_ASSIGNED"
    r.owner_response=data.assignment_notes or r.owner_response
    db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status="WORKER_ASSIGNED",
                            note=f"Assigned to {r.worker_name} for {data.expected_visit_date} at {data.expected_visit_time}"))
    db.add(Notification(user_id=r.tenant_id,title="Worker assigned",
                        message=f"Your {r.category} complaint was assigned to {r.worker_name}. Visit: {data.expected_visit_date} at {data.expected_visit_time}.",
                        notification_type="MAINTENANCE",reference_type="maintenance",reference_id=r.id))
    db.commit();db.refresh(r)
    send_push_notification(db,r.tenant_id,"MAINTENANCE","Worker assigned",
                           f"Your {r.category} complaint was assigned to {r.worker_name}.",
                           f"/user/maintenance?request={r.id}")
    return {"success":True,"message":"Worker assigned","data":out(r, db),"meta":None}

@router.patch("/{request_id}/schedule")
def schedule(request_id:str,data:ScheduleVisit,
             db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the property owner can schedule")
    visit_date=data.expected_visit_date
    r.expected_visit_date=visit_date
    r.expected_visit_time=data.expected_visit_time
    r.status="SCHEDULED"
    db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status="SCHEDULED",
                            note=f"Visit scheduled for {visit_date} at {data.expected_visit_time}"))
    db.add(Notification(user_id=r.tenant_id,title="Maintenance visit scheduled",
                        message=f"Your visit is scheduled for {visit_date} at {data.expected_visit_time}.",
                        notification_type="MAINTENANCE",reference_type="maintenance",reference_id=r.id))
    db.commit();db.refresh(r)
    return {"success":True,"message":"Visit scheduled","data":out(r, db),"meta":None}

@router.patch("/{request_id}/status")
def status_alias(request_id:str,status:str,completion_notes:str|None=None,
                 db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the property owner can update status")
    allowed={"UNDER_REVIEW","WORKER_ASSIGNED","SCHEDULED","IN_PROGRESS","COMPLETED","REJECTED","CANCELLED","RESCHEDULED"}
    normalized=status.upper().replace(" ","_")
    if normalized not in allowed:raise HTTPException(422,"Invalid maintenance status")
    r.status=normalized
    if normalized=="COMPLETED":r.completion_notes=completion_notes
    db.add(MaintenanceUpdate(maintenance_id=r.id,actor_id=user.id,status=normalized,note=completion_notes))
    db.add(Notification(user_id=r.tenant_id,title="Maintenance status updated",
                        message=f"Your maintenance request status changed to {normalized.replace('_',' ')}.",
                        notification_type="MAINTENANCE",reference_type="maintenance",reference_id=r.id))
    db.commit();db.refresh(r)
    send_push_notification(db,r.tenant_id,"MAINTENANCE","Maintenance status updated",
                           f"Your maintenance request status changed to {normalized.replace('_',' ')}.",
                           f"/user/maintenance?request={r.id}")
    return {"success":True,"message":"Status updated","data":out(r, db),"meta":None}

@router.post("/{request_id}/completion-images")
async def completion_images(request_id:str,files:list[UploadFile]=File(...),
                            db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or (r.owner_id!=user.id and user.role!="ADMIN"):raise HTTPException(403,"Only the property owner can add completion photographs")
    if not files:raise HTTPException(422,"At least one completion image is required")
    urls=[]
    refs=[]
    for file in files:
        content=await file.read(5*1024*1024+1)
        url, ref = upload_maintenance_image_record(
            request_id=request_id,
            property_id=r.property_id,
            file=file,
            content=content,
            image_type="COMPLETION",
            db=db,
            actor_id=user.id,
        )
        urls.append(url)
        refs.append(ref)
    r.completion_images=[*(r.completion_images or []),*urls]
    commit_or_cleanup(db, *refs)
    db.refresh(r)
    return {"success":True,"message":"Completion photographs uploaded","data":{"count":len(urls),"request":out(r, db)},"meta":None}

@router.post("/{request_id}/add-expense")
def expense(request_id:str,data:ExpenseCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(MaintenanceRequest,request_id)
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can add expense")
    db.add(MaintenanceExpense(maintenance_id=r.id,amount=data.amount,description=data.description));r.actual_cost=data.amount
    db.commit();return {"success":True,"message":"Expense added","data":out(r, db),"meta":None}
