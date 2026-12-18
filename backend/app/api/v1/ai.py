import json
import hashlib
import logging
from io import BytesIO
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.ai.agreement.analyzer import AgreementDocumentError, analyze_pdf_bytes
from app.ai.assistant.assistant_service import answer as ask_ollama
from app.ai.image_comparison.comparison import ImageValidationError, compare_images
from app.ai.maintenance.predict import load_model, model_metadata, predict_maintenance
from app.ai.maintenance.train import evaluate_saved_model, train_models
from app.ai.rate_limit import enforce_ai_limit
from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models.core import (
    AIPrediction,
    MaintenanceRequest,
    Payment,
    Property,
    RentalAgreement,
    RentalContract,
)
from app.schemas.ai import AssistantRequest, MaintenancePredictionRequest

router = APIRouter()
logger = logging.getLogger(__name__)
settings = get_settings()
MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_CSV_BYTES = 10 * 1024 * 1024


def _success(message: str, data):
    return {"success": True, "message": message, "data": data, "meta": None}


def _json_dict(value: str | None) -> dict:
    try:
        result = json.loads(value or "{}")
        return result if isinstance(result, dict) else {}
    except (TypeError, json.JSONDecodeError):
        return {}


def _property_access(db: Session, property_id: str, user) -> Property:
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(404, "Property not found")
    if prop.owner_id == user.id:
        return prop
    active_contract = db.scalar(select(RentalContract.id).where(
        RentalContract.property_id == prop.id,
        RentalContract.tenant_id == user.id,
        RentalContract.contract_status == "ACTIVE",
    ).limit(1))
    if active_contract:
        return prop
    raise HTTPException(403, "You do not have access to this property's AI data")


def _agreement_access(db: Session, agreement_id: str, user) -> RentalAgreement:
    agreement = db.get(RentalAgreement, agreement_id)
    contract = db.get(RentalContract, agreement.rental_contract_id) if agreement else None
    if not contract or user.id not in {contract.owner_id, contract.tenant_id}:
        raise HTTPException(404, "Agreement not found or unauthorized")
    return agreement


