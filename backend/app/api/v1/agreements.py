from datetime import date, datetime, timedelta
import base64
import hashlib
import os
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (RentalAgreement, RentalContract, AgreementEvent, Notification,
                             OwnerIncomeRecord, Property, User, AgreementSignature, AgreementVersion,
                             RentalRequest, SaleAgreement, SaleAgreementSignature, SaleStatusHistory, SaleTransaction, AuditLog)
from app.schemas.agreement import (AgreementCreate, AgreementSignatureCreate,
                                   SaleAgreementCreate, SaleAgreementSignatureCreate)
from app.schemas.rental import AgreementRenewalRequestCreate
from app.services.rental_service import (
    BILLABLE_AGREEMENT_STATUSES,
    activate_agreement_and_contract,
    app_today,
    build_agreement_pdf_bytes,
    ensure_billing_records_for_contract,
    get_property_cover_image,
    record_agreement_status_change,
)
from app.services.storage_service import (
    BUCKET_AGREEMENT_DOCUMENTS,
    commit_or_cleanup,
    delete_stored_object,
    get_signed_url_if_available,
    read_stored_bytes,
    upload_bytes,
    validate_document_bytes,
)
from app.utils.pdf_generator import rental_agreement_pdf, sale_agreement_pdf
from app.integrations.firebase_client import send_push_notification

router=APIRouter()
def out(a, db: Session | None = None):
    data = {c.name: getattr(a, c.name) for c in a.__table__.columns if not c.name.endswith("_path")}
    if hasattr(a, "original_document_path"):
        data["has_original_document"] = bool(a.original_document_path)
    if hasattr(a, "draft_document_path"):
        data["has_draft_document"] = bool(a.draft_document_path)
    if hasattr(a, "final_signed_document_path"):
        data["has_final_document"] = bool(a.final_signed_document_path)
    elif hasattr(a, "final_document_path"):
        data["has_final_document"] = bool(a.final_document_path)
    if isinstance(a, RentalAgreement):
        data["download_url"] = (
            f"/api/v1/agreements/{a.id}/download"
            if (a.final_signed_document_path or a.original_document_path or a.draft_document_path)
            else None
        )
    elif isinstance(a, SaleAgreement):
        data["download_url"] = (
            f"/api/v1/agreements/sale/{a.id}/download"
            if (a.final_document_path or a.draft_document_path)
            else None
        )
    if db is not None and hasattr(a, "rental_contract_id"):
        contract = db.get(RentalContract, a.rental_contract_id)
        if contract:
            prop = db.get(Property, contract.property_id)
            owner = db.get(User, contract.owner_id)
            tenant = db.get(User, contract.tenant_id)
            sigs = db.scalars(
                select(AgreementSignature).where(
                    AgreementSignature.agreement_id == a.id,
                    AgreementSignature.agreement_version == a.version,
                )
            ).all()
            owner_sig_row = next((s for s in sigs if s.role == "owner"), None)
            tenant_sig_row = next((s for s in sigs if s.role == "tenant"), None)
            ver_row = db.scalar(
                select(AgreementVersion).where(
                    AgreementVersion.agreement_id == a.id,
                    AgreementVersion.version == a.version,
                )
            )
            events = db.scalars(
                select(AgreementEvent)
                .where(AgreementEvent.agreement_id == a.id)
                .order_by(AgreementEvent.timestamp.asc())
            ).all()
            prev_ag = db.get(RentalAgreement, a.previous_agreement_id) if a.previous_agreement_id else None
            open_renewal = db.scalar(
                select(RentalRequest)
                .where(
                    RentalRequest.previous_agreement_id == a.id,
                    RentalRequest.request_type == "RENEWAL",
                    RentalRequest.status.in_(["PENDING", "OWNER_ACCEPTED", "TERMS_UPDATED", "TENANT_ACCEPTED", "AGREEMENT_PENDING"]),
                )
                .order_by(RentalRequest.created_at.desc())
            )
            data["previous_agreement_id"] = a.previous_agreement_id
            data["previous_agreement_number"] = prev_ag.agreement_number if prev_ag else None
            data["renewed_from_request_id"] = a.renewed_from_request_id
            data["active_renewal_request_id"] = open_renewal.id if open_renewal else None
            data["active_renewal_request_status"] = open_renewal.status if open_renewal else None
            data["property_id"] = contract.property_id
            data["owner_id"] = contract.owner_id
            data["tenant_id"] = contract.tenant_id
            data["rental_request_id"] = contract.rental_request_id
            data["contract_status"] = contract.contract_status
            data["rental_duration_months"] = contract.rental_duration_months
            data["monthly_rent"] = contract.monthly_rent
            data["security_deposit"] = contract.security_deposit
            data["rent_due_day"] = contract.rent_due_day
            data["owner_signed_at"] = owner_sig_row.signed_at.isoformat() if owner_sig_row and owner_sig_row.signed_at else None
            data["tenant_signed_at"] = tenant_sig_row.signed_at.isoformat() if tenant_sig_row and tenant_sig_row.signed_at else None
            data["document_hash"] = ver_row.document_hash if ver_row else None
            data["events"] = [
                {"action": ev.action, "at": ev.timestamp.isoformat() if ev.timestamp else None, "version": ev.version}
                for ev in events
            ]
            data["property_summary"] = (
                {
                    "id": prop.id,
                    "title": prop.title,
                    "city": prop.city,
                    "state": prop.state,
                    "address": prop.full_address or prop.address or f"{prop.locality or ''}, {prop.city or ''}".strip(", "),
                    "status": prop.status,
                    "cover_image": get_property_cover_image(db, prop.id),
                }
                if prop
                else None
            )
            data["owner_summary"] = (
                {"id": owner.id, "name": owner.full_name, "email": owner.email, "phone": owner.phone}
                if owner
                else None
            )
            data["tenant_summary"] = (
                {"id": tenant.id, "name": tenant.full_name, "email": tenant.email, "phone": tenant.phone}
                if tenant
                else None
            )
    return data

