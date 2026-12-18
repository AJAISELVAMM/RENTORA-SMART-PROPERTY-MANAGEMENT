import base64
from datetime import date, timedelta
from decimal import Decimal
import io
from uuid import uuid4

from PIL import Image
from sqlalchemy import select

from app.main import create_app
from app.models.core import (
    Notification,
    Property,
    RentBillingRecord,
    RentalAgreement,
    RentalContract,
    RentalRequest,
)
from app.services.rental_service import (
    ensure_billing_records_for_contract,
    sync_billing_record_totals,
)
from app.services.scheduler_service import (
    get_scheduler_status,
    run_daily_rental_automation,
    shutdown_scheduler,
    start_scheduler,
)
from tests.test_auth import TestingSession, client
from tests.test_rental_payments_and_occupancy import register_and_login


def _png_bytes(color=(16, 120, 200), size=(240, 240)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _sig_data_url() -> str:
    return "data:image/png;base64," + base64.b64encode(_png_bytes((20, 30, 40), (120, 48))).decode()


def _create_property(owner_id: str, title: str, rent: int, deposit: int) -> str:
    db = TestingSession()
    prop = Property(
        owner_id=owner_id,
        title=title,
        purpose="RENT",
        category="Residential",
        property_type="Apartment",
        city="Chennai",
        state="Tamil Nadu",
        address=f"101 {title} Road",
        full_address=f"101 {title} Road, Chennai, Tamil Nadu",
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


def _create_active_tenancy(
    *,
    owner_id: str,
    tenant_id: str,
    property_id: str,
    monthly_rent: Decimal,
    deposit: Decimal,
    start_date: date,
    end_date: date,
    rent_due_day: int = 5,
    duration_months: int = 12,
    agreement_number: str | None = None,
) -> tuple[str, str]:
    db = TestingSession()
    prop = db.get(Property, property_id)
    prop.status = "OCCUPIED"
    contract = RentalContract(
        property_id=property_id,
        owner_id=owner_id,
        tenant_id=tenant_id,
        monthly_rent=monthly_rent,
        security_deposit=deposit,
        rental_duration_months=duration_months,
        start_date=start_date,
        end_date=end_date,
        rent_due_day=rent_due_day,
        contract_status="ACTIVE",
    )
    db.add(contract)
    db.flush()
    ag = RentalAgreement(
        rental_contract_id=contract.id,
        agreement_number=agreement_number or f"RA-TEST-{uuid4().hex[:8].upper()}",
        agreement_type="Residential Rental Agreement",
        agreement_status="ACTIVE",
        owner_signature_status="SIGNED",
        tenant_signature_status="SIGNED",
        start_date=start_date,
        end_date=end_date,
        structured_terms={
            "monthly_rent": float(monthly_rent),
            "security_deposit": float(deposit),
            "rental_duration_months": duration_months,
            "rent_due_day": rent_due_day,
            "clauses": ["Monthly rent payable by due day."],
        },
        version=1,
    )
    db.add(ag)
    db.commit()
    db.refresh(contract)
    db.refresh(ag)
    cid, aid = contract.id, ag.id
    db.close()
    return cid, aid


def _submit_and_approve_rent(
    *,
    tenant_headers: dict,
    owner_headers: dict,
    contract_id: str,
    agreement_id: str,
    billing_period: str,
    amount: str,
    payment_date: date,
):
    utr = f"UTR-{uuid4().hex[:10].upper()}"
    sub = client.post(
        "/api/v1/payments/submit",
        headers=tenant_headers,
        json={
            "rental_contract_id": contract_id,
            "agreement_id": agreement_id,
            "billing_period": billing_period,
            "amount": amount,
            "payment_method": "UPI",
            "transaction_reference": utr,
            "payment_date": payment_date.isoformat(),
        },
    )
    assert sub.status_code == 200, sub.text
    pay_id = sub.json()["data"]["id"]

    proof = client.post(
        f"/api/v1/payments/{pay_id}/proof",
        headers=tenant_headers,
        files={"file": ("proof.png", _png_bytes(), "image/png")},
    )
    assert proof.status_code == 200, proof.text

    app_res = client.post(f"/api/v1/payments/{pay_id}/approve", headers=owner_headers)
    assert app_res.status_code == 200, app_res.text
    return pay_id, app_res.json()


def test_automatic_monthly_billing_december_to_january_to_february():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    prop_id = _create_property(owner_id, "Dec-Jan Transition Flat", rent=18000, deposit=36000)

    # Active agreement from 2026-12-01 to 2027-02-28 (so Dec 2026, Jan 2027, Feb 2027 are valid; Mar 2027 is outside)
    contract_id, ag_id = _create_active_tenancy(
        owner_id=owner_id,
        tenant_id=tenant_id,
        property_id=prop_id,
        monthly_rent=Decimal("18000.00"),
        deposit=Decimal("36000.00"),
        start_date=date(2026, 12, 1),
        end_date=date(2027, 2, 28),
        rent_due_day=5,
        duration_months=3,
    )

    # 1. Generate December 2026 billing as of 2026-12-18
    db = TestingSession()
    contract = db.get(RentalContract, contract_id)
    recs = ensure_billing_records_for_contract(db, contract, ag_id, as_of_date=date(2026, 12, 18))
    assert [r.billing_period for r in recs] == ["2026-12"]
    assert recs[0].due_date == date(2026, 12, 5)
    assert recs[0].rent_amount == Decimal("18000.00")
    db.close()

    # 2. Unverified payment must NOT change outstanding balance
    utr_unverified = f"UTR-PEND-{uuid4().hex[:8].upper()}"
    sub_pending = client.post(
        "/api/v1/payments/submit",
        headers=tenant_headers,
        json={
            "rental_contract_id": contract_id,
            "agreement_id": ag_id,
            "billing_period": "2026-12",
            "amount": "18000",
            "payment_method": "UPI",
            "transaction_reference": utr_unverified,
            "payment_date": "2026-12-18",
        },
    )
    assert sub_pending.status_code == 200
    pending_pay_id = sub_pending.json()["data"]["id"]

    db = TestingSession()
    dec_rec = db.scalar(
        select(RentBillingRecord).where(
            RentBillingRecord.rental_contract_id == contract_id,
            RentBillingRecord.billing_period == "2026-12",
        )
    )
    sync_billing_record_totals(db, dec_rec, as_of_date=date(2026, 12, 18))
    assert dec_rec.paid_amount == Decimal("0.00")
    assert dec_rec.outstanding_amount == Decimal("18000.00")
    db.close()

    # 3. Verify December 2026 payment -> PAID and automatically creates January 2027 billing!
    approve_dec = client.post(f"/api/v1/payments/{pending_pay_id}/approve", headers=owner_headers)
    assert approve_dec.status_code == 200
    assert approve_dec.json()["meta"]["next_billing_period"] == "2027-01"

    db = TestingSession()
    dec_after = db.scalar(
        select(RentBillingRecord).where(
            RentBillingRecord.rental_contract_id == contract_id,
            RentBillingRecord.billing_period == "2026-12",
        )
    )
    jan_rec = db.scalar(
        select(RentBillingRecord).where(
            RentBillingRecord.rental_contract_id == contract_id,
            RentBillingRecord.billing_period == "2027-01",
        )
    )
    assert dec_after.billing_status == "PAID"
    assert dec_after.outstanding_amount == Decimal("0.00")
    assert jan_rec is not None
    assert jan_rec.billing_month_label == "January 2027"
    assert jan_rec.due_date == date(2027, 1, 5)
    assert jan_rec.rent_amount == Decimal("18000.00")
    assert jan_rec.billing_status == "PENDING"
    db.close()

    # 4. Verify January 2027 payment -> PAID and automatically creates February 2027 billing!
    _, jan_res = _submit_and_approve_rent(
        tenant_headers=tenant_headers,
        owner_headers=owner_headers,
        contract_id=contract_id,
        agreement_id=ag_id,
        billing_period="2027-01",
        amount="18000",
        payment_date=date(2027, 1, 4),
    )
    assert jan_res["meta"]["next_billing_period"] == "2027-02"

    # 5. Verify February 2027 payment -> PAID and does NOT create March 2027 (outside agreement end_date 2027-02-28)
    _, feb_res = _submit_and_approve_rent(
        tenant_headers=tenant_headers,
        owner_headers=owner_headers,
        contract_id=contract_id,
        agreement_id=ag_id,
        billing_period="2027-02",
        amount="18000",
        payment_date=date(2027, 2, 3),
    )
    assert feb_res["meta"]["next_billing_period"] is None

    db = TestingSession()
    all_bills = db.scalars(
        select(RentBillingRecord)
        .where(RentBillingRecord.rental_contract_id == contract_id)
        .order_by(RentBillingRecord.billing_period.asc())
    ).all()
    assert [b.billing_period for b in all_bills] == ["2026-12", "2027-01", "2027-02"]
    assert all(b.billing_status == "PAID" for b in all_bills)
    db.close()

    # Previous months' payment history is preserved
    hist = client.get("/api/v1/payments/my-payments", headers=tenant_headers).json()["data"]
    periods_paid = {p["billing_period"] for p in hist if p["rental_contract_id"] == contract_id and p["payment_status"] == "PAID"}
    assert periods_paid == {"2026-12", "2027-01", "2027-02"}


def test_rent_due_notifications_schedule_dedupe_and_stop_on_paid():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    prop_id = _create_property(owner_id, "Maple Residency", rent=12500, deposit=25000)

    contract_id, ag_id = _create_active_tenancy(
        owner_id=owner_id,
        tenant_id=tenant_id,
        property_id=prop_id,
        monthly_rent=Decimal("12500.00"),
        deposit=Decimal("25000.00"),
        start_date=date(2027, 1, 1),
        end_date=date(2027, 12, 31),
        rent_due_day=10,
        duration_months=12,
    )

    # Run scheduler on each milestone day for January 2027 (due_date = 2027-01-10):
    # -5d: Jan 5, -2d: Jan 8, 0d: Jan 10, +1d: Jan 11, +3d: Jan 13
    for run_day in (date(2027, 1, 5), date(2027, 1, 5), date(2027, 1, 8), date(2027, 1, 10), date(2027, 1, 11), date(2027, 1, 13)):
        db = TestingSession()
        run_daily_rental_automation(db, run_date=run_day)
        db.close()

    db = TestingSession()
    t_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == tenant_id,
            Notification.tenancy_id == contract_id,
            Notification.billing_period == "2027-01",
            Notification.notification_type == "RENT_DUE",
        )
    ).all()
    o_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == owner_id,
            Notification.tenancy_id == contract_id,
            Notification.billing_period == "2027-01",
            Notification.notification_type == "RENT_DUE",
        )
    ).all()

    # Exact 5 tenant milestones (no duplicate from repeated Jan 5 run)
    assert {n.event_key for n in t_notifs} == {
        "RENT_DUE_MINUS_5",
        "RENT_DUE_MINUS_2",
        "RENT_DUE_TODAY",
        "RENT_OVERDUE_PLUS_1",
        "RENT_OVERDUE_PLUS_3",
    }
    assert len(t_notifs) == 5

    # Verify required metadata & Pay Rent action
    sample = t_notifs[0]
    assert sample.metadata_json["property_name"] == "Maple Residency"
    assert sample.metadata_json["owner_name"]
    assert sample.metadata_json["billing_month_label"] == "January 2027"
    assert sample.metadata_json["rent_amount"] == 12500.0
    assert sample.metadata_json["due_date"] == "2027-01-10"
    assert sample.metadata_json["actions"][0]["label"] == "Pay Rent"

    # Owner got pending + overdue notifications
    assert {n.event_key for n in o_notifs} == {
        "OWNER_RENT_PENDING",
        "OWNER_RENT_OVERDUE_PLUS_1",
        "OWNER_RENT_OVERDUE_PLUS_3",
    }
    db.close()

    # Now test February 2027: pay & verify BEFORE due date (-5d sent on Feb 5, paid on Feb 6 -> -2d/due/overdue NOT sent)
    db = TestingSession()
    run_daily_rental_automation(db, run_date=date(2027, 2, 5))
    db.close()

    _submit_and_approve_rent(
        tenant_headers=tenant_headers,
        owner_headers=owner_headers,
        contract_id=contract_id,
        agreement_id=ag_id,
        billing_period="2027-02",
        amount="12500",
        payment_date=date(2027, 2, 6),
    )

    for run_day in (date(2027, 2, 8), date(2027, 2, 10), date(2027, 2, 11), date(2027, 2, 13)):
        db = TestingSession()
        run_daily_rental_automation(db, run_date=run_day)
        db.close()

    db = TestingSession()
    feb_t_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == tenant_id,
            Notification.tenancy_id == contract_id,
            Notification.billing_period == "2027-02",
            Notification.notification_type == "RENT_DUE",
        )
    ).all()
    assert [n.event_key for n in feb_t_notifs] == ["RENT_DUE_MINUS_5"]

    # Owner also received proof submitted and verified notifications
    owner_pay_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == owner_id,
            Notification.tenancy_id == contract_id,
            Notification.billing_period == "2027-02",
            Notification.notification_type == "PAYMENT",
        )
    ).all()
    assert {"OWNER_PAYMENT_SUBMITTED", "OWNER_PAYMENT_PROOF_UPLOADED", "OWNER_PAYMENT_VERIFIED"}.issubset(
        {n.event_key for n in owner_pay_notifs}
    )
    db.close()


