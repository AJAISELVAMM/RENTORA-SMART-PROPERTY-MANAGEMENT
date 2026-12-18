import io
import asyncio
import uuid

import pymupdf as fitz
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
import pytest

from app.main import app
from app.models.core import User
from app.utils.security import hash_password
from app.ai.agreement.analyzer import AgreementDocumentError, analyze_pdf_bytes
from app.ai.image_comparison.comparison import ImageValidationError, compare_images
from app.ai.maintenance.dataset import create_synthetic_dataset, validate_training_data
from app.ai.maintenance.predict import model_metadata, predict_maintenance
from app.ai.maintenance.train import train_models
from app.ai.assistant.assistant_service import answer as ask_ollama
from tests.test_auth import TestingSession, client


def _token(role="OWNER"):
    email = f"ai-{uuid.uuid4().hex}@example.com"
    password = "StrongPass123!"
    registered = client.post("/api/v1/auth/register", json={
        "full_name": "AI Test User",
        "email": email,
        "password": password,
        "role": "TENANT" if role == "OWNER" else role,
    })
    assert registered.status_code == 200
    assert registered.json()["data"]["is_verified"] is True
    if role == "OWNER":
        admin_email = f"ai-admin-{uuid.uuid4().hex}@example.com"
        db = TestingSession()
        db.add(User(
            full_name="AI Test Admin",
            email=admin_email,
            password_hash=hash_password(password),
            role="ADMIN",
            is_verified=True,
        ))
        db.commit()
        db.close()
        admin_login = client.post("/api/v1/auth/login", json={"email": admin_email, "password": password})
        admin_token = admin_login.json()["data"]["access_token"]
        response = client.put(
            f"/api/v1/admin/users/{registered.json()['data']['id']}/role",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"role": "OWNER"},
        )
        assert response.status_code == 200
    login = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return login.json()["data"]["access_token"]


def _pdf(text: str) -> bytes:
    document = fitz.open()
    page = document.new_page()
    page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def _png(color: tuple[int, int, int], size=(128, 128), rectangle=False) -> bytes:
    image = Image.new("RGB", size, color)
    if rectangle:
        ImageDraw.Draw(image).rectangle((35, 35, 90, 90), fill=(0, 0, 255))
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def test_00_maintenance_classifier_loads_at_application_startup():
    with TestClient(app):
        assert model_metadata()
        result = predict_maintenance({
            "property_type": "Apartment",
            "property_age": 14,
            "maintenance_category": "PLUMBING",
            "previous_maintenance_count": 2,
            "previous_complaint_count": 1,
            "days_since_last_maintenance": 200,
            "issue_frequency": 0.8,
            "priority": "MEDIUM",
            "equipment_age": 6,
            "previous_repair_cost": 12000,
        })
        assert result["risk_level"] in {"LOW", "MODERATE", "HIGH"}
        assert 0 <= result["risk_score"] <= 100
        assert abs(sum(result["class_probabilities"].values()) - 1) < 0.01
        assert result["model"]["synthetic_data"] is True


def test_dataset_validation_rejects_bad_labels_and_missing_features():
    frame = create_synthetic_dataset(150)
    invalid = frame.copy()
    invalid.loc[0, "property_age"] = -1
    with pytest.raises(ValueError, match="cannot be negative"):
        validate_training_data(invalid)
    with pytest.raises(ValueError, match="missing required columns"):
        validate_training_data(frame.drop(columns=["risk_level"]))


def test_reusable_csv_training_writes_real_evaluation_metrics(tmp_path):
    frame = create_synthetic_dataset(300)
    report = train_models(frame, tmp_path, dataset_version="synthetic-test", synthetic=True)
    assert report["synthetic_data"] is True
    assert report["test_count"] > 0
    assert 0 <= report["metrics"]["risk_level"]["accuracy"] <= 1
    assert (tmp_path / "model.joblib").is_file()
    assert (tmp_path / "evaluation_report.json").is_file()


def test_agreement_extraction_returns_only_labeled_facts_and_handles_bad_dates():
    text = (
        "Residential Rental Agreement\nOwner Name: Alex Owner\nTenant Name: Sam Tenant\n"
        "Property Address: 10 Main Street, Pune\nMonthly Rent: INR 12,000\n"
        "Security Deposit: INR 36,000\nStart Date: 01/01/2026\nEnd Date: 99/99/2026\n"
        "Notice Period: 30 days\nMaintenance Responsibilities: Tenant shall report repairs.\n"
    )
    result = analyze_pdf_bytes(_pdf(text))
    assert result["agreement_type"] == "Residential"
    assert result["owner_name"] == "Alex Owner"
    assert result["monthly_rent"] == 12000
    assert result["start_date"] == "2026-01-01"
    assert result["end_date"] is None
    assert "end_date" in result["missing_information"]
    with pytest.raises(AgreementDocumentError):
        analyze_pdf_bytes(b"")