def save_signature_png(agreement_id: str, role: str, user_id: str, version: int, data_url: str, db: Session | None = None, property_id: str | None = None):
    if not data_url.startswith("data:image/png;base64,"):
        raise HTTPException(415,"Signature must be an exported PNG")
    encoded=data_url.split(",",1)[1]
    try:
        content=base64.b64decode(encoded,validate=True)
    except Exception:
        raise HTTPException(415,"Invalid signature PNG")
    if len(content)>2*1024*1024:
        raise HTTPException(413,"Signature image exceeds 2 MB")
    if db is not None:
        stored = upload_bytes(
            logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
            scope_id=f"signatures/{agreement_id}/v{version}",
            filename=f"{role}-{user_id}.png",
            content=content,
            content_type="image/png",
            db=db,
            actor_id=user_id,
            property_id=property_id,
            transaction_id=agreement_id,
        )
        return stored.stored_ref
    settings=__import__("app.config",fromlist=["get_settings"]).get_settings()
    directory=os.path.join(settings.private_signature_dir,agreement_id,str(version))
    os.makedirs(directory,exist_ok=True)
    path=os.path.join(directory,f"{role}-{user_id}.png")
    with open(path,"wb") as handle:
        handle.write(content)
    return os.path.abspath(path)

@router.post("")
def create(data:AgreementCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.get(RentalContract,data.rental_contract_id)
    if not r or r.owner_id!=user.id: raise HTTPException(403,"Only the rental owner can create an agreement")
    if data.end_date<=data.start_date: raise HTTPException(422,"End date must be after start date")
    a=RentalAgreement(rental_contract_id=r.id,start_date=data.start_date,end_date=data.end_date,
                      agreement_number=data.agreement_number,
                      agreement_type=data.agreement_type,
                      structured_terms=data.structured_terms,
                      version=1)
    db.add(a);db.flush();db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="Agreement created"))
    db.commit();db.refresh(a)
    return {"success":True,"message":"Agreement created","data":out(a),"meta":None}

@router.get("")
def list_agreements(db:Session=Depends(get_db),user=Depends(get_current_user)):
    stmt=select(RentalAgreement).join(RentalContract,RentalAgreement.rental_contract_id==RentalContract.id)
    if user.role=="OWNER":stmt=stmt.where(RentalContract.owner_id==user.id)
    elif user.role=="TENANT":stmt=stmt.where(RentalContract.tenant_id==user.id)
    elif user.role!="ADMIN":raise HTTPException(403,"Not authorized")
    rows=db.scalars(stmt).all()
    return {"success":True,"message":"Agreements","data":[out(a, db) for a in rows],"meta":None}

@router.get("/sale")
def list_sale(db:Session=Depends(get_db),user=Depends(get_current_user)):
    stmt=select(SaleAgreement)
    if user.role=="OWNER":stmt=stmt.where(SaleAgreement.seller_id==user.id)
    elif user.role=="BUYER":stmt=stmt.where(SaleAgreement.buyer_id==user.id)
    elif user.role!="ADMIN":raise HTTPException(403,"Not authorized")
    rows=db.scalars(stmt.order_by(SaleAgreement.created_at.desc())).all()
    return {"success":True,"message":"Sale agreements","data":[out(r) for r in rows],"meta":None}

@router.get("/{agreement_id}")
def get_agreement(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or (user.role!="ADMIN" and user.id not in {r.owner_id,r.tenant_id}):raise HTTPException(404,"Agreement not found or unauthorized")
    return {"success":True,"message":"Agreement","data":out(a, db),"meta":None}

def transition(a,actor_id,action,status,db):
    a.agreement_status=status
    db.add(AgreementEvent(agreement_id=a.id,actor_id=actor_id,action=action));db.commit();db.refresh(a)

@router.post("/{agreement_id}/generate-pdf")
def generate_pdf(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can generate the agreement PDF")
    owner=db.get(User,r.owner_id);tenant=db.get(User,r.tenant_id);prop=db.get(Property,r.property_id)
    terms=a.structured_terms or {}
    signatures=db.scalars(select(AgreementSignature).where(
        AgreementSignature.agreement_id==agreement_id,
        AgreementSignature.agreement_version==a.version)).all()
    owner_signature=next((item.signature_path for item in signatures if item.role=="owner"),None)
    tenant_signature=next((item.signature_path for item in signatures if item.role=="tenant"),None)
    owner_signed=next((item.signed_at for item in signatures if item.role=="owner"),None)
    tenant_signed=next((item.signed_at for item in signatures if item.role=="tenant"),None)
    version=db.scalar(select(AgreementVersion).where(
        AgreementVersion.agreement_id==agreement_id,
        AgreementVersion.version==a.version))
    pdf_data={
        "title":a.agreement_type or "Residential Rental Agreement",
        "agreement_number":a.agreement_number or a.id,
        "agreement_date":a.created_at.date().isoformat() if hasattr(a,"created_at") else "",
        "agreement_type":a.agreement_type,
        "start_date":a.start_date.isoformat(),
        "end_date":a.end_date.isoformat(),
        "owner_name":owner.full_name if owner else "",
        "tenant_name":tenant.full_name if tenant else "",
        "property_address":prop.full_address or prop.address or "" if prop else "",
        "property_type":prop.property_type if prop else "",
        "rooms":prop.bedrooms if prop else "",
        "furnishing":prop.furnishing if prop else "",
        "monthly_rent":str(r.monthly_rent),
        "security_deposit":str(r.security_deposit),
        "rent_due_day":str(r.rent_due_day),
        "owner_signature_path":owner_signature,
        "tenant_signature_path":tenant_signature,
        "owner_signed_at":owner_signed.isoformat(sep=" ") if owner_signed else "",
        "tenant_signed_at":tenant_signed.isoformat(sep=" ") if tenant_signed else "",
        "document_hash":version.document_hash if version else "",
        **terms,
    }
    pdf=rental_agreement_pdf(pdf_data)
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"rental/{agreement_id}",
        filename=f"draft-v{a.version}.pdf",
        content=pdf,
        content_type="application/pdf",
        db=db,
        actor_id=user.id,
        property_id=r.property_id,
        transaction_id=agreement_id,
    )
    a.draft_document_path=stored.stored_ref
    db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action=f"Draft PDF generated (version {a.version})"))
    commit_or_cleanup(db, stored.stored_ref)
    return Response(content=pdf,media_type="application/pdf",
                    headers={"Content-Disposition":f'attachment; filename="agreement-{agreement_id}-v{a.version}.pdf"'})