def _save_prediction(
    db: Session,
    user_id: str,
    prediction_type: str,
    inputs: dict,
    result: dict,
    model_version: str | None = None,
) -> AIPrediction:
    row = AIPrediction(
        user_id=user_id,
        prediction_type=prediction_type,
        input_summary=json.dumps(inputs, separators=(",", ":"), ensure_ascii=False),
        result_json=json.dumps(result, separators=(",", ":"), ensure_ascii=False),
        model_version=model_version,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _serialize_prediction(row: AIPrediction) -> dict:
    result = _json_dict(row.result_json)
    result.pop("diff_image_base64", None)
    return {
        "id": row.id,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "prediction_type": row.prediction_type,
        "result": result,
        "model_version": row.model_version,
    }


def _public_model_report(report: dict) -> dict:
    public = dict(report)
    public.pop("model_file_location", None)
    return public


def _get_prediction(db: Session, prediction_id: str, user, prediction_type: str) -> AIPrediction:
    row = db.get(AIPrediction, prediction_id)
    if not row or row.prediction_type != prediction_type:
        raise HTTPException(404, "AI result not found")
    inputs = _json_dict(row.input_summary)
    if row.user_id != user.id:
        property_id = inputs.get("property_id")
        if not property_id:
            raise HTTPException(404, "AI result not found")
        _property_access(db, property_id, user)
    return row


@router.post("/maintenance/predict")
def maintenance_predict(
    payload: MaintenancePredictionRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    enforce_ai_limit(user.id, "maintenance_predict", 30)
    features = payload.model_dump(exclude={"property_id"})
    if payload.property_id:
        prop = _property_access(db, payload.property_id, user)
        features["property_type"] = prop.property_type
    if model_metadata() is None:
        raise HTTPException(503, "Maintenance model is unavailable; train and load a model first")
    try:
        result = predict_maintenance(features)
    except Exception as exc:
        logger.exception("Maintenance model inference failed")
        raise HTTPException(503, "Maintenance prediction is temporarily unavailable") from exc
    version = result["model"]["model_version"]
    row = _save_prediction(
        db, user.id, "maintenance",
        {"features": features, "property_id": payload.property_id},
        result, version,
    )
    logger.info("Saved maintenance AI result %s for user %s", row.id, user.id)
    return _success("Maintenance risk estimate generated", {**result, "prediction_id": row.id})


@router.post("/maintenance/train")
def maintenance_train(
    file: UploadFile = File(...),
    dataset_version: str = Form(default="csv-v1", min_length=1, max_length=80),
    db: Session = Depends(get_db),
    user=Depends(require_role("ADMIN")),
):
    enforce_ai_limit(user.id, "maintenance_train", 1, 3600)
    if not file.filename or Path(file.filename).suffix.lower() != ".csv":
        raise HTTPException(415, "Upload a CSV file")
    if file.content_type not in {"text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"}:
        raise HTTPException(415, "Upload a CSV file")
    content = file.file.read(MAX_CSV_BYTES + 1)
    if not content or len(content) > MAX_CSV_BYTES:
        raise HTTPException(413, "CSV must be non-empty and no larger than 10 MB")
    try:
        frame = pd.read_csv(BytesIO(content))
        if len(frame) > 100_000:
            raise ValueError("CSV cannot exceed 100,000 rows")
        report = train_models(
            frame,
            output_dir=settings.ai_model_path,
            dataset_version=dataset_version,
            synthetic=False,
        )
        load_model(settings.ai_model_path)
        db.add(AIPrediction(
            user_id=user.id,
            prediction_type="maintenance_evaluation",
            input_summary=json.dumps({
                "dataset_version": report["dataset_version"],
                "synthetic_data": report["synthetic_data"],
            }),
            result_json=json.dumps(report, separators=(",", ":")),
            model_version=report["model_version"],
        ))
        db.commit()
    except (UnicodeDecodeError, pd.errors.ParserError, ValueError) as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        logger.exception("Admin training request failed")
        raise HTTPException(500, "Training could not be completed") from exc
    logger.info("Maintenance model trained by admin %s: %s", user.id, report["model_version"])
    return _success("Maintenance model trained and loaded", _public_model_report(report))


@router.get("/maintenance/model-performance")
def maintenance_performance(user=Depends(get_current_user)):
    if model_metadata() is None:
        return _success("Maintenance model is unavailable", {
            "status": "MODEL_UNAVAILABLE",
            "metrics": None,
        })
    try:
        report = evaluate_saved_model(settings.ai_model_path)
    except (OSError, ValueError, json.JSONDecodeError):
        return _success("Evaluation report is unavailable", {
            "status": "REPORT_UNAVAILABLE",
            "model": model_metadata(),
            "metrics": None,
        })
    logger.info("Model evaluation report accessed by user %s", user.id)
    return _success("Persisted model evaluation (holdout data)", _public_model_report(report))


@router.get("/maintenance/history")
def maintenance_history(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    rows = db.scalars(select(AIPrediction).where(
        AIPrediction.user_id == user.id,
        AIPrediction.prediction_type == "maintenance",
    ).order_by(desc(AIPrediction.created_at)).limit(100)).all()
    return _success("Maintenance prediction history", [_serialize_prediction(row) for row in rows])


@router.post("/agreement/analyze")
def agreement_analyze(
    file: UploadFile = File(...),
    agreement_id: str | None = Form(default=None, max_length=36),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    enforce_ai_limit(user.id, "agreement_analyze", 10)
    if file.content_type != "application/pdf":
        raise HTTPException(415, "A PDF file is required")
    content = file.file.read(MAX_PDF_BYTES + 1)
    if not content or len(content) > MAX_PDF_BYTES:
        raise HTTPException(413, "PDF must be non-empty and no larger than 10 MB")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(415, "Uploaded file does not have a valid PDF signature")
    if agreement_id:
        _agreement_access(db, agreement_id, user)
    try:
        result = analyze_pdf_bytes(content)
    except AgreementDocumentError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        logger.exception("Agreement analysis failed")
        raise HTTPException(422, "Agreement could not be analyzed") from exc
    result["agreement_id"] = agreement_id
    row = _save_prediction(
        db, user.id, "agreement",
        {"agreement_id": agreement_id, "document_sha256": hashlib.sha256(content).hexdigest()},
        result, "agreement-regex-v1",
    )
    result["analysis_id"] = row.id
    logger.info("Saved agreement AI analysis %s for user %s", row.id, user.id)
    return _success("Informational agreement extraction completed", result)


def _latest_agreement_analysis(db: Session, agreement_id: str, user) -> tuple[AIPrediction, dict]:
    direct = db.get(AIPrediction, agreement_id)
    if direct and direct.prediction_type == "agreement" and direct.user_id == user.id:
        return direct, _json_dict(direct.result_json)
    agreement = db.get(RentalAgreement, agreement_id)
    if agreement:
        _agreement_access(db, agreement_id, user)
        candidates = db.scalars(select(AIPrediction).where(
            AIPrediction.prediction_type == "agreement",
            AIPrediction.input_summary.like(f'%"agreement_id":"{agreement_id}"%'),
        ).order_by(desc(AIPrediction.created_at))).all()
        for candidate in candidates:
            if _json_dict(candidate.input_summary).get("agreement_id") == agreement_id:
                return candidate, _json_dict(candidate.result_json)
        raise HTTPException(404, "Agreement analysis not found")
    raise HTTPException(404, "Agreement analysis not found")


@router.get("/agreement/{agreement_id}/analysis")
def agreement_analysis(agreement_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row, result = _latest_agreement_analysis(db, agreement_id, user)
    result["analysis_id"] = row.id
    return _success("Agreement analysis", result)


@router.get("/agreement/{agreement_id}/summary")
def agreement_summary(agreement_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row, result = _latest_agreement_analysis(db, agreement_id, user)
    return _success("Agreement summary", {
        "analysis_id": row.id,
        "agreement_id": result.get("agreement_id"),
        "summary": result.get("summary"),
        "missing_information": result.get("missing_information", []),
        "risk_level": result.get("risk_level"),
        "expiry": result.get("expiry"),
        "disclaimer": result.get("disclaimer"),
    })


@router.post("/inspection/compare")
def inspection_compare(
    before: UploadFile = File(...),
    after: UploadFile = File(...),
    property_id: str | None = Form(default=None, max_length=36),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    enforce_ai_limit(user.id, "inspection_compare", 10)
    allowed_mimes = {"image/jpeg", "image/png", "image/webp"}
    if before.content_type not in allowed_mimes or after.content_type not in allowed_mimes:
        raise HTTPException(415, "Before and after images must be JPEG, PNG, or WebP")
    if property_id:
        _property_access(db, property_id, user)
    before_bytes = before.file.read(MAX_CSV_BYTES + 1)
    after_bytes = after.file.read(MAX_CSV_BYTES + 1)
    if len(before_bytes) > MAX_CSV_BYTES or len(after_bytes) > MAX_CSV_BYTES:
        raise HTTPException(413, "Each image must be no larger than 10 MB")
    try:
        result = compare_images(before_bytes, after_bytes, before.content_type, after.content_type)
    except ImageValidationError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        logger.exception("Image comparison failed")
        raise HTTPException(422, "Images could not be compared") from exc
    row = _save_prediction(
        db, user.id, "inspection",
        {"property_id": property_id, "image_references": result["image_references"]},
        result, "ssim-ecc-v1",
    )
    result["inspection_id"] = row.id
    logger.info("Saved photo comparison %s for user %s", row.id, user.id)
    return _success("Photo comparison completed; manual review is required for changes", result)


@router.get("/inspection/{inspection_id}/result")
def inspection_result(inspection_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row = _get_prediction(db, inspection_id, user, "inspection")
    result = _json_dict(row.result_json)
    result["inspection_id"] = row.id
    return _success("Inspection comparison result", result)


@router.get("/inspection/history")
def inspection_history(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = db.scalars(select(AIPrediction).where(
        AIPrediction.user_id == user.id,
        AIPrediction.prediction_type == "inspection",
    ).order_by(desc(AIPrediction.created_at)).limit(100)).all()
    return _success("Photo comparison history", [_serialize_prediction(row) for row in rows])


@router.post("/assistant/ask")
async def assistant_ask(
    payload: AssistantRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in {"OWNER", "TENANT"}:
        raise HTTPException(403, "The assistant is available only to an authorized owner or tenant")
    enforce_ai_limit(user.id, "assistant_ask", 20)
    prop = _property_access(db, payload.property_id, user)
    contracts = db.scalars(select(RentalContract).where(
        RentalContract.property_id == prop.id,
        (RentalContract.owner_id == user.id) if user.role == "OWNER" else
        (RentalContract.tenant_id == user.id),
    ).order_by(desc(RentalContract.created_at)).limit(5)).all()
    maintenance = db.scalars(select(MaintenanceRequest).where(
        MaintenanceRequest.property_id == prop.id,
        (MaintenanceRequest.owner_id == user.id) if user.role == "OWNER" else
        (MaintenanceRequest.tenant_id == user.id),
    ).order_by(desc(MaintenanceRequest.created_at)).limit(10)).all()
    payments = db.scalars(select(Payment).where(
        Payment.property_id == prop.id,
        (Payment.owner_id == user.id) if user.role == "OWNER" else (Payment.tenant_id == user.id),
    ).order_by(desc(Payment.payment_date)).limit(12)).all()
    context = {
        "property": {"title": prop.title, "type": prop.property_type, "city": prop.city},
        "rental_contracts": [{
            "monthly_rent": float(item.monthly_rent),
            "start_date": item.start_date.isoformat(),
            "end_date": item.end_date.isoformat(),
            "status": item.contract_status,
        } for item in contracts],
        "maintenance": [{
            "category": item.category,
            "status": item.status,
            "priority": item.priority,
            "cost": float(item.actual_cost) if item.actual_cost is not None else None,
        } for item in maintenance],
        "payments": [{
            "amount": float(item.amount),
            "payment_date": item.payment_date.isoformat(),
            "status": item.payment_status,
        } for item in payments],
    }
    result = await ask_ollama(
        payload.question, context, settings.ollama_url, settings.ollama_model
    )
    return _success("Local property assistant", result)
