from datetime import date, timedelta
from uuid import uuid4

from app.models.core import Payment, Property, RentalContract, User
from app.utils.security import hash_password
from tests.test_auth import TestingSession, client


def register_and_login(role):
    unique = uuid4().hex
    email = f"{role.lower()}-{unique}@example.com"
    registered = client.post("/api/v1/auth/register", json={
        "full_name": f"Test {role.title()}",
        "email": email,
        "password": "StrongPass123!",
        "role": "TENANT" if role == "OWNER" else role,
    })
    assert registered.status_code == 200
    assert registered.json()["data"]["is_verified"] is True
    if role == "OWNER":
        admin_email = f"test-admin-{unique}@example.com"
        db = TestingSession()
        db.add(User(
            full_name="Test Admin",
            email=admin_email,
            password_hash=hash_password("StrongPass123!"),
            role="ADMIN",
            is_verified=True,
        ))
        db.commit()
        db.close()
        admin_login = client.post("/api/v1/auth/login", json={
            "email": admin_email,
            "password": "StrongPass123!",
        })
        admin_token = admin_login.json()["data"]["access_token"]
        elevated = client.put(
            f"/api/v1/admin/users/{registered.json()['data']['id']}/role",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"role": "OWNER"},
        )
        assert elevated.status_code == 200
    login = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert login.status_code == 200
    return registered.json()["data"]["id"], {"Authorization": f"Bearer {login.json()['data']['access_token']}"}


def create_property(owner_id, purpose="RENT", maximum_occupancy=None):
    db = TestingSession()
    prop = Property(
        owner_id=owner_id,
        title="Test rental property",
        purpose=purpose,
        status="AVAILABLE",
        approval_status="APPROVED",
        maximum_occupancy=maximum_occupancy,
    )
    db.add(prop)
    db.commit()
    db.refresh(prop)
    property_id = prop.id
    db.close()
    return property_id


def test_rental_enquiry_calculates_total_and_validates_occupancy():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    property_id = create_property(owner_id, maximum_occupancy=3)

    created = client.post("/api/v1/enquiries", headers=tenant_headers, json={
        "property_id": property_id,
        "message": "I would like to enquire about renting this property.",
        "adult_count": 2,
        "child_count": 1,
        "occupancy_type": "Family",
        "expected_move_in_date": "2027-01-01",
    })
    assert created.status_code == 200
    assert created.json()["data"]["total_members"] == 3

    over_limit = client.post("/api/v1/enquiries", headers=tenant_headers, json={
        "property_id": property_id,
        "message": "We would like to enquire about this rental listing.",
        "adult_count": 3,
        "child_count": 1,
    })
    assert over_limit.status_code == 422

    invalid_members = client.post("/api/v1/enquiries", headers=tenant_headers, json={
        "property_id": property_id,
        "message": "We would like to enquire about this rental listing.",
        "adult_count": 0,
        "child_count": 2,
    })
    assert invalid_members.status_code == 422

    listed = client.get("/api/v1/enquiries", headers=owner_headers)
    assert listed.status_code == 200
    assert listed.json()["data"][0]["user_id"] == tenant_id
    details = listed.json()["data"][0]
    changed = client.put(f"/api/v1/enquiries/{details['id']}", headers=tenant_headers, json={
        "adult_count": 1,
        "child_count": 0,
        "total_members": 99,
    })
    assert changed.status_code == 200
    assert changed.json()["data"]["total_members"] == 1
    persisted = client.get(f"/api/v1/enquiries/{details['id']}", headers=tenant_headers)
    assert persisted.json()["data"]["adult_count"] == 1
    assert client.put(f"/api/v1/enquiries/{details['id']}", headers=tenant_headers, json={
        "child_count": -1,
    }).status_code == 422
    owner_notices = client.get("/api/v1/notifications", headers=owner_headers)
    assert owner_notices.status_code == 200
    assert any(item["title"] == "Rental occupancy details updated" for item in owner_notices.json()["data"])

    no_limit_property_id = create_property(owner_id)
    no_limit = client.post("/api/v1/enquiries", headers=tenant_headers, json={
        "property_id": no_limit_property_id,
        "message": "We would like to enquire about renting this property.",
        "adult_count": 4,
        "child_count": 2,
    })
    assert no_limit.status_code == 200
    assert no_limit.json()["data"]["total_members"] == 6