@router.post("/{agreement_id}/sign")
def sign_rental(agreement_id:str,data:AgreementSignatureCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not a or not r:raise HTTPException(404,"Agreement not found")
    if data.expected_version!=a.version:raise HTTPException(409,"Agreement terms changed; review the latest version")
    if user.id not in {r.owner_id,r.tenant_id}:raise HTTPException(403,"Only the agreement parties can sign")
    role="owner" if user.id==r.owner_id else "tenant"
    if a.agreement_status in {"ACTIVE","REJECTED","TERMINATED","EXPIRED"}:
        raise HTTPException(409,"Agreement is finalized or closed")
    existing=db.scalar(select(AgreementSignature).where(
        AgreementSignature.agreement_id==agreement_id,
        AgreementSignature.user_id==user.id,
        AgreementSignature.agreement_version==a.version))
    if existing:raise HTTPException(409,"This party has already signed this agreement version")
    if role=="tenant" and a.agreement_status=="PENDING_TENANT_REVIEW" and a.tenant_signature_status!="ACCEPTED":
        raise HTTPException(409,"Tenant must accept the agreement terms before signing")
    if role=="owner" and a.owner_signature_status=="SIGNED":
        raise HTTPException(409,"Owner has already signed")

    signature_path=save_signature_png(agreement_id,role,user.id,a.version,data.signature_png,db=db,property_id=r.property_id)
    signature=AgreementSignature(agreement_id=agreement_id,user_id=user.id,role=role,
                                 agreement_version=a.version,signature_path=signature_path)
    db.add(signature)
    if role=="owner":
        a.owner_signature_status="SIGNED"
        db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="Owner signed agreement",version=a.version))
        if a.tenant_signature_status != "SIGNED":
            a.agreement_status="PENDING_TENANT_SIGNATURE"
            db.add(Notification(user_id=r.tenant_id,title="Owner signed the agreement",
                                message="The owner signed the agreement. Please review and sign.",
                                notification_type="AGREEMENT",reference_type="agreement",reference_id=a.id))
    else:
        if a.tenant_signature_status == "PENDING":
            db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="Tenant accepted & signed agreement",version=a.version))
        else:
            db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="Tenant signed agreement",version=a.version))
        a.tenant_signature_status="SIGNED"
        if a.owner_signature_status != "SIGNED":
            a.agreement_status="PENDING_OWNER_SIGNATURE"
            db.add(Notification(user_id=r.owner_id,title="Tenant signed the agreement",
                                message="The tenant signed the agreement. Please review and sign to activate.",
                                notification_type="AGREEMENT",reference_type="agreement",reference_id=a.id))

    db.flush()
    if a.owner_signature_status=="SIGNED" and a.tenant_signature_status=="SIGNED":
        sigs = db.scalars(select(AgreementSignature).where(
            AgreementSignature.agreement_id==agreement_id,
            AgreementSignature.agreement_version==a.version)).all()
        owner_sig_row = next((s for s in sigs if s.role == "owner"), None)
        tenant_sig_row = next((s for s in sigs if s.role == "tenant"), None)
        final_payload={
            "agreement_id":a.id,"version":a.version,"owner":r.owner_id,"tenant":r.tenant_id,
            "owner_signed_at":owner_sig_row.signed_at.isoformat() if owner_sig_row else datetime.utcnow().isoformat(),
            "tenant_signed_at":tenant_sig_row.signed_at.isoformat() if tenant_sig_row else datetime.utcnow().isoformat(),
        }
        document_hash=hashlib.sha256(str(final_payload).encode("utf-8")).hexdigest()
        final_pdf = build_agreement_pdf_bytes(
            db, a, r,
            owner_signature_path=owner_sig_row.signature_path if owner_sig_row else None,
            tenant_signature_path=tenant_sig_row.signature_path if tenant_sig_row else None,
            owner_signed_at=owner_sig_row.signed_at if owner_sig_row else None,
            tenant_signed_at=tenant_sig_row.signed_at if tenant_sig_row else None,
            document_hash=document_hash,
        )
        stored_final = upload_bytes(
            logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
            scope_id=f"rental-signed/{agreement_id}",
            filename=f"{a.agreement_number or agreement_id}-signed-v{a.version}.pdf",
            content=final_pdf,
            content_type="application/pdf",
            db=db,
            actor_id=user.id,
            property_id=r.property_id,
            transaction_id=agreement_id,
        )
        a.final_signed_document_path=stored_final.stored_ref
        db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,
                              action=f"Dual signed ({document_hash[:16]})",version=a.version))
        existing_ver = db.scalar(select(AgreementVersion).where(
            AgreementVersion.agreement_id==a.id,
            AgreementVersion.version==a.version,
        ))
        if existing_ver:
            existing_ver.document_hash=document_hash
            existing_ver.final_document_path=stored_final.stored_ref
            existing_ver.content=a.structured_terms
        else:
            db.add(AgreementVersion(agreement_id=a.id,version=a.version,document_hash=document_hash,
                                    draft_document_path=a.draft_document_path,
                                    final_document_path=stored_final.stored_ref,
                                    content=a.structured_terms))
        for sig in sigs:
            sig.document_hash=document_hash

        prop = db.get(Property, r.property_id)
        resulting_status = activate_agreement_and_contract(db, a, r, actor_id=user.id)
        if resulting_status in BILLABLE_AGREEMENT_STATUSES:
            db.add(Notification(
                user_id=r.tenant_id,
                recipient_role="TENANT",
                tenancy_id=r.id,
                property_id=r.property_id,
                agreement_id=a.id,
                event_key="AGREEMENT_ACTIVATED",
                title="Rental agreement is now ACTIVE",
                message=f"Both parties signed the rental agreement for {prop.title if prop else 'property'}. Your tenancy is active and rent billing is ready.",
                notification_type="AGREEMENT",
                reference_type="agreement",
                reference_id=a.id,
                metadata_json={"property_id": r.property_id, "agreement_id": a.id, "primary_route": f"/user/rentals?tab=agreements&agreementId={a.id}"},
            ))
            db.add(Notification(
                user_id=r.owner_id,
                recipient_role="OWNER",
                tenancy_id=r.id,
                property_id=r.property_id,
                agreement_id=a.id,
                event_key="OWNER_AGREEMENT_ACTIVATED",
                title="Rental agreement is now ACTIVE",
                message=f"Both parties signed the rental agreement for {prop.title if prop else 'property'}. The property is now occupied.",
                notification_type="AGREEMENT",
                reference_type="agreement",
                reference_id=a.id,
                metadata_json={"property_id": r.property_id, "agreement_id": a.id, "primary_route": f"/owner/rental-management?tab=agreements&agreementId={a.id}"},
            ))
        elif resulting_status == "SIGNED" and a.previous_agreement_id:
            db.add(Notification(
                user_id=r.tenant_id,
                recipient_role="TENANT",
                tenancy_id=r.id,
                property_id=r.property_id,
                agreement_id=a.id,
                event_key="RENEWAL_SIGNED_SCHEDULED",
                title="Renewed agreement signed",
                message=f"Both parties signed the renewed agreement for {prop.title if prop else 'property'}. It will activate automatically on {a.start_date.strftime('%d %B %Y')}.",
                notification_type="AGREEMENT",
                reference_type="agreement",
                reference_id=a.id,
                metadata_json={"property_id": r.property_id, "agreement_id": a.id, "primary_route": f"/user/rentals?tab=agreements&agreementId={a.id}"},
            ))
            db.add(Notification(
                user_id=r.owner_id,
                recipient_role="OWNER",
                tenancy_id=r.id,
                property_id=r.property_id,
                agreement_id=a.id,
                event_key="OWNER_RENEWAL_SIGNED_SCHEDULED",
                title="Renewed agreement signed",
                message=f"Both parties signed the renewed agreement for {prop.title if prop else 'property'}. It will activate automatically on {a.start_date.strftime('%d %B %Y')}.",
                notification_type="AGREEMENT",
                reference_type="agreement",
                reference_id=a.id,
                metadata_json={"property_id": r.property_id, "agreement_id": a.id, "primary_route": f"/owner/rental-management?tab=agreements&agreementId={a.id}"},
            ))

        commit_or_cleanup(db, stored_final.stored_ref)
        db.refresh(a)
        if a.agreement_status in BILLABLE_AGREEMENT_STATUSES:
            ensure_billing_records_for_contract(db, r, a.id)
        return {"success":True,"message":"Signature saved","data":out(a, db),"meta":{"status":a.agreement_status}}

    db.commit();db.refresh(a)
    return {"success":True,"message":"Signature saved","data":out(a, db),"meta":{"status":a.agreement_status}}


