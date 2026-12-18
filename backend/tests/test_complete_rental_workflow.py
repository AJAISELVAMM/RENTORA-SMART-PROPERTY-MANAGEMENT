import base64
from datetime import date, timedelta
import io
from uuid import uuid4

from PIL import Image

from app.models.core import Property
from tests.test_auth import TestingSession, client
from tests.test_rental_payments_and_occupancy import register_and_login


def _make_png_bytes(color=(16, 120, 200), size=(420, 420)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _sig_data_url() -> str:
    raw = _make_png_bytes(color=(10, 20, 30), size=(120, 50))
    return "data:image/png;base64," + base64.b64encode(raw).decode()


def _create_rental_property(owner_id: str, title: str, rent: int, deposit: int) -> str:
    db = TestingSession()
    prop = Property(
        owner_id=owner_id,
        title=title,
        purpose="RENT",
        category="Residential",
        property_type="Apartment",
        city="Chennai",
        state="Tamil Nadu",
        address=f"101 {title} Street",
        full_address=f"101 {title} Street, Chennai, Tamil Nadu",
        monthly_rent=rent,
        security_deposit=deposit,
        status="AVAILABLE",
        approval_status="APPROVED",
    )
    db.add(prop)
    db.commit()
    db.refresh(prop)
    pid = prop.id
    db.close()
    return pid


def _complete_visit_and_rental_to_active(
    *,
    owner_headers,
    tenant_headers,
    property_id: str,
    rent: int,
    deposit: int,
    duration_months: int = 11,
):
    visit_date = (date.today() + timedelta(days=2)).isoformat()
    v_res = client.post(
        "/api/v1/visits",
        headers=tenant_headers,
        json={
            "property_id": property_id,
            "preferred_visit_date": visit_date,
            "preferred_visit_time": "10:30",
            "message": "Would like to inspect the apartment.",
        },
    )
    assert v_res.status_code == 200
    visit_id = v_res.json()["data"]["id"]

    # Cannot submit rental request before visit is accepted
    early_rr = client.post(
        "/api/v1/rentals/requests",
        headers=tenant_headers,
        json={
            "visit_request_id": visit_id,
            "requested_rent": rent,
            "security_deposit": deposit,
            "rental_duration_months": duration_months,
            "expected_move_in_date": date.today().isoformat(),
        },
    )
    assert early_rr.status_code == 409

    acc_visit = client.patch(f"/api/v1/visits/{visit_id}/accept", headers=owner_headers, json={})
    assert acc_visit.status_code == 200
    assert acc_visit.json()["data"]["visit_status"] == "ACCEPTED"

    rr_res = client.post(
        "/api/v1/rentals/requests",
        headers=tenant_headers,
        json={
            "visit_request_id": visit_id,
            "requested_rent": rent,
            "security_deposit": deposit,
            "rental_duration_months": duration_months,
            "expected_move_in_date": date.today().isoformat(),
            "additional_message": "Long term family stay",
        },
    )
    assert rr_res.status_code == 200
    rr_id = rr_res.json()["data"]["id"]

    # Owner accepts request -> generates agreement
    acc_rr = client.post(f"/api/v1/rentals/requests/{rr_id}/accept", headers=owner_headers, json={})
    assert acc_rr.status_code == 200
    ag_id = acc_rr.json()["data"]["rental_agreement_id"]
    contract_id = acc_rr.json()["data"]["rental_contract_id"]
    assert ag_id and contract_id

    # Tenant signs, then Owner signs -> ACTIVE
    sig = _sig_data_url()
    t_sign = client.post(
        f"/api/v1/agreements/{ag_id}/sign",
        headers=tenant_headers,
        json={"signature_png": sig, "expected_version": 1},
    )
    assert t_sign.status_code == 200
    assert t_sign.json()["data"]["agreement_status"] == "PENDING_OWNER_SIGNATURE"

    o_sign = client.post(
        f"/api/v1/agreements/{ag_id}/sign",
        headers=owner_headers,
        json={"signature_png": sig, "expected_version": 1},
    )
    assert o_sign.status_code == 200
    assert o_sign.json()["data"]["agreement_status"] == "ACTIVE"
    return rr_id, contract_id, ag_id


def test_rental_request_terms_negotiation_and_agreement_flow():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    prop_id = _create_rental_property(owner_id, "Adyar Sunrise Flat", rent=15000, deposit=45000)

    # 1. Visit request & accept
    v_res = client.post(
        "/api/v1/visits",
        headers=tenant_headers,
        json={
            "property_id": prop_id,
            "preferred_visit_date": (date.today() + timedelta(days=1)).isoformat(),
            "preferred_visit_time": "11:00",
        },
    )
    assert v_res.status_code == 200
    visit_id = v_res.json()["data"]["id"]
    assert client.patch(f"/api/v1/visits/{visit_id}/accept", headers=owner_headers, json={}).status_code == 200

    # 2. Tenant submits rental request; duplicate pending blocked
    rr_res = client.post(
        "/api/v1/rentals/requests",
        headers=tenant_headers,
        json={
            "visit_request_id": visit_id,
            "requested_rent": 14000,
            "security_deposit": 40000,
            "rental_duration_months": 11,
            "expected_move_in_date": date.today().isoformat(),
        },
    )
    assert rr_res.status_code == 200
    rr_id = rr_res.json()["data"]["id"]
    assert rr_res.json()["data"]["status"] == "PENDING"

    dup_rr = client.post(
        "/api/v1/rentals/requests",
        headers=tenant_headers,
        json={
            "visit_request_id": visit_id,
            "requested_rent": 14500,
            "security_deposit": 40000,
            "rental_duration_months": 11,
            "expected_move_in_date": date.today().isoformat(),
        },
    )
    assert dup_rr.status_code == 409

    # 3. Owner modifies terms -> TERMS_UPDATED (NO agreement generated yet!)
    mod1 = client.post(
        f"/api/v1/rentals/requests/{rr_id}/modify-terms",
        headers=owner_headers,
        json={
            "requested_rent": 15500,
            "security_deposit": 50000,
            "rental_duration_months": 12,
            "expected_move_in_date": date.today().isoformat(),
            "rent_due_day": 5,
            "owner_notes": "Includes covered parking",
        },
    )
    assert mod1.status_code == 200
    assert mod1.json()["data"]["status"] == "TERMS_UPDATED"
    assert mod1.json()["data"]["rental_agreement_id"] is None

    # Tenant rejects updated terms -> TENANT_REJECTED
    rej = client.post(
        f"/api/v1/rentals/requests/{rr_id}/tenant-reject",
        headers=tenant_headers,
        json={"rejection_reason": "Deposit is too high"},
    )
    assert rej.status_code == 200
    assert rej.json()["data"]["status"] == "TENANT_REJECTED"

    # Owner revises terms -> TERMS_UPDATED -> Tenant accepts -> AGREEMENT_PENDING
    mod2 = client.post(
        f"/api/v1/rentals/requests/{rr_id}/modify-terms",
        headers=owner_headers,
        json={
            "requested_rent": 15000,
            "security_deposit": 45000,
            "rental_duration_months": 11,
            "expected_move_in_date": date.today().isoformat(),
            "rent_due_day": 5,
        },
    )
    assert mod2.status_code == 200
    t_acc = client.post(f"/api/v1/rentals/requests/{rr_id}/tenant-accept", headers=tenant_headers, json={})
    assert t_acc.status_code == 200
    assert t_acc.json()["data"]["status"] == "AGREEMENT_PENDING"
    ag_id = t_acc.json()["data"]["rental_agreement_id"]
    assert ag_id

    # Agreement PDF is stored and downloadable before and after signing
    draft_pdf = client.get(f"/api/v1/agreements/{ag_id}/download", headers=tenant_headers)
    assert draft_pdf.status_code == 200 and draft_pdf.content.startswith(b"%PDF")

    sig = _sig_data_url()
    assert client.post(f"/api/v1/agreements/{ag_id}/sign", headers=tenant_headers, json={"signature_png": sig, "expected_version": 1}).status_code == 200
    final_sign = client.post(f"/api/v1/agreements/{ag_id}/sign", headers=owner_headers, json={"signature_png": sig, "expected_version": 1})
    assert final_sign.status_code == 200
    assert final_sign.json()["data"]["agreement_status"] == "ACTIVE"
    assert final_sign.json()["data"]["has_final_document"] is True

    signed_pdf = client.get(f"/api/v1/agreements/{ag_id}/download", headers=owner_headers)
    assert signed_pdf.status_code == 200 and signed_pdf.content.startswith(b"%PDF")


def test_multi_property_rentals_upi_isolation_and_payment_verification():
    owner_a_id, owner_a_headers = register_and_login("OWNER")
    owner_b_id, owner_b_headers = register_and_login("OWNER")
    owner_c_id, owner_c_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    other_tenant_id, other_tenant_headers = register_and_login("TENANT")

    # Configure distinct UPI IDs & distinct QR PNG bytes for Owner B and Owner C; leave Owner A unconfigured initially
    qr_b_bytes = _make_png_bytes(color=(20, 180, 90), size=(420, 420))
    qr_c_bytes = _make_png_bytes(color=(200, 40, 60), size=(420, 420))

    assert client.put("/api/v1/payments/upi-settings", headers=owner_b_headers, json={"upi_id": "ownerb@okhdfcbank"}).status_code == 200
    assert client.post("/api/v1/payments/upi-qr", headers=owner_b_headers, files={"file": ("qr-b.png", qr_b_bytes, "image/png")}).status_code == 200

    assert client.put("/api/v1/payments/upi-settings", headers=owner_c_headers, json={"upi_id": "ownerc@okicici"}).status_code == 200
    assert client.post("/api/v1/payments/upi-qr", headers=owner_c_headers, files={"file": ("qr-c.png", qr_c_bytes, "image/png")}).status_code == 200

    prop_a = _create_rental_property(owner_a_id, "Property A", rent=8000, deposit=16000)
    prop_b = _create_rental_property(owner_b_id, "Property B", rent=12000, deposit=24000)
    prop_c = _create_rental_property(owner_c_id, "Property C", rent=6000, deposit=12000)

    # Single tenant rents all 3 properties from 3 different owners
    _, contract_a, ag_a = _complete_visit_and_rental_to_active(owner_headers=owner_a_headers, tenant_headers=tenant_headers, property_id=prop_a, rent=8000, deposit=16000)
    _, contract_b, ag_b = _complete_visit_and_rental_to_active(owner_headers=owner_b_headers, tenant_headers=tenant_headers, property_id=prop_b, rent=12000, deposit=24000)
    _, contract_c, ag_c = _complete_visit_and_rental_to_active(owner_headers=owner_c_headers, tenant_headers=tenant_headers, property_id=prop_c, rent=6000, deposit=12000)

    my_rentals = client.get("/api/v1/rentals/my-rentals", headers=tenant_headers)
    assert my_rentals.status_code == 200
    active_ids = {r["id"] for r in my_rentals.json()["data"] if r["contract_status"] == "ACTIVE"}
    assert {contract_a, contract_b, contract_c}.issubset(active_ids)

    # Property A (unconfigured owner UPI) must NOT fall back to Owner B or C's QR
    ctx_a = client.get(f"/api/v1/rentals/my-rentals/{contract_a}/payment-context", headers=tenant_headers)
    assert ctx_a.status_code == 200
    assert ctx_a.json()["data"]["owner"]["upi_configured"] is False
    assert ctx_a.json()["data"]["owner"]["unconfigured_message"] == "Owner has not configured UPI payment details yet."
    assert ctx_a.json()["data"]["owner"]["qr_url"] is None

    # Property B payment context shows ONLY Property B & Owner B's UPI & QR
    ctx_b = client.get(f"/api/v1/rentals/my-rentals/{contract_b}/payment-context", headers=tenant_headers)
    assert ctx_b.status_code == 200
    data_b = ctx_b.json()["data"]
    assert data_b["property"]["id"] == prop_b
    assert data_b["monthly_rent"] == 12000.0
    assert data_b["owner"]["upi_id"] == "ownerb@okhdfcbank"
    assert data_b["owner"]["has_qr"] is True
    fetched_qr_b = client.get(data_b["owner"]["qr_url"], headers=tenant_headers)
    assert fetched_qr_b.status_code == 200
    assert fetched_qr_b.content == qr_b_bytes

    # Switch to Property C -> updates to Property C & Owner C's UPI & QR
    ctx_c = client.get(f"/api/v1/rentals/my-rentals/{contract_c}/payment-context", headers=tenant_headers)
    assert ctx_c.status_code == 200
    data_c = ctx_c.json()["data"]
    assert data_c["property"]["id"] == prop_c
    assert data_c["monthly_rent"] == 6000.0
    assert data_c["owner"]["upi_id"] == "ownerc@okicici"
    fetched_qr_c = client.get(data_c["owner"]["qr_url"], headers=tenant_headers)
    assert fetched_qr_c.status_code == 200
    assert fetched_qr_c.content == qr_c_bytes

    # Tenant submits payment for Property B
    bill_period_b = data_b["current_bill"]["billing_period"]
    utr_b = f"UTRB-{uuid4().hex[:8].upper()}"
    pay_b_res = client.post(
        "/api/v1/payments/submit",
        headers=tenant_headers,
        json={
            "rental_contract_id": contract_b,
            "agreement_id": ag_b,
            "billing_period": bill_period_b,
            "amount": "12000",
            "payment_method": "UPI",
            "transaction_reference": utr_b,
            "payment_date": date.today().isoformat(),
        },
    )
    assert pay_b_res.status_code == 200
    pay_b_id = pay_b_res.json()["data"]["id"]
    assert pay_b_res.json()["data"]["payment_status"] == "VERIFICATION_PENDING"

    # Proof upload validates JPG/PNG only
    bad_proof = client.post(
        f"/api/v1/payments/{pay_b_id}/proof",
        headers=tenant_headers,
        files={"file": ("bad.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert bad_proof.status_code == 415

    good_proof = client.post(
        f"/api/v1/payments/{pay_b_id}/proof",
        headers=tenant_headers,
        files={"file": ("proof.png", _make_png_bytes(), "image/png")},
    )
    assert good_proof.status_code == 200
    # Uploading proof does NOT auto-verify!
    assert good_proof.json()["data"]["payment_status"] == "VERIFICATION_PENDING"

    # Duplicate payment for same tenancy & billing period is blocked
    dup_pay = client.post(
        "/api/v1/payments/submit",
        headers=tenant_headers,
        json={
            "rental_contract_id": contract_b,
            "agreement_id": ag_b,
            "billing_period": bill_period_b,
            "amount": "12000",
            "payment_method": "UPI",
            "transaction_reference": f"UTRB2-{uuid4().hex[:8].upper()}",
            "payment_date": date.today().isoformat(),
        },
    )
    assert dup_pay.status_code == 409

    # Data isolation: Owner A & Owner C cannot see or verify Owner B's payment; Tenant 2 cannot see Tenant 1's records
    assert client.post(f"/api/v1/payments/{pay_b_id}/approve", headers=owner_a_headers).status_code == 403
    assert client.post(f"/api/v1/payments/{pay_b_id}/approve", headers=owner_c_headers).status_code == 403
    owner_a_pays = client.get("/api/v1/payments/owner-payments", headers=owner_a_headers).json()["data"]
    assert all(p["id"] != pay_b_id for p in owner_a_pays)

    assert client.get(f"/api/v1/agreements/{ag_b}", headers=other_tenant_headers).status_code == 404
    assert client.get(f"/api/v1/payments/{pay_b_id}", headers=other_tenant_headers).status_code == 404
    assert client.get(f"/api/v1/rentals/my-rentals/{contract_b}/payment-context", headers=other_tenant_headers).status_code == 404

    # Owner B verifies payment -> updates Property B balance only; Property C remains unpaid
    verify_b = client.post(f"/api/v1/payments/{pay_b_id}/approve", headers=owner_b_headers)
    assert verify_b.status_code == 200
    assert verify_b.json()["data"]["payment_status"] == "PAID"
    assert verify_b.json()["data"]["verification_status"] == "VERIFIED"

    ctx_b_after = client.get(f"/api/v1/rentals/my-rentals/{contract_b}/payment-context", headers=tenant_headers).json()["data"]
    assert ctx_b_after["total_outstanding"] == 0.0
    assert ctx_b_after["billing_records"][0]["billing_status"] == "PAID"

    ctx_c_after = client.get(f"/api/v1/rentals/my-rentals/{contract_c}/payment-context", headers=tenant_headers).json()["data"]
    assert ctx_c_after["total_outstanding"] == 6000.0

    receipt_pdf = client.get(f"/api/v1/payments/{pay_b_id}/receipt.pdf", headers=tenant_headers)
    assert receipt_pdf.status_code == 200 and receipt_pdf.content.startswith(b"%PDF")