def test_scanned_pdf_uses_ocr_fallback_or_reports_its_limitation():
    image = Image.new("RGB", (800, 200), "white")
    ImageDraw.Draw(image).text((20, 40), "Rental Agreement Owner Name: Ada", fill="black")
    image_bytes = io.BytesIO()
    image.save(image_bytes, format="PNG")
    document = fitz.open()
    page = document.new_page(width=800, height=200)
    page.insert_image(page.rect, stream=image_bytes.getvalue())
    content = document.tobytes()
    document.close()
    result = analyze_pdf_bytes(content)
    assert result["scanned_pdf"] is True
    assert result["extraction_source"] == "ocr"


def test_photo_comparison_handles_same_and_different_dimensions():
    same = _png((220, 220, 220))
    result = compare_images(same, same, "image/png", "image/png")
    assert result["similarity_score"] > 95
    assert result["change_level"] == "NO_SIGNIFICANT_CHANGE"
    changed = compare_images(same, _png((255, 255, 255), size=(160, 96), rectangle=True))
    assert changed["input_dimensions"]["after"] == {"width": 160, "height": 96}
    assert changed["change_level"] in {"MINOR", "MAJOR"}
    assert changed["requires_manual_review"] is True
    assert changed["diff_image_base64"]


def test_photo_comparison_rejects_empty_and_unsupported_files():
    with pytest.raises(ImageValidationError):
        compare_images(b"", b"not-an-image")
    with pytest.raises(ImageValidationError):
        compare_images(b"unsupported", b"unsupported")


def test_ollama_assistant_is_unavailable_without_a_local_service():
    result = asyncio.run(ask_ollama(
        "How much is rent?",
        {"rental_contracts": []},
        "http://127.0.0.1:1",
        "llama3.2",
    ))
    assert result["status"] == "unavailable"
    remote = asyncio.run(ask_ollama(
        "Question",
        {},
        "http://example.invalid:11434",
        "llama3.2",
    ))
    assert remote["status"] == "unavailable"


def test_ai_endpoints_require_auth_and_save_user_scoped_history():
    assert client.get("/api/v1/ai/maintenance/history").status_code == 401
    headers = {"Authorization": f"Bearer {_token()}"}
    prediction = client.post("/api/v1/ai/maintenance/predict", headers=headers, json={
        "property_age": -1,
    })
    assert prediction.status_code == 422
    prediction = client.post("/api/v1/ai/maintenance/predict", headers=headers, json={
        "property_age": 12,
        "maintenance_category": "PLUMBING",
    })
    assert prediction.status_code == 200
    result_id = prediction.json()["data"]["prediction_id"]
    history = client.get("/api/v1/ai/maintenance/history", headers=headers)
    assert history.status_code == 200
    assert any(item["id"] == result_id for item in history.json()["data"])


def test_property_ownership_and_admin_training_permissions_are_enforced():
    owner_headers = {"Authorization": f"Bearer {_token()}"}
    other_headers = {"Authorization": f"Bearer {_token()}"}
    created = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={"title": "AI private property", "purpose": "RENT", "city": "Pune"},
    )
    assert created.status_code == 200
    property_id = created.json()["data"]["id"]
    denied = client.post(
        "/api/v1/ai/maintenance/predict",
        headers=other_headers,
        json={"property_id": property_id},
    )
    assert denied.status_code == 403
    training = client.post(
        "/api/v1/ai/maintenance/train",
        headers=owner_headers,
        files={"file": ("data.csv", b"not,a,dataset\n", "text/csv")},
    )
    assert training.status_code == 403


def test_agreement_and_inspection_endpoints_persist_results():
    headers = {"Authorization": f"Bearer {_token()}"}
    pdf_content = _pdf("Residential Agreement\nMonthly Rent: INR 15000\nStart Date: 2026-01-01")
    response = client.post(
        "/api/v1/ai/agreement/analyze",
        headers=headers,
        files={"file": ("agreement.pdf", pdf_content, "application/pdf")},
    )
    assert response.status_code == 200
    analysis_id = response.json()["data"]["analysis_id"]
    fetched = client.get(f"/api/v1/ai/agreement/{analysis_id}/analysis", headers=headers)
    assert fetched.status_code == 200

    image = _png((200, 200, 200))
    comparison = client.post(
        "/api/v1/ai/inspection/compare",
        headers=headers,
        files={
            "before": ("before.png", image, "image/png"),
            "after": ("after.png", image, "image/png"),
        },
    )
    assert comparison.status_code == 200
    inspection_id = comparison.json()["data"]["inspection_id"]
    fetched_result = client.get(
        f"/api/v1/ai/inspection/{inspection_id}/result", headers=headers
    )
    assert fetched_result.status_code == 200
    assert fetched_result.json()["data"]["similarity_score"] > 95
