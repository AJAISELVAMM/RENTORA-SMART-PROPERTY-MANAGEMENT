from datetime import date

from app.schemas.maintenance import MaintenanceCreate, WorkerAssignment
from app.schemas.notification import NotificationPreferences
from app.utils.pdf_generator import rental_agreement_pdf
from app.schemas.agreement import AgreementSignatureCreate, SaleAgreementSignatureCreate
from base64 import b64encode


def test_maintenance_photo_is_mandatory():
    try:
        MaintenanceCreate(
            property_id="property-1",
            category="Plumbing",
            problem_location="Bathroom",
            problem_description="Water leakage near the washbasin",
            description="Water leakage near the washbasin",
            priority="HIGH",
            problem_image_paths=[],
        )
        assert False, "MaintenanceCreate must reject a request without photographs"
    except ValueError:
        pass


def test_complete_schema_tables_exist():
    from sqlalchemy import inspect
    from app.database import engine

    names = set(inspect(engine).get_table_names())
    required = {
        "users", "properties", "enquiries", "rental_contracts", "payments",
        "maintenance_requests", "rental_agreements", "sale_agreements",
        "notifications", "notification_preferences", "device_tokens",
    }
    assert required.issubset(names)


def test_worker_assignment_requires_valid_mobile_and_visit():
    assignment = WorkerAssignment(
        worker_name="Kumar",
        worker_mobile="+91 9876543210",
        service_category="Plumbing",
        expected_visit_date=date(2026, 12, 15),
        expected_visit_time="10:30",
        estimated_cost=500,
    )
    assert assignment.worker_mobile == "9876543210"


def test_notification_preferences_and_agreement_pdf():
    preferences = NotificationPreferences(
        payment_notifications=True,
        maintenance_notifications=True,
        agreement_notifications=True,
        enquiry_notifications=True,
        rent_due_reminders=True,
        general_updates=False,
    )
    assert preferences.general_updates is False

    pdf = rental_agreement_pdf({
        "title": "Residential Rental Agreement",
        "agreement_number": "RA-001",
        "agreement_date": "2026-12-14",
        "agreement_type": "Residential Rental Agreement",
        "start_date": "2026-12-15",
        "end_date": "2027-12-14",
        "owner_name": "Owner",
        "tenant_name": "Tenant",
        "property_address": "Test Property",
        "monthly_rent": "25000",
        "security_deposit": "50000",
    })
    assert pdf.startswith(b"%PDF")


def test_signature_schema_rejects_empty_and_accepts_png():
    png = "data:image/png;base64," + b64encode(b"png-signature-" + (b"x" * 100)).decode()
    assert AgreementSignatureCreate(signature_png=png, expected_version=1).expected_version == 1
    assert SaleAgreementSignatureCreate(signature_png=png, expected_version=2).expected_version == 2
    try:
        AgreementSignatureCreate(signature_png="", expected_version=1)
        assert False, "Empty signatures must be rejected"
    except ValueError:
        pass
