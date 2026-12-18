from datetime import date, timedelta
import io
from types import SimpleNamespace
import uuid

from PIL import Image

from app.config import get_settings
from app.models.core import Property, PropertyImage, RentalAgreement, RentalContract, User
from app.services import storage_service
from app.utils.security import hash_password
from tests.test_auth import TestingSession, client


def _png_bytes(size=(480, 480), color=(40, 110, 200)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=color).save(buf, format="PNG")
    return buf.getvalue()


def _create_verified_user(role: str) -> tuple[str, dict[str, str]]:
    email = f"stor-{role.lower()}-{uuid.uuid4().hex[:8]}@example.com"
    db = TestingSession()
    try:
        user = User(
            full_name=f"Storage {role.title()}",
            email=email,
            password_hash=hash_password("StrongPass123!"),
            role=role,
            is_verified=True,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        uid = user.id
    finally:
        db.close()

    res = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert res.status_code == 200
    token = res.json()["data"]["access_token"]
    return uid, {"Authorization": f"Bearer {token}"}


def test_storage_url_normalization_and_signed_url_resolution(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://demo-proj.supabase.co/")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "dummy-service-role-key")
    get_settings.cache_clear()
    try:
        assert (
            storage_service.resolve_public_url(
                "sb://property-images/prop-1/photo.png",
                "https://demo-proj.supabase.co/storage/v1/object/public/property-images/prop-1/photo.png?",
            )
            == "https://demo-proj.supabase.co/storage/v1/object/public/property-images/prop-1/photo.png"
        )

        class FakeBucket:
            def create_signed_url(self, obj_path, expires_in, options=None):
                suffix = "&download=" if options and options.get("download") else ""
                return {"signedURL": f"/object/sign/agreement-documents/{obj_path}?token=abc{suffix}"}

        fake_client = SimpleNamespace(storage=SimpleNamespace(from_=lambda b: FakeBucket()))
        monkeypatch.setattr(storage_service, "create_supabase_client", lambda: fake_client)

        inline_url = storage_service.get_signed_url_if_available("sb://agreement-documents/rental/a1/doc.pdf")
        assert inline_url == "https://demo-proj.supabase.co/storage/v1/object/sign/agreement-documents/rental/a1/doc.pdf?token=abc"

        dl_url = storage_service.get_signed_url_if_available("sb://agreement-documents/rental/a1/doc.pdf", download="doc.pdf")
        assert dl_url.endswith("&download=")

        assert storage_service.get_signed_url_if_available("local://agreement-documents/rental/a1/doc.pdf") is None
    finally:
        get_settings.cache_clear()


def test_property_image_file_endpoint_and_supabase_url_serialization(monkeypatch):
    owner_id, owner_headers = _create_verified_user("OWNER")
    _, outsider_headers = _create_verified_user("TENANT")
    _, admin_headers = _create_verified_user("ADMIN")

    prop_res = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={
            "title": "Supabase Sync Residency",
            "category": "Residential",
            "property_type": "Apartment",
            "purpose": "RENT",
            "monthly_rent": 18000,
            "address": "12 Anna Nagar",
            "city": "Chennai",
            "state": "Tamil Nadu",
            "pincode": "600040",
            "intent": "draft",
        },
    )
    assert prop_res.status_code == 200
    pid = prop_res.json()["data"]["id"]

    up_res = client.post(
        f"/api/v1/properties/{pid}/images",
        headers=owner_headers,
        data={"room_category": "Living Room", "is_cover": "true"},
        files={"file": ("hall.png", _png_bytes((600, 400)), "image/png")},
    )
    assert up_res.status_code == 200
    img_id = up_res.json()["data"]["id"]

    # Draft property image file blocked for anonymous/outsider, allowed for owner
    assert client.get(f"/api/v1/properties/{pid}/images/{img_id}/file").status_code == 403
    assert client.get(f"/api/v1/properties/{pid}/images/{img_id}/file", headers=outsider_headers).status_code == 403
    owner_file = client.get(f"/api/v1/properties/{pid}/images/{img_id}/file", headers=owner_headers)
    assert owner_file.status_code == 200
    assert owner_file.headers["content-type"] == "image/png"

    # Publish property -> public access succeeds
    client.post(f"/api/v1/properties/{pid}/submit-for-approval", headers=owner_headers)
    assert client.post(f"/api/v1/admin/properties/{pid}/approve", headers=admin_headers).status_code == 200
    pub_file = client.get(f"/api/v1/properties/{pid}/images/{img_id}/file")
    assert pub_file.status_code == 200

    # Verify sb:// storage ref resolves dynamically to Supabase CDN URL
    db = TestingSession()
    try:
        img = db.get(PropertyImage, img_id)
        img.storage_path = f"sb://property-images/{pid}/cloud-hall.png"
        img.image_url = f"https://demo-proj.supabase.co/storage/v1/object/public/property-images/{pid}/cloud-hall.png"
        db.commit()
    finally:
        db.close()

    detail = client.get(f"/api/v1/properties/{pid}")
    assert detail.status_code == 200
    assert detail.json()["data"]["images"][0]["url"].startswith("https://demo-proj.supabase.co/storage/v1/object/public/property-images/")


def test_rental_agreement_signed_url_inline_download_and_rbac_isolation(monkeypatch):
    owner_id, owner_headers = _create_verified_user("OWNER")
    tenant_id, tenant_headers = _create_verified_user("TENANT")
    _, outsider_headers = _create_verified_user("TENANT")

    db = TestingSession()
    try:
        prop = Property(
            owner_id=owner_id,
            title="Agreement Security Loft",
            category="Residential",
            property_type="Flat",
            purpose="RENT",
            monthly_rent=22000,
            city="Bengaluru",
            state="Karnataka",
            approval_status="APPROVED",
            status="AVAILABLE",
        )
        db.add(prop)
        db.flush()
        contract = RentalContract(
            property_id=prop.id,
            owner_id=owner_id,
            tenant_id=tenant_id,
            monthly_rent=22000,
            security_deposit=60000,
            rent_due_day=5,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=330),
            contract_status="ACTIVE",
        )
        db.add(contract)
        db.flush()
        ag = RentalAgreement(
            rental_contract_id=contract.id,
            agreement_number=f"RA-TEST-{uuid.uuid4().hex[:6].upper()}",
            agreement_status="ACTIVE",
            owner_signature_status="SIGNED",
            tenant_signature_status="SIGNED",
            start_date=contract.start_date,
            end_date=contract.end_date,
        )
        db.add(ag)
        db.commit()
        ag_id = ag.id
    finally:
        db.close()

    # Outsider strictly blocked
    assert client.get(f"/api/v1/agreements/{ag_id}/signed-url", headers=outsider_headers).status_code == 403
    assert client.get(f"/api/v1/agreements/{ag_id}/download", headers=outsider_headers).status_code == 403

    # Owner and Tenant allowed; first call auto-generates & stores PDF
    owner_url_res = client.get(f"/api/v1/agreements/{ag_id}/signed-url?inline=true", headers=owner_headers)
    assert owner_url_res.status_code == 200
    assert owner_url_res.json()["data"]["fallback_url"] == f"/api/v1/agreements/{ag_id}/download?inline=true"

    tenant_inline = client.get(f"/api/v1/agreements/{ag_id}/download?inline=true", headers=tenant_headers)
    assert tenant_inline.status_code == 200
    assert tenant_inline.headers["content-type"] == "application/pdf"
    assert "inline;" in tenant_inline.headers["content-disposition"]
    assert tenant_inline.content.startswith(b"%PDF")

    owner_attach = client.get(f"/api/v1/agreements/{ag_id}/download", headers=owner_headers)
    assert owner_attach.status_code == 200
    assert "attachment;" in owner_attach.headers["content-disposition"]

    # Supabase signed URL returned when configured
    monkeypatch.setattr(
        "app.api.v1.agreements.get_signed_url_if_available",
        lambda path, expires_in=300, download=False: "https://demo-proj.supabase.co/storage/v1/object/sign/agreement-documents/test.pdf?token=xyz",
    )
    signed_res = client.get(f"/api/v1/agreements/{ag_id}/signed-url?inline=true", headers=tenant_headers)
    assert signed_res.status_code == 200
    assert signed_res.json()["data"]["signed_url"].startswith("https://demo-proj.supabase.co/")