def test_agreement_expiry_reminders_and_full_renewal_workflow():
    owner_id, owner_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")
    prop_id = _create_property(owner_id, "ABC Apartment", rent=20000, deposit=50000)

    contract_id, ag_id = _create_active_tenancy(
        owner_id=owner_id,
        tenant_id=tenant_id,
        property_id=prop_id,
        monthly_rent=Decimal("20000.00"),
        deposit=Decimal("50000.00"),
        start_date=date(2027, 1, 1),
        end_date=date(2027, 12, 31),
        rent_due_day=5,
        duration_months=12,
    )

    # Trigger 30d, 15d, 7d, 3d, 0d reminders
    for d in (date(2027, 12, 1), date(2027, 12, 16), date(2027, 12, 24), date(2027, 12, 28), date(2027, 12, 31)):
        db = TestingSession()
        run_daily_rental_automation(db, run_date=d)
        db.close()

    db = TestingSession()
    ag_mid = db.get(RentalAgreement, ag_id)
    assert ag_mid.agreement_status == "EXPIRING_SOON"
    t_exp_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == tenant_id,
            Notification.agreement_id == ag_id,
            Notification.notification_type == "EXPIRY",
        )
    ).all()
    o_exp_notifs = db.scalars(
        select(Notification).where(
            Notification.user_id == owner_id,
            Notification.agreement_id == ag_id,
            Notification.notification_type == "EXPIRY",
        )
    ).all()
    assert {n.event_key for n in t_exp_notifs} == {
        "AGREEMENT_EXPIRY_MINUS_30",
        "AGREEMENT_EXPIRY_MINUS_15",
        "AGREEMENT_EXPIRY_MINUS_7",
        "AGREEMENT_EXPIRY_MINUS_3",
        "AGREEMENT_EXPIRY_TODAY",
    }
    assert {n.event_key for n in o_exp_notifs} == {
        "OWNER_AGREEMENT_EXPIRY_MINUS_30",
        "OWNER_AGREEMENT_EXPIRY_MINUS_15",
        "OWNER_AGREEMENT_EXPIRY_MINUS_7",
        "OWNER_AGREEMENT_EXPIRY_MINUS_3",
        "OWNER_AGREEMENT_EXPIRY_TODAY",
    }
    assert "31 December 2027" in t_exp_notifs[0].message
    assert [a["label"] for a in t_exp_notifs[0].metadata_json["actions"]] == [
        "View Agreement",
        "Request Renewal",
        "Contact Owner",
    ]
    assert [a["label"] for a in o_exp_notifs[0].metadata_json["actions"]] == [
        "View Agreement",
        "Initiate Renewal",
        "Contact Tenant",
    ]
    db.close()

    # Create a second property to test post-expiry status & notification when NOT renewed
    prop_exp_id = _create_property(owner_id, "Expired Flat", rent=14000, deposit=28000)
    exp_contract_id, exp_ag_id = _create_active_tenancy(
        owner_id=owner_id,
        tenant_id=tenant_id,
        property_id=prop_exp_id,
        monthly_rent=Decimal("14000.00"),
        deposit=Decimal("28000.00"),
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 10),
    )
    db = TestingSession()
    run_daily_rental_automation(db, run_date=date(2026, 12, 18))
    exp_ag = db.get(RentalAgreement, exp_ag_id)
    exp_c = db.get(RentalContract, exp_contract_id)
    assert exp_ag.agreement_status == "EXPIRED"
    assert exp_c.contract_status == "EXPIRED"
    post_exp_notifs = db.scalars(
        select(Notification).where(
            Notification.agreement_id == exp_ag_id,
            Notification.event_key.in_(["AGREEMENT_EXPIRED", "OWNER_AGREEMENT_EXPIRED"]),
        )
    ).all()
    assert len(post_exp_notifs) == 2
    # Cannot generate new billing outside expired agreement period
    sub_blocked = client.post(
        "/api/v1/payments/submit",
        headers=tenant_headers,
        json={
            "rental_contract_id": exp_contract_id,
            "agreement_id": exp_ag_id,
            "billing_period": "2027-01",
            "amount": "14000",
            "payment_method": "UPI",
            "transaction_reference": f"UTR-EXP-{uuid4().hex[:8].upper()}",
            "payment_date": "2027-01-05",
        },
    )
    assert sub_blocked.status_code in {403, 409}
    db.close()

    # Now test full renewal workflow for ABC Apartment:
    # 1. Tenant clicks Request Renewal
    req_res = client.post(
        f"/api/v1/agreements/{ag_id}/request-renewal",
        headers=tenant_headers,
        json={
            "requested_rent": 20000,
            "security_deposit": 50000,
            "rental_duration_months": 12,
            "proposed_start_date": "2028-01-01",
            "rent_due_day": 5,
            "additional_message": "Would like to renew for another 12 months.",
        },
    )
    assert req_res.status_code == 200, req_res.text
    rr_id = req_res.json()["data"]["id"]
    assert req_res.json()["meta"]["agreement_status"] == "RENEWAL_REQUESTED"

    # Owner receives renewal notification
    owner_notifs = client.get("/api/v1/notifications", headers=owner_headers).json()["data"]
    assert any(n["event_key"] == "RENEWAL_REQUESTED" and n["reference_id"] == rr_id for n in owner_notifs)

    # 2. Owner proposes updated terms (22000/month)
    mod_res = client.post(
        f"/api/v1/rentals/requests/{rr_id}/modify-terms",
        headers=owner_headers,
        json={
            "requested_rent": 22000,
            "security_deposit": 55000,
            "rental_duration_months": 12,
            "expected_move_in_date": "2028-01-01",
            "rent_due_day": 5,
            "owner_notes": "Annual 10% rent revision.",
        },
    )
    assert mod_res.status_code == 200
    assert mod_res.json()["data"]["status"] == "TERMS_UPDATED"

    # 3. Tenant accepts updated terms -> New agreement generated (linked to old agreement)
    t_acc = client.post(f"/api/v1/rentals/requests/{rr_id}/tenant-accept", headers=tenant_headers, json={})
    assert t_acc.status_code == 200
    new_ag_id = t_acc.json()["data"]["rental_agreement_id"]
    new_contract_id = t_acc.json()["data"]["rental_contract_id"]
    assert new_ag_id and new_ag_id != ag_id

    # 4. Both parties sign the new agreement
    sig = _sig_data_url()
    s1 = client.post(f"/api/v1/agreements/{new_ag_id}/sign", headers=tenant_headers, json={"signature_png": sig, "expected_version": 1})
    assert s1.status_code == 200
    s2 = client.post(f"/api/v1/agreements/{new_ag_id}/sign", headers=owner_headers, json={"signature_png": sig, "expected_version": 1})
    assert s2.status_code == 200
    assert s2.json()["data"]["previous_agreement_id"] == ag_id
    assert s2.json()["data"]["has_final_document"] is True

    # Activation rule: start_date 2028-01-01 is in the future while old agreement is still active -> SIGNED until 2028-01-01
    assert s2.json()["data"]["agreement_status"] == "SIGNED"

    # 5. When 2028-01-01 arrives, scheduler automatically activates the renewed agreement and marks old agreement EXPIRED
    db = TestingSession()
    summary = run_daily_rental_automation(db, run_date=date(2028, 1, 1))
    assert summary["activated_renewals"] >= 1
    new_ag = db.get(RentalAgreement, new_ag_id)
    old_ag = db.get(RentalAgreement, ag_id)
    new_c = db.get(RentalContract, new_contract_id)
    assert new_ag.agreement_status == "ACTIVE"
    assert new_c.contract_status == "ACTIVE"
    assert old_ag.agreement_status == "EXPIRED"
    db.close()

    # Old agreement remains accessible in history
    agreements_list = client.get("/api/v1/agreements", headers=tenant_headers).json()["data"]
    assert {a["id"] for a in agreements_list} >= {ag_id, new_ag_id}