def test_sale_enquiry_has_no_rental_member_details():
    owner_id, _ = register_and_login("OWNER")
    _, buyer_headers = register_and_login("BUYER")
    property_id = create_property(owner_id, purpose="SALE")
    response = client.post("/api/v1/enquiries", headers=buyer_headers, json={
        "property_id": property_id,
        "message": "I would like to know more about buying this property.",
    })
    assert response.status_code == 200
    assert response.json()["data"]["total_members"] is None


def test_owner_verifies_payment_and_receipt_is_downloadable():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    property_id = create_property(owner_id)
    db = TestingSession()
    contract = RentalContract(
        property_id=property_id,
        owner_id=owner_id,
        tenant_id=tenant_id,
        monthly_rent=24000,
        security_deposit=0,
        start_date=date(2026, 1, 1),
        end_date=date(2027, 1, 1),
        rent_due_day=5,
        contract_status="ACTIVE",
    )
    db.add(contract)
    db.commit()
    contract_id = contract.id
    overdue = Payment(
        rental_contract_id=contract.id,
        owner_id=owner_id,
        tenant_id=tenant_id,
        property_id=property_id,
        amount=24000,
        payment_method="UPI",
        transaction_reference=f"OLD-{uuid4().hex}",
        payment_date=date.today() - timedelta(days=40),
        due_date=date.today() - timedelta(days=30),
        payment_status="PENDING",
    )
    db.add(overdue)
    db.commit()
    db.close()

    overdue_list = client.get("/api/v1/payments/my-payments", headers=tenant_headers)
    assert overdue_list.status_code == 200
    assert any(item["payment_status"] == "OVERDUE" for item in overdue_list.json()["data"])

    upi_settings = client.put("/api/v1/payments/upi-settings", headers=owner_headers, json={"upi_id": "rentora.owner@bank"})
    assert upi_settings.status_code == 200
    upi_details = client.get(f"/api/v1/payments/upi-details/{property_id}", headers=tenant_headers)
    assert upi_details.status_code == 200
    assert upi_details.json()["data"]["upi_id"] == "rentora.owner@bank"

    submitted = client.post("/api/v1/payments/submit", headers=tenant_headers, json={
        "rental_contract_id": contract_id,
        "amount": "24000",
        "payment_method": "UPI",
        "transaction_reference": f"UTR-{uuid4().hex}",
        "payment_date": "2026-12-10",
    })
    assert submitted.status_code == 200
    payment_id = submitted.json()["data"]["id"]
    assert submitted.json()["data"]["payment_status"] == "VERIFICATION_PENDING"

    duplicate = client.post("/api/v1/payments/submit", headers=tenant_headers, json={
        "rental_contract_id": contract_id,
        "amount": "24000",
        "payment_method": "UPI",
        "transaction_reference": submitted.json()["data"]["transaction_reference"],
        "payment_date": "2026-12-10",
    })
    assert duplicate.status_code == 409

    approved = client.post(f"/api/v1/payments/{payment_id}/approve", headers=owner_headers)
    assert approved.status_code == 200
    assert approved.json()["data"]["payment_status"] == "PAID"
    receipt = client.get(f"/api/v1/payments/{payment_id}/receipt.pdf", headers=tenant_headers)
    assert receipt.status_code == 200
    assert receipt.headers["content-type"] == "application/pdf"
    assert receipt.content.startswith(b"%PDF")
    summary = client.get("/api/v1/payments/summary", headers=owner_headers)
    assert summary.status_code == 200
    assert summary.json()["data"]["monthly_rent"] == "24000.00"

    rejected_submission = client.post("/api/v1/payments/submit", headers=tenant_headers, json={
        "rental_contract_id": contract_id,
        "amount": "24000",
        "payment_method": "UPI",
        "transaction_reference": f"UTR-{uuid4().hex}",
        "payment_date": "2026-12-11",
    })
    rejected_id = rejected_submission.json()["data"]["id"]
    rejected = client.post(f"/api/v1/payments/{rejected_id}/reject", headers=owner_headers, json={
        "rejection_reason": "The transaction reference could not be verified.",
    })
    assert rejected.status_code == 200
    assert rejected.json()["data"]["payment_status"] == "REJECTED"
    tenant_notices = client.get("/api/v1/notifications", headers=tenant_headers)
    assert any(item["title"] == "Payment rejected" for item in tenant_notices.json()["data"])