def test_owner_upi_qr_upload_replace_delete_and_tenant_isolation():
    owner1_id, owner1_headers = _create_verified_user("OWNER")
    owner2_id, owner2_headers = _create_verified_user("OWNER")
    tenant1_id, tenant1_headers = _create_verified_user("TENANT")
    _, non_tenant_headers = _create_verified_user("TENANT")

    db = TestingSession()
    try:
        prop1 = Property(
            owner_id=owner1_id,
            title="Owner 1 Studio",
            category="Residential",
            property_type="Studio",
            purpose="RENT",
            monthly_rent=15000,
            city="Chennai",
            state="Tamil Nadu",
            approval_status="APPROVED",
            status="OCCUPIED",
        )
        db.add(prop1)
        db.flush()
        db.add(
            RentalContract(
                property_id=prop1.id,
                owner_id=owner1_id,
                tenant_id=tenant1_id,
                monthly_rent=15000,
                security_deposit=30000,
                rent_due_day=5,
                start_date=date.today(),
                end_date=date.today() + timedelta(days=300),
                contract_status="ACTIVE",
            )
        )
        db.commit()
        p1_id = prop1.id
    finally:
        db.close()

    # Upload QR for Owner 1
    up1 = client.post(
        "/api/v1/payments/upi-qr",
        headers=owner1_headers,
        files={"file": ("qr1.png", _png_bytes((480, 480), (10, 10, 10)), "image/png")},
    )
    assert up1.status_code == 200
    assert up1.json()["data"]["has_qr"] is True

    # Save UPI settings preserves has_qr in response
    put_res = client.put(
        "/api/v1/payments/upi-settings",
        headers=owner1_headers,
        json={"upi_id": "owner1@okhdfcbank", "display_name": "Owner One", "accepted_methods": ["UPI"]},
    )
    assert put_res.status_code == 200
    assert put_res.json()["data"]["has_qr"] is True
    assert put_res.json()["data"]["qr_url"] == "/api/v1/payments/upi-qr/me"

    # Active tenant of prop1 can view details & QR bytes; non-tenant and owner2 are blocked
    det_t1 = client.get(f"/api/v1/payments/upi-details/{p1_id}", headers=tenant1_headers)
    assert det_t1.status_code == 200
    assert det_t1.json()["data"]["has_qr"] is True

    qr_t1 = client.get(f"/api/v1/payments/upi-qr/{p1_id}", headers=tenant1_headers)
    assert qr_t1.status_code == 200
    assert qr_t1.headers["content-type"] == "image/png"

    assert client.get(f"/api/v1/payments/upi-qr/{p1_id}", headers=non_tenant_headers).status_code == 403
    assert client.get(f"/api/v1/payments/upi-qr/{p1_id}", headers=owner2_headers).status_code == 403

    # Replace QR updates bytes
    new_qr_bytes = _png_bytes((500, 500), (200, 50, 50))
    up2 = client.post(
        "/api/v1/payments/upi-qr",
        headers=owner1_headers,
        files={"file": ("qr2.png", new_qr_bytes, "image/png")},
    )
    assert up2.status_code == 200
    assert client.get(f"/api/v1/payments/upi-qr/{p1_id}", headers=tenant1_headers).content == new_qr_bytes

    # Delete QR removes access cleanly
    assert client.delete("/api/v1/payments/upi-qr", headers=owner1_headers).status_code == 200
    assert client.get(f"/api/v1/payments/upi-qr/{p1_id}", headers=tenant1_headers).status_code == 404