def test_multi_property_isolation_and_scheduler_persistence():
    owner_1_id, owner_1_headers = register_and_login("OWNER")
    owner_2_id, owner_2_headers = register_and_login("OWNER")
    tenant_id, tenant_headers = register_and_login("TENANT")

    prop_1 = _create_property(owner_1_id, "Skyline Studio", rent=9000, deposit=18000)
    prop_2 = _create_property(owner_2_id, "Garden Villa", rent=24000, deposit=48000)

    c1, ag1 = _create_active_tenancy(
        owner_id=owner_1_id,
        tenant_id=tenant_id,
        property_id=prop_1,
        monthly_rent=Decimal("9000.00"),
        deposit=Decimal("18000.00"),
        start_date=date(2027, 1, 1),
        end_date=date(2027, 6, 30),
        rent_due_day=5,
    )
    c2, ag2 = _create_active_tenancy(
        owner_id=owner_2_id,
        tenant_id=tenant_id,
        property_id=prop_2,
        monthly_rent=Decimal("24000.00"),
        deposit=Decimal("48000.00"),
        start_date=date(2027, 1, 1),
        end_date=date(2027, 12, 31),
        rent_due_day=15,
    )

    db = TestingSession()
    # Run on 2027-06-15:
    # - Property 1 expires 2027-06-30 (15 days left -> 15d expiry reminder for Owner 1 & Tenant)
    # - Property 2 has rent due 2027-06-15 (0 days -> due today reminder for Owner 2 & Tenant)
    run_daily_rental_automation(db, run_date=date(2027, 6, 15))
    db.close()

    o1_notifs = client.get("/api/v1/notifications", headers=owner_1_headers).json()["data"]
    o2_notifs = client.get("/api/v1/notifications", headers=owner_2_headers).json()["data"]
    t_notifs = client.get("/api/v1/notifications", headers=tenant_headers).json()["data"]

    assert any(n["property_id"] == prop_1 and n["notification_type"] == "EXPIRY" for n in o1_notifs)
    assert all(n["property_id"] != prop_2 for n in o1_notifs)
    assert any(n["property_id"] == prop_2 and n["notification_type"] == "RENT_DUE" for n in o2_notifs)
    assert all(n["property_id"] != prop_1 for n in o2_notifs)
    assert any(n["property_id"] == prop_1 and n["notification_type"] == "EXPIRY" for n in t_notifs)
    assert any(n["property_id"] == prop_2 and n["notification_type"] == "RENT_DUE" for n in t_notifs)

    # Scheduler startup/restart resilience
    app_instance = create_app()
    assert app_instance is not None
    start_scheduler()
    status = get_scheduler_status()
    assert status["running"] is True
    assert any(j["id"] == "daily_rental_automation" for j in status["jobs"])
    shutdown_scheduler()
    start_scheduler()
    status_after_restart = get_scheduler_status()
    assert status_after_restart["running"] is True
    shutdown_scheduler()