@router.post("/{agreement_id}/activate")
def activate_rental_agreement(agreement_id: str, db: Session = Depends(get_db), user = Depends(get_current_user)):
    a = db.get(RentalAgreement, agreement_id)
    r = db.get(RentalContract, a.rental_contract_id) if a else None
    if not a or not r or (user.role != "ADMIN" and r.owner_id != user.id):
        raise HTTPException(403, "Only the property owner can activate this agreement")
    if a.owner_signature_status != "SIGNED" or a.tenant_signature_status != "SIGNED":
        raise HTTPException(409, "Both owner and tenant must sign before activating the rental")
    resulting = activate_agreement_and_contract(db, a, r, actor_id=user.id, force_immediate=True)
    if resulting not in BILLABLE_AGREEMENT_STATUSES:
        raise HTTPException(409, "Property already has another active tenancy")
    db.commit()
    db.refresh(a)
    ensure_billing_records_for_contract(db, r, a.id)
    return {"success": True, "message": "Agreement activated", "data": out(a, db), "meta": None}


@router.post("/{agreement_id}/request-renewal")
def request_agreement_renewal(
    agreement_id: str,
    data: AgreementRenewalRequestCreate | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Tenant initiates an agreement renewal request; Owner must review/accept/modify and both parties must sign."""
    ag = db.get(RentalAgreement, agreement_id)
    contract = db.get(RentalContract, ag.rental_contract_id) if ag else None
    if not ag or not contract:
        raise HTTPException(404, "Agreement not found")
    if user.role != "ADMIN" and contract.tenant_id != user.id:
        raise HTTPException(403, "Only the tenant on this agreement can request a renewal")
    if ag.agreement_status in {"TERMINATED", "REJECTED", "DRAFT", "PENDING_TENANT_REVIEW", "PENDING_TENANT_SIGNATURE", "PENDING_OWNER_SIGNATURE"}:
        raise HTTPException(409, f"Cannot request renewal for agreement in status {ag.agreement_status}")

    existing_open = db.scalar(
        select(RentalRequest).where(
            RentalRequest.previous_agreement_id == ag.id,
            RentalRequest.request_type == "RENEWAL",
            RentalRequest.status.in_(["PENDING", "OWNER_ACCEPTED", "TERMS_UPDATED", "TENANT_ACCEPTED", "AGREEMENT_PENDING"]),
        )
    )
    if existing_open:
        raise HTTPException(409, "A renewal request for this agreement is already in progress")

    payload = data or AgreementRenewalRequestCreate()
    default_start = max(app_today(), ag.end_date + timedelta(days=1))
    prop = db.get(Property, contract.property_id)
    tenant = db.get(User, contract.tenant_id)
    rr = RentalRequest(
        property_id=contract.property_id,
        owner_id=contract.owner_id,
        tenant_id=contract.tenant_id,
        request_type="RENEWAL",
        previous_agreement_id=ag.id,
        previous_contract_id=contract.id,
        requested_rent=payload.requested_rent if payload.requested_rent is not None else contract.monthly_rent,
        security_deposit=payload.security_deposit if payload.security_deposit is not None else contract.security_deposit,
        rental_duration_months=payload.rental_duration_months or contract.rental_duration_months or 11,
        expected_move_in_date=payload.proposed_start_date or default_start,
        rent_due_day=payload.rent_due_day or contract.rent_due_day or 5,
        additional_message=(payload.additional_message or "").strip() or f"Renewal requested for agreement {ag.agreement_number or ag.id}.",
        status="PENDING",
        terms_version=1,
    )
    db.add(rr)
    db.flush()

    record_agreement_status_change(
        db,
        ag,
        "RENEWAL_REQUESTED",
        actor_id=user.id,
        action_note="Tenant requested agreement renewal",
    )

    prop_name = prop.title if prop else "Property"
    tenant_name = tenant.full_name if tenant else "Tenant"
    db.add(
        Notification(
            user_id=contract.owner_id,
            recipient_role="OWNER",
            tenancy_id=contract.id,
            property_id=contract.property_id,
            agreement_id=ag.id,
            event_key="RENEWAL_REQUESTED",
            title="Agreement renewal requested",
            message=f"{tenant_name} requested renewal of the rental agreement for {prop_name} (INR {rr.requested_rent}/month for {rr.rental_duration_months} months starting {rr.expected_move_in_date.strftime('%d %B %Y')}).",
            notification_type="AGREEMENT",
            reference_type="rental_request",
            reference_id=rr.id,
            metadata_json={
                "property_id": contract.property_id,
                "property_name": prop_name,
                "agreement_id": ag.id,
                "rental_request_id": rr.id,
                "tenant_name": tenant_name,
                "primary_route": "/owner/rental-management?tab=requests",
                "actions": [
                    {"label": "Review Renewal Request", "action": "review_renewal", "route": "/owner/rental-management?tab=requests"},
                ],
            },
        )
    )
    db.commit()
    db.refresh(rr)
    from app.api.v1.rentals import _serialize_request
    return {"success": True, "message": "Agreement renewal request sent to owner", "data": _serialize_request(rr, db), "meta": {"agreement_status": ag.agreement_status}}


@router.post("/{agreement_id}/initiate-renewal")
def initiate_agreement_renewal(
    agreement_id: str,
    data: AgreementRenewalRequestCreate | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    """Owner initiates a renewal proposal with terms for the Tenant to review, accept, and sign."""
    ag = db.get(RentalAgreement, agreement_id)
    contract = db.get(RentalContract, ag.rental_contract_id) if ag else None
    if not ag or not contract:
        raise HTTPException(404, "Agreement not found")
    if user.role != "ADMIN" and contract.owner_id != user.id:
        raise HTTPException(403, "Only the property owner can initiate renewal")
    if ag.agreement_status in {"TERMINATED", "REJECTED", "DRAFT", "PENDING_TENANT_REVIEW", "PENDING_TENANT_SIGNATURE", "PENDING_OWNER_SIGNATURE"}:
        raise HTTPException(409, f"Cannot initiate renewal for agreement in status {ag.agreement_status}")

    existing_open = db.scalar(
        select(RentalRequest).where(
            RentalRequest.previous_agreement_id == ag.id,
            RentalRequest.request_type == "RENEWAL",
            RentalRequest.status.in_(["PENDING", "OWNER_ACCEPTED", "TERMS_UPDATED", "TENANT_ACCEPTED", "AGREEMENT_PENDING"]),
        )
    )
    if existing_open:
        raise HTTPException(409, "A renewal request for this agreement is already in progress")

    payload = data or AgreementRenewalRequestCreate()
    default_start = max(app_today(), ag.end_date + timedelta(days=1))
    prop = db.get(Property, contract.property_id)
    owner = db.get(User, contract.owner_id)
    rr = RentalRequest(
        property_id=contract.property_id,
        owner_id=contract.owner_id,
        tenant_id=contract.tenant_id,
        request_type="RENEWAL",
        previous_agreement_id=ag.id,
        previous_contract_id=contract.id,
        requested_rent=payload.requested_rent if payload.requested_rent is not None else contract.monthly_rent,
        security_deposit=payload.security_deposit if payload.security_deposit is not None else contract.security_deposit,
        rental_duration_months=payload.rental_duration_months or contract.rental_duration_months or 11,
        expected_move_in_date=payload.proposed_start_date or default_start,
        rent_due_day=payload.rent_due_day or contract.rent_due_day or 5,
        owner_notes=(payload.owner_notes or payload.additional_message or "").strip() or f"Owner proposed renewal for agreement {ag.agreement_number or ag.id}.",
        status="TERMS_UPDATED",
        terms_version=1,
        owner_responded_at=datetime.utcnow(),
    )
    db.add(rr)
    db.flush()

    record_agreement_status_change(
        db,
        ag,
        "RENEWAL_PENDING",
        actor_id=user.id,
        action_note="Owner initiated agreement renewal proposal",
    )

    prop_name = prop.title if prop else "Property"
    owner_name = owner.full_name if owner else "Property Owner"
    db.add(
        Notification(
            user_id=contract.tenant_id,
            recipient_role="TENANT",
            tenancy_id=contract.id,
            property_id=contract.property_id,
            agreement_id=ag.id,
            event_key="RENEWAL_TERMS_PROPOSED",
            title="Agreement renewal terms proposed",
            message=f"{owner_name} initiated a rental renewal for {prop_name}: INR {rr.requested_rent}/month for {rr.rental_duration_months} months starting {rr.expected_move_in_date.strftime('%d %B %Y')}. Please review and accept.",
            notification_type="AGREEMENT",
            reference_type="rental_request",
            reference_id=rr.id,
            metadata_json={
                "property_id": contract.property_id,
                "property_name": prop_name,
                "agreement_id": ag.id,
                "rental_request_id": rr.id,
                "primary_route": "/user/rentals?tab=rentals",
                "actions": [
                    {"label": "Review Renewal Terms", "action": "review_renewal", "route": "/user/rentals?tab=rentals"},
                ],
            },
        )
    )
    db.commit()
    db.refresh(rr)
    from app.api.v1.rentals import _serialize_request
    return {"success": True, "message": "Renewal terms sent to tenant for review", "data": _serialize_request(rr, db), "meta": {"agreement_status": ag.agreement_status}}

@router.post("/{agreement_id}/revise")
def revise_rental(agreement_id:str,structured_terms:dict,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Only the owner can revise")
    if a.agreement_status=="ACTIVE":raise HTTPException(409,"An active agreement cannot be revised in place")
    a.version+=1
    a.structured_terms=structured_terms
    a.owner_signature_status="PENDING"
    a.tenant_signature_status="PENDING"
    a.agreement_status="PENDING_TENANT_REVIEW"
    db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,
                          action=f"Agreement revised to version {a.version}",version=a.version))
    db.add(AgreementVersion(agreement_id=a.id,version=a.version,
                            draft_document_path=a.draft_document_path,content=structured_terms))
    db.add(Notification(user_id=r.tenant_id,title="Agreement revised",
                        message="A revised agreement version is ready for review.",
                        notification_type="AGREEMENT",reference_type="agreement",reference_id=a.id))
    db.commit();db.refresh(a)
    return {"success":True,"message":"Agreement revision created","data":out(a),"meta":{"version":a.version}}

@router.post("/{agreement_id}/upload")
async def upload(agreement_id:str,file:UploadFile=File(...),db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Not authorized")
    content=await file.read(10*1024*1024+1)
    detected_mime, _ = validate_document_bytes(content, file.content_type, allow_images=False, max_pdf_bytes=10*1024*1024)
    old_path = a.original_document_path
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"rental/{agreement_id}",
        filename=Path(file.filename or "agreement.pdf").name,
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=r.property_id,
        transaction_id=agreement_id,
    )
    a.original_document_path=stored.stored_ref
    a.agreement_status="DRAFT"
    db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="PDF uploaded"))
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(a)
    if old_path and old_path != stored.stored_ref:
        delete_stored_object(old_path)
    return {"success":True,"message":"Agreement PDF uploaded","data":out(a, db),"meta":None}

@router.post("/{agreement_id}/send")
def send(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Not authorized")
    transition(a,user.id,"Agreement sent","PENDING_TENANT_REVIEW",db)
    db.add(Notification(user_id=r.tenant_id,title="Agreement received",message="Please review the rental agreement",notification_type="AGREEMENT",reference_type="agreement",reference_id=a.id));db.commit()
    send_push_notification(db,r.tenant_id,"AGREEMENT","Agreement received",
                           "Please review the rental agreement",f"/user/documents?agreement={a.id}")
    return {"success":True,"message":"Agreement sent","data":out(a),"meta":None}

@router.post("/{agreement_id}/accept")
def accept(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.tenant_id!=user.id:raise HTTPException(403,"Only the tenant can accept")
    a.tenant_signature_status="ACCEPTED";transition(a,user.id,"Tenant accepted","PENDING_OWNER_SIGNATURE",db)
    return {"success":True,"message":"Agreement accepted; acceptance is not an electronic signature","data":out(a),"meta":None}

@router.post("/{agreement_id}/reject")
def reject(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.tenant_id!=user.id:raise HTTPException(403,"Only the tenant can reject")
    transition(a,user.id,"Tenant rejected","REJECTED",db)
    return {"success":True,"message":"Agreement rejected","data":out(a),"meta":None}

@router.post("/{agreement_id}/request-changes")
def changes(agreement_id:str,notes:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.tenant_id!=user.id:raise HTTPException(403,"Only the tenant can request changes")
    transition(a,user.id,f"Changes requested: {notes[:30]}","CHANGES_REQUESTED",db)
    return {"success":True,"message":"Changes requested","data":out(a),"meta":None}

@router.post("/{agreement_id}/upload-signed-copy")
@router.post("/{agreement_id}/upload-final")
async def signed(agreement_id:str,file:UploadFile=File(...),db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or user.id not in {r.owner_id,r.tenant_id}:raise HTTPException(403,"Not authorized")
    content=await file.read(10*1024*1024+1)
    detected_mime, _ = validate_document_bytes(content, file.content_type, allow_images=False, max_pdf_bytes=10*1024*1024)
    old_path = a.final_signed_document_path
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"rental-signed/{agreement_id}",
        filename=Path(file.filename or "signed-agreement.pdf").name,
        content=content,
        content_type=detected_mime,
        db=db,
        actor_id=user.id,
        property_id=r.property_id,
        transaction_id=agreement_id,
    )
    a.final_signed_document_path=stored.stored_ref
    a.agreement_status="PENDING_SIGNATURES"
    db.add(AgreementEvent(agreement_id=a.id,actor_id=user.id,action="Signed document uploaded"))
    commit_or_cleanup(db, stored.stored_ref)
    db.refresh(a)
    if old_path and old_path != stored.stored_ref:
        delete_stored_object(old_path)
    return {"success":True,"message":"Signed copy uploaded; legal validity is not asserted","data":out(a, db),"meta":None}

def _ensure_rental_agreement_document_path(
    db: Session,
    agreement: RentalAgreement,
    contract: RentalContract,
    actor_id: str,
) -> str:
    target_path = (
        agreement.final_signed_document_path
        or agreement.original_document_path
        or agreement.draft_document_path
    )
    if target_path:
        return target_path
    pdf_bytes = build_agreement_pdf_bytes(db, agreement, contract)
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"rental/{agreement.id}",
        filename=f"{agreement.agreement_number or agreement.id}-v{agreement.version}.pdf",
        content=pdf_bytes,
        content_type="application/pdf",
        db=db,
        actor_id=actor_id,
        property_id=contract.property_id,
        transaction_id=agreement.id,
    )
    agreement.draft_document_path = stored.stored_ref
    commit_or_cleanup(db, stored.stored_ref)
    return stored.stored_ref


@router.get("/{agreement_id}/signed-url")
def get_rental_agreement_signed_url(
    agreement_id: str,
    inline: bool = True,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    a = db.get(RentalAgreement, agreement_id)
    r = db.get(RentalContract, a.rental_contract_id) if a else None
    if not r or (user.role != "ADMIN" and user.id not in {r.owner_id, r.tenant_id}):
        raise HTTPException(403, "Not authorized")
    target_path = _ensure_rental_agreement_document_path(db, a, r, user.id)
    safe_name = Path(target_path).name.replace('"', "") or f"agreement-{agreement_id}.pdf"
    signed_url = get_signed_url_if_available(
        target_path,
        expires_in=300,
        download=False if inline else safe_name,
    )
    fallback_url = f"/api/v1/agreements/{agreement_id}/download?inline={'true' if inline else 'false'}"
    return {
        "success": True,
        "message": "Agreement access URL",
        "data": {
            "signed_url": signed_url,
            "fallback_url": fallback_url,
            "filename": safe_name,
            "expires_in": 300 if signed_url else None,
        },
        "meta": None,
    }


@router.get("/{agreement_id}/download")
def download(
    agreement_id: str,
    inline: bool = False,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    a = db.get(RentalAgreement, agreement_id)
    r = db.get(RentalContract, a.rental_contract_id) if a else None
    if not r or (user.role != "ADMIN" and user.id not in {r.owner_id, r.tenant_id}):
        raise HTTPException(403, "Not authorized")
    target_path = _ensure_rental_agreement_document_path(db, a, r, user.id)
    raw = read_stored_bytes(target_path)
    safe_name = Path(target_path).name.replace('"', "") or f"agreement-{agreement_id}.pdf"
    disposition = "inline" if inline else "attachment"
    return Response(
        content=raw,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_name}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )

@router.post("/sale")
def create_sale(data:SaleAgreementCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    prop=db.get(Property,data.property_id)
    buyer=db.get(User,data.buyer_id)
    if not prop or prop.owner_id!=user.id:raise HTTPException(403,"Only the property seller can create a sale agreement")
    if not buyer or buyer.role!="BUYER":raise HTTPException(422,"Buyer account is required")
    agreement_number=f"SALE-{datetime.utcnow().strftime('%Y%m%d')}-{hashlib.sha1(os.urandom(8)).hexdigest()[:8].upper()}"
    agreement=SaleAgreement(property_id=prop.id,seller_id=user.id,buyer_id=buyer.id,
                            agreement_number=agreement_number,structured_terms=data.model_dump(mode="json"),
                            agreement_status="DRAFT")
    db.add(agreement);db.flush()
    db.add(Notification(user_id=buyer.id,title="Sale agreement draft",
                        message=f"A sale agreement for {prop.title} is ready for review.",
                        notification_type="AGREEMENT",reference_type="sale_agreement",reference_id=agreement.id))
    db.add(AuditLog(actor_id=user.id,action="Sale agreement created",
                    entity_type="sale_agreement",entity_id=agreement.id,
                    details="Sale agreement draft created"))
    db.commit();db.refresh(agreement)
    return {"success":True,"message":"Sale agreement created","data":out(agreement),"meta":None}

@router.get("/sale/{agreement_id}/generate-pdf")
def generate_sale_pdf(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(SaleAgreement,agreement_id)
    if not a or user.id not in {a.seller_id,a.buyer_id}:raise HTTPException(404,"Sale agreement not found")
    prop=db.get(Property,a.property_id);seller=db.get(User,a.seller_id);buyer=db.get(User,a.buyer_id)
    terms=a.structured_terms or {}
    signatures=db.scalars(select(SaleAgreementSignature).where(
        SaleAgreementSignature.agreement_id==agreement_id,
        SaleAgreementSignature.agreement_version==a.version)).all()
    seller_signature=next((item.signature_path for item in signatures if item.role=="seller"),None)
    buyer_signature=next((item.signature_path for item in signatures if item.role=="buyer"),None)
    seller_signed=next((item.signed_at for item in signatures if item.role=="seller"),None)
    buyer_signed=next((item.signed_at for item in signatures if item.role=="buyer"),None)
    pdf=sale_agreement_pdf({
        "agreement_number":a.agreement_number,"version":a.version,
        "seller_name":seller.full_name if seller else "",
        "seller_phone":seller.phone if seller else "",
        "buyer_name":buyer.full_name if buyer else "",
        "buyer_phone":buyer.phone if buyer else "",
        "property_address":prop.full_address or prop.address or "" if prop else "",
        "property_type":prop.property_type if prop else "",
        "property_area":str(prop.area_sqft) if prop and prop.area_sqft else "",
        "property_description":prop.description if prop else "",
        "seller_signature_path":seller_signature,
        "buyer_signature_path":buyer_signature,
        "seller_signed_at":seller_signed.isoformat(sep=" ") if seller_signed else "",
        "buyer_signed_at":buyer_signed.isoformat(sep=" ") if buyer_signed else "",
        "document_hash":a.document_hash,
        **terms,
    })
    stored = upload_bytes(
        logical_bucket=BUCKET_AGREEMENT_DOCUMENTS,
        scope_id=f"sale/{agreement_id}",
        filename=f"sale-agreement-v{a.version}.pdf",
        content=pdf,
        content_type="application/pdf",
        db=db,
        actor_id=user.id,
        property_id=a.property_id,
        transaction_id=agreement_id,
    )
    a.draft_document_path=stored.stored_ref
    commit_or_cleanup(db, stored.stored_ref)
    return Response(content=pdf,media_type="application/pdf",
                    headers={"Content-Disposition":f'attachment; filename="sale-agreement-{agreement_id}-v{a.version}.pdf"'})


@router.get("/sale/{agreement_id}/signed-url")
def get_sale_agreement_signed_url(
    agreement_id: str,
    inline: bool = True,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    a = db.get(SaleAgreement, agreement_id)
    if not a or (user.role != "ADMIN" and user.id not in {a.seller_id, a.buyer_id}):
        raise HTTPException(403, "Not authorized")
    target = a.final_document_path or a.draft_document_path
    if not target:
        raise HTTPException(404, "No sale agreement PDF stored yet")
    safe_name = f"{a.agreement_number or agreement_id}-v{a.version}.pdf"
    signed_url = get_signed_url_if_available(
        target,
        expires_in=300,
        download=False if inline else safe_name,
    )
    fallback_url = f"/api/v1/agreements/sale/{agreement_id}/download?inline={'true' if inline else 'false'}"
    return {
        "success": True,
        "message": "Sale agreement access URL",
        "data": {
            "signed_url": signed_url,
            "fallback_url": fallback_url,
            "filename": safe_name,
            "expires_in": 300 if signed_url else None,
        },
        "meta": None,
    }


@router.get("/sale/{agreement_id}/download")
def download_sale_pdf(
    agreement_id: str,
    inline: bool = False,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    a = db.get(SaleAgreement, agreement_id)
    if not a or (user.role != "ADMIN" and user.id not in {a.seller_id, a.buyer_id}):
        raise HTTPException(404, "Sale agreement not found")
    target = a.final_document_path or a.draft_document_path
    if not target:
        raise HTTPException(404, "No sale agreement PDF stored yet")
    try:
        raw = read_stored_bytes(target)
    except HTTPException:
        if a.draft_document_path and target != a.draft_document_path:
            raw = read_stored_bytes(a.draft_document_path)
        else:
            raise
    safe_name = f"{a.agreement_number or agreement_id}-v{a.version}.pdf"
    disposition = "inline" if inline else "attachment"
    return Response(
        content=raw,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_name}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )

@router.post("/sale/{agreement_id}/send")
def send_sale(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(SaleAgreement,agreement_id)
    if not a or a.seller_id!=user.id:raise HTTPException(403,"Only the seller can send")
    a.agreement_status="PENDING_BUYER_REVIEW"
    db.add(Notification(user_id=a.buyer_id,title="Sale agreement for review",
                        message="The seller sent the sale agreement for your review.",
                        notification_type="AGREEMENT",reference_type="sale_agreement",reference_id=a.id))
    db.commit();db.refresh(a)
    send_push_notification(db,a.buyer_id,"AGREEMENT","Sale agreement for review",
                           "The seller sent the sale agreement for your review.",
                           f"/user/documents?sale={a.id}")
    return {"success":True,"message":"Sale agreement sent","data":out(a),"meta":None}

@router.post("/sale/{agreement_id}/request-changes")
def sale_changes(agreement_id:str,notes:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(SaleAgreement,agreement_id)
    if not a or a.buyer_id!=user.id:raise HTTPException(403,"Only the buyer can request changes")
    a.change_request=notes[:2000];a.agreement_status="CHANGES_REQUESTED"
    db.commit();db.refresh(a)
    return {"success":True,"message":"Sale agreement changes requested","data":out(a),"meta":None}

@router.post("/sale/{agreement_id}/reject")
def reject_sale(agreement_id:str,reason:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(SaleAgreement,agreement_id)
    if not a or user.id not in {a.seller_id,a.buyer_id}:raise HTTPException(403,"Not authorized")
    a.rejection_reason=reason[:2000];a.agreement_status="REJECTED"
    db.commit();db.refresh(a)
    return {"success":True,"message":"Sale agreement rejected","data":out(a),"meta":None}

@router.post("/sale/{agreement_id}/sign")
def sign_sale(agreement_id:str,data:SaleAgreementSignatureCreate,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(SaleAgreement,agreement_id)
    if not a:raise HTTPException(404,"Sale agreement not found")
    if data.expected_version!=a.version:raise HTTPException(409,"Agreement terms changed; review the latest version")
    if user.id not in {a.seller_id,a.buyer_id}:raise HTTPException(403,"Only the seller and buyer can sign")
    if a.agreement_status in {"SIGNED","REGISTRATION_PENDING","REGISTERED","CANCELLED","REJECTED"}:
        raise HTTPException(409,"Sale agreement is finalized or closed")
    role="seller" if user.id==a.seller_id else "buyer"
    existing=db.scalar(select(SaleAgreementSignature).where(
        SaleAgreementSignature.agreement_id==agreement_id,
        SaleAgreementSignature.user_id==user.id,
        SaleAgreementSignature.agreement_version==a.version))
    if existing:raise HTTPException(409,"This party has already signed this agreement version")

    signature_path=save_signature_png(agreement_id,role,user.id,a.version,data.signature_png,db=db,property_id=a.property_id)
    db.add(SaleAgreementSignature(agreement_id=agreement_id,user_id=user.id,role=role,
                                  agreement_version=a.version,signature_path=signature_path))
    if role=="seller":
        a.seller_signature_status="SIGNED";a.seller_signed_at=datetime.utcnow()
        a.agreement_status="PENDING_BUYER_SIGNATURE"
        db.add(Notification(user_id=a.buyer_id,title="Seller signed the sale agreement",
                            message="The seller signed the sale agreement. Please review and sign.",
                            notification_type="AGREEMENT",reference_type="sale_agreement",reference_id=a.id))
    else:
        a.buyer_signature_status="SIGNED";a.buyer_signed_at=datetime.utcnow()
        a.agreement_status="PENDING_SELLER_SIGNATURE"
        db.add(Notification(user_id=a.seller_id,title="Buyer signed the sale agreement",
                            message="The buyer signed the sale agreement.",
                            notification_type="AGREEMENT",reference_type="sale_agreement",reference_id=a.id))

    db.flush()
    if a.seller_signature_status=="SIGNED" and a.buyer_signature_status=="SIGNED":
        payload={"agreement_id":a.id,"version":a.version,"seller":a.seller_id,"buyer":a.buyer_id,
                 "seller_signed_at":a.seller_signed_at.isoformat(),"buyer_signed_at":a.buyer_signed_at.isoformat()}
        a.document_hash=hashlib.sha256(str(payload).encode("utf-8")).hexdigest()
        a.agreement_status="SIGNED"
        a.final_document_path=f"private-signatures/sale/{agreement_id}/final-v{a.version}.pdf"
        for signature in db.scalars(select(SaleAgreementSignature).where(
            SaleAgreementSignature.agreement_id==agreement_id,
            SaleAgreementSignature.agreement_version==a.version)).all():
            signature.document_hash=a.document_hash
        prop = db.get(Property, a.property_id)
        if prop and prop.status != "SOLD":
            prop.status = "SOLD"
            terms = a.structured_terms if isinstance(a.structured_terms, dict) else {}
            agreed_price = float(terms.get("sale_price") or prop.selling_price or 0)
            sale_tx = db.scalar(select(SaleTransaction).where(SaleTransaction.property_id == prop.id))
            if sale_tx:
                prev_status = sale_tx.transaction_status
                sale_tx.transaction_status = "COMPLETED"
                sale_tx.registration_status = "COMPLETED"
                sale_tx.handover_date = sale_tx.handover_date or date.today()
                db.add(SaleStatusHistory(sale_transaction_id=sale_tx.id, actor_id=user.id, previous_status=prev_status, new_status="COMPLETED"))
            else:
                sale_tx = SaleTransaction(
                    property_id=prop.id,
                    seller_id=a.seller_id,
                    buyer_id=a.buyer_id,
                    agreed_sale_price=max(agreed_price, 0),
                    advance_amount=max(agreed_price, 0),
                    balance_amount=0,
                    handover_date=date.today(),
                    transaction_status="COMPLETED",
                    registration_status="COMPLETED",
                )
                db.add(sale_tx)
                db.flush()
                db.add(SaleStatusHistory(sale_transaction_id=sale_tx.id, actor_id=user.id, previous_status="DRAFT", new_status="COMPLETED"))
            if agreed_price > 0:
                db.add(OwnerIncomeRecord(owner_id=prop.owner_id, property_id=prop.id, amount=agreed_price, transaction_date=date.today()))
            db.add(Notification(user_id=a.seller_id, title="Property sale finalized (SOLD)", message=f"{prop.title} is now permanently marked as SOLD.", notification_type="AGREEMENT", reference_type="property", reference_id=prop.id))
            db.add(Notification(user_id=a.buyer_id, title="Sale agreement completed (SOLD)", message=f"Both parties signed the sale agreement for {prop.title}. The property is now marked SOLD.", notification_type="AGREEMENT", reference_type="property", reference_id=prop.id))
    db.commit();db.refresh(a)
    return {"success":True,"message":"Sale agreement signature saved","data":out(a),
            "meta":{"status":a.agreement_status,"document_hash":a.document_hash}}

@router.post("/{agreement_id}/renew")
def renew(agreement_id:str,new_end_date:date,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Not authorized")
    a.end_date=new_end_date;transition(a,user.id,"Agreement renewed","ACTIVE",db)
    return {"success":True,"message":"Agreement renewed","data":out(a),"meta":None}

@router.post("/{agreement_id}/terminate")
def terminate(agreement_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    a=db.get(RentalAgreement,agreement_id);r=db.get(RentalContract,a.rental_contract_id) if a else None
    if not r or r.owner_id!=user.id:raise HTTPException(403,"Not authorized")
    transition(a,user.id,"Agreement terminated","TERMINATED",db)
    return {"success":True,"message":"Agreement terminated","data":out(a),"meta":None}
