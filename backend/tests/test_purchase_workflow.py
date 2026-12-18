import base64
from datetime import date, datetime, timedelta
from uuid import uuid4

from app.models.core import Property
from tests.test_auth import TestingSession, client
from tests.test_rental_payments_and_occupancy import register_and_login

TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)


def create_sale_property(owner_id, title="Coimbatore Luxury Villa", price=12500000):
    db = TestingSession()
    prop = Property(
        owner_id=owner_id,
        title=title,
        purpose="SALE",
        category="Villa",
        property_type="Villa",
        city="Coimbatore",
        state="Tamil Nadu",
        selling_price=price,
        status="AVAILABLE",
        approval_status="APPROVED",
    )
    db.add(prop)
    db.commit()
    db.refresh(prop)
    prop_id = prop.id
    db.close()
    return prop_id


def test_full_purchase_workflow_and_security():
    owner_id, owner_headers = register_and_login("OWNER")
    buyer_id, buyer_headers = register_and_login("BUYER")
    other_buyer_id, other_buyer_headers = register_and_login("BUYER")
    prop_id = create_sale_property(owner_id)

    # 1. Buyer books visit -> Owner accepts -> VISIT_ACCEPTED
    visit_dt = (datetime.utcnow() + timedelta(days=3)).isoformat()
    enq_res = client.post(
        "/api/v1/enquiries",
        headers=buyer_headers,
        json={"property_id": prop_id, "message": "Interested in buying", "visit_date": visit_dt},
    )
    assert enq_res.status_code == 200
    enquiry_id = enq_res.json()["data"]["id"]

    # Cannot submit offer before visit accepted
    early_offer = client.post(
        "/api/v1/purchases",
        headers=buyer_headers,
        json={
            "enquiry_id": enquiry_id,
            "offered_price": 12000000,
            "payment_method": "FULL_PAYMENT",
            "expected_purchase_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert early_offer.status_code == 409

    # Other buyer cannot hijack enquiry
    accept_res = client.post(
        f"/api/v1/enquiries/{enquiry_id}/respond-visit",
        headers=owner_headers,
        json={"action": "accept"},
    )
    assert accept_res.status_code == 200
    assert accept_res.json()["data"]["status"] == "VISIT_ACCEPTED"

    hijack = client.post(
        "/api/v1/purchases",
        headers=other_buyer_headers,
        json={
            "enquiry_id": enquiry_id,
            "offered_price": 12000000,
            "payment_method": "FULL_PAYMENT",
            "expected_purchase_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert hijack.status_code == 403

    # 2. Buyer submits valid Purchase Offer
    offer_res = client.post(
        "/api/v1/purchases",
        headers=buyer_headers,
        json={
            "enquiry_id": enquiry_id,
            "offered_price": 11800000,
            "payment_method": "HOME_LOAN",
            "expected_purchase_date": (date.today() + timedelta(days=35)).isoformat(),
            "message": "Pre-approved loan ready",
        },
    )
    assert offer_res.status_code == 200
    purchase_id = offer_res.json()["data"]["id"]
    assert offer_res.json()["data"]["status"] == "PURCHASE_REQUESTED"

    # Unauthorized buyer cannot access purchase
    assert client.get(f"/api/v1/purchases/{purchase_id}", headers=other_buyer_headers).status_code == 403

    # 3. Owner requests price negotiation -> Buyer counters -> Owner agrees
    neg_start = client.post(
        f"/api/v1/purchases/{purchase_id}/offer-decision",
        headers=owner_headers,
        json={"action": "negotiate", "counter_price": 12400000, "message": "Best price 1.24 Cr"},
    )
    assert neg_start.status_code == 200
    assert neg_start.json()["data"]["status"] == "NEGOTIATION"

    # Cannot generate agreement before terms confirmed
    assert (
        client.post(f"/api/v1/purchases/{purchase_id}/agreement/generate", headers=owner_headers, json={}).status_code
        == 409
    )

    buyer_counter = client.post(
        f"/api/v1/purchases/{purchase_id}/negotiate",
        headers=buyer_headers,
        json={"proposed_price": 12200000, "message": "Meet in the middle at 1.22 Cr", "accept_current": False},
    )
    assert buyer_counter.status_code == 200
    assert len(buyer_counter.json()["data"]["negotiations"]) == 3

    owner_agree = client.post(
        f"/api/v1/purchases/{purchase_id}/negotiate",
        headers=owner_headers,
        json={"proposed_price": 12200000, "accept_current": True},
    )
    assert owner_agree.status_code == 200
    assert owner_agree.json()["data"]["status"] == "OFFER_ACCEPTED"

    # 4. Versioned Terms Confirmation (both parties required)
    terms_create = client.post(
        f"/api/v1/purchases/{purchase_id}/terms",
        headers=owner_headers,
        json={
            "final_price": 12200000,
            "advance_amount": 2200000,
            "payment_method": "HOME_LOAN",
            "payment_schedule": "22L advance, 1Cr loan disbursement",
            "expected_registration_date": (date.today() + timedelta(days=30)).isoformat(),
            "expected_possession_date": (date.today() + timedelta(days=45)).isoformat(),
            "additional_terms": "Car parking included",
        },
    )
    assert terms_create.status_code == 200
    terms_id = terms_create.json()["data"]["active_terms"]["id"]
    assert terms_create.json()["data"]["active_terms"]["remaining_balance"] == 10000000.0
    assert terms_create.json()["data"]["status"] == "OFFER_ACCEPTED"

    terms_confirm = client.post(
        f"/api/v1/purchases/{purchase_id}/terms/{terms_id}/confirm",
        headers=buyer_headers,
    )
    assert terms_confirm.status_code == 200
    assert terms_confirm.json()["data"]["status"] == "TERMS_CONFIRMED"

    # 5. Generate Sale Agreement v1 -> Buyer requests changes -> Owner generates v2 -> Buyer approves
    ag1 = client.post(f"/api/v1/purchases/{purchase_id}/agreement/generate", headers=owner_headers, json={})
    assert ag1.status_code == 200
    assert ag1.json()["data"]["status"] == "PENDING_BUYER_REVIEW"

    # Authorized PDF download succeeds; unauthorized rejected
    pdf_ok = client.get(f"/api/v1/purchases/{purchase_id}/agreement/pdf", headers=buyer_headers)
    assert pdf_ok.status_code == 200
    assert pdf_ok.content[:4] == b"%PDF"
    assert client.get(f"/api/v1/purchases/{purchase_id}/agreement/pdf", headers=other_buyer_headers).status_code == 403

    req_changes = client.post(
        f"/api/v1/purchases/{purchase_id}/agreement/review",
        headers=buyer_headers,
        json={"action": "request_changes", "notes": "Add parking slot number B-12"},
    )
    assert req_changes.status_code == 200

    ag2 = client.post(
        f"/api/v1/purchases/{purchase_id}/agreement/generate",
        headers=owner_headers,
        json={"change_notes": "Added slot B-12"},
    )
    assert ag2.status_code == 200
    assert ag2.json()["data"]["sale_agreement"]["version"] == 2

    # Cannot sign before buyer review approval
    assert (
        client.post(
            f"/api/v1/purchases/{purchase_id}/agreement/sign",
            headers=buyer_headers,
            json={"signature_png": f"data:image/png;base64,{TINY_PNG_B64}"},
        ).status_code
        == 409
    )

    approve_ag = client.post(
        f"/api/v1/purchases/{purchase_id}/agreement/review",
        headers=buyer_headers,
        json={"action": "approve"},
    )
    assert approve_ag.status_code == 200
    assert approve_ag.json()["data"]["status"] == "PENDING_BUYER_SIGNATURE"

    # 6. Sequential signatures (Owner cannot sign before Buyer)
    assert (
        client.post(
            f"/api/v1/purchases/{purchase_id}/agreement/sign",
            headers=owner_headers,
            json={"signature_png": f"data:image/png;base64,{TINY_PNG_B64}"},
        ).status_code
        in (403, 409)
    )

    b_sign = client.post(
        f"/api/v1/purchases/{purchase_id}/agreement/sign",
        headers=buyer_headers,
        json={"signature_png": f"data:image/png;base64,{TINY_PNG_B64}"},
    )
    assert b_sign.status_code == 200
    assert b_sign.json()["data"]["status"] == "PENDING_OWNER_SIGNATURE"

    o_sign = client.post(
        f"/api/v1/purchases/{purchase_id}/agreement/sign",
        headers=owner_headers,
        json={"signature_png": f"data:image/png;base64,{TINY_PNG_B64}"},
    )
    assert o_sign.status_code == 200
    assert o_sign.json()["data"]["sale_agreement"]["agreement_status"] == "SIGNED"
    assert o_sign.json()["data"]["status"] in ("SIGNED", "ADVANCE_PENDING")

    # 7 & 8. Advance Payment + Verification + Receipt PDF + Balance Payment + Verification
    png_bytes = base64.b64decode(TINY_PNG_B64)
    utr1 = f"UTRADV{uuid4().hex[:8].upper()}"
    adv_res = client.post(
        f"/api/v1/purchases/{purchase_id}/payments",
        headers=buyer_headers,
        data={
            "payment_stage": "ADVANCE",
            "amount": "2200000",
            "payment_method": "UPI",
            "utr_reference": utr1,
            "payment_date": date.today().isoformat(),
        },
        files={"screenshot": ("adv.png", png_bytes, "image/png")},
    )
    assert adv_res.status_code == 200
    adv_pay_id = adv_res.json()["data"]["payments"][0]["id"]
    assert adv_res.json()["data"]["payments"][0]["status"] == "PENDING_VERIFICATION"

    # Duplicate UTR rejected
    dup_res = client.post(
        f"/api/v1/purchases/{purchase_id}/payments",
        headers=buyer_headers,
        data={
            "payment_stage": "ADVANCE",
            "amount": "2200000",
            "payment_method": "UPI",
            "utr_reference": utr1,
            "payment_date": date.today().isoformat(),
        },
        files={"screenshot": ("dup.png", png_bytes, "image/png")},
    )
    assert dup_res.status_code == 409

    # Receipt PDF blocked before verification
    assert (
        client.get(
            f"/api/v1/purchases/{purchase_id}/payments/{adv_pay_id}/receipt.pdf",
            headers=buyer_headers,
        ).status_code
        == 409
    )

    # Buyer cannot self-verify
    assert (
        client.post(
            f"/api/v1/purchases/{purchase_id}/payments/{adv_pay_id}/verify",
            headers=buyer_headers,
            json={"action": "verify"},
        ).status_code
        == 403
    )

    adv_verify = client.post(
        f"/api/v1/purchases/{purchase_id}/payments/{adv_pay_id}/verify",
        headers=owner_headers,
        json={"action": "verify", "remarks": "Received in bank"},
    )
    assert adv_verify.status_code == 200
    assert adv_verify.json()["data"]["status"] in ("ADVANCE_VERIFIED", "BALANCE_PENDING")

    receipt_pdf = client.get(
        f"/api/v1/purchases/{purchase_id}/payments/{adv_pay_id}/receipt.pdf",
        headers=buyer_headers,
    )
    assert receipt_pdf.status_code == 200
    assert receipt_pdf.content[:4] == b"%PDF"

    # Balance payment with Home Loan tracking
    utr2 = f"UTRBAL{uuid4().hex[:8].upper()}"
    bal_res = client.post(
        f"/api/v1/purchases/{purchase_id}/payments",
        headers=buyer_headers,
        data={
            "payment_stage": "BALANCE",
            "amount": "10000000",
            "payment_method": "HOME_LOAN",
            "utr_reference": utr2,
            "payment_date": date.today().isoformat(),
            "loan_bank_name": "SBI",
            "loan_application_status": "DISBURSED",
            "loan_disbursed_amount": "10000000",
        },
        files={"screenshot": ("bal.png", png_bytes, "image/png")},
    )
    assert bal_res.status_code == 200
    bal_pay_id = [p for p in bal_res.json()["data"]["payments"] if p["payment_stage"] == "BALANCE"][0]["id"]

    bal_verify = client.post(
        f"/api/v1/purchases/{purchase_id}/payments/{bal_pay_id}/verify",
        headers=owner_headers,
        json={"action": "verify", "remarks": "Loan disbursement confirmed"},
    )
    assert bal_verify.status_code == 200
    assert bal_verify.json()["data"]["status"] in ("PAYMENT_COMPLETED", "REGISTRATION_PENDING")
    assert bal_verify.json()["data"]["payment_summary"]["remaining_balance"] == 0.0

    # 9. Registration Tracking & Proof
    reg_res = client.put(
        f"/api/v1/purchases/{purchase_id}/registration",
        headers=owner_headers,
        json={
            "sale_deed_status": "EXECUTED",
            "appointment_date": (date.today() + timedelta(days=5)).isoformat(),
            "registration_status": "REGISTERED",
            "registration_office": "Coimbatore North SRO",
            "registration_reference_number": "DOC-2026-991",
        },
    )
    assert reg_res.status_code == 200
    assert reg_res.json()["data"]["registration"]["registration_status"] == "REGISTERED"
    assert reg_res.json()["data"]["status"] in ("REGISTERED", "POSSESSION_PENDING")

    proof_up = client.post(
        f"/api/v1/purchases/{purchase_id}/registration/proof",
        headers=owner_headers,
        files={"file": ("deed-proof.png", png_bytes, "image/png")},
    )
    assert proof_up.status_code == 200
    assert client.get(f"/api/v1/purchases/{purchase_id}/registration/proof", headers=buyer_headers).status_code == 200
    assert client.get(f"/api/v1/purchases/{purchase_id}/registration/proof", headers=other_buyer_headers).status_code == 403

    # 10. Dual Handover Confirmation -> TRANSACTION_COMPLETED + Property.status == SOLD
    ho_owner = client.post(
        f"/api/v1/purchases/{purchase_id}/handover/confirm",
        headers=owner_headers,
        json={"handover_date": date.today().isoformat(), "remarks": "Keys delivered"},
    )
    assert ho_owner.status_code == 200
    assert ho_owner.json()["data"]["status"] == "POSSESSION_PENDING"

    ho_buyer = client.post(
        f"/api/v1/purchases/{purchase_id}/handover/confirm",
        headers=buyer_headers,
        json={"handover_date": date.today().isoformat(), "remarks": "Keys received"},
    )
    assert ho_buyer.status_code == 200
    assert ho_buyer.json()["data"]["status"] == "TRANSACTION_COMPLETED"
    assert ho_buyer.json()["data"]["property_summary"]["status"] == "SOLD"

    # Confirm SOLD property excluded from available Buyer search
    avail = client.get("/api/v1/properties", params={"status": "AVAILABLE"}).json()["data"]
    assert all(item["id"] != prop_id for item in avail)
