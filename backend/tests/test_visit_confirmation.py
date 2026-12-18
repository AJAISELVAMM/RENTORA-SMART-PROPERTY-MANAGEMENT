from datetime import date, timedelta

from tests.test_auth import client
from tests.test_purchase_workflow import create_sale_property
from tests.test_rental_payments_and_occupancy import register_and_login


def test_visit_confirmation_accept_reject_and_reschedule_flows():
    owner_id, owner_headers = register_and_login("OWNER")
    buyer_id, buyer_headers = register_and_login("BUYER")
    other_owner_id, other_owner_headers = register_and_login("OWNER")
    prop_id = create_sale_property(owner_id, title="RS Puram Corner Residence")

    req_date = (date.today() + timedelta(days=3)).isoformat()

    # 1. Buyer schedules visit -> PENDING
    v_res = client.post(
        "/api/v1/visits",
        headers=buyer_headers,
        json={
            "property_id": prop_id,
            "preferred_visit_date": req_date,
            "preferred_visit_time": "10:30",
            "message": "Morning visit works best.",
        },
    )
    assert v_res.status_code == 200
    visit_id = v_res.json()["data"]["id"]
    assert v_res.json()["data"]["visit_status"] == "PENDING"
    assert v_res.json()["data"]["owner_summary"] is None

    # Buyer sees PENDING visit, Owner sees request with buyer details & address
    buyer_list = client.get("/api/v1/visits/buyer", headers=buyer_headers).json()["data"]
    assert any(v["id"] == visit_id and v["visit_status"] == "PENDING" for v in buyer_list)
    owner_list = client.get("/api/v1/visits/owner", headers=owner_headers).json()["data"]
    owner_item = next(v for v in owner_list if v["id"] == visit_id)
    assert owner_item["buyer_summary"]["id"] == buyer_id
    assert owner_item["property_summary"]["id"] == prop_id

    # Owner notification created
    owner_notifs = client.get("/api/v1/notifications", headers=owner_headers).json()["data"]
    assert any(n["reference_type"] == "visit" and n["reference_id"] == visit_id for n in owner_notifs)

    # Other owner cannot accept/reject/reschedule
    assert client.patch(f"/api/v1/visits/{visit_id}/accept", headers=other_owner_headers, json={}).status_code == 403

    # Cannot proceed to purchase while PENDING
    assert (
        client.post(
            "/api/v1/purchases",
            headers=buyer_headers,
            json={
                "enquiry_id": visit_id,
                "offered_price": 12000000,
                "payment_method": "FULL_PAYMENT",
                "expected_purchase_date": (date.today() + timedelta(days=30)).isoformat(),
            },
        ).status_code
        == 409
    )

    # 2. Owner reschedules -> RESCHEDULE_REQUESTED (NOT ACCEPTED yet!)
    prop_new_date = (date.today() + timedelta(days=5)).isoformat()
    resched = client.patch(
        f"/api/v1/visits/{visit_id}/reschedule",
        headers=owner_headers,
        json={
            "proposed_visit_date": prop_new_date,
            "proposed_visit_time": "16:00",
            "owner_message": "Can we meet at 4 PM instead?",
        },
    )
    assert resched.status_code == 200
    assert resched.json()["data"]["visit_status"] == "RESCHEDULE_REQUESTED"

    # Owner cannot force-accept while awaiting buyer response
    assert client.patch(f"/api/v1/visits/{visit_id}/accept", headers=owner_headers, json={}).status_code == 409

    # Buyer rejects proposed schedule -> RESCHEDULE_REJECTED
    b_rej = client.patch(
        f"/api/v1/visits/{visit_id}/reject-reschedule",
        headers=buyer_headers,
        json={"buyer_response": "4 PM clashes with office"},
    )
    assert b_rej.status_code == 200
    assert b_rej.json()["data"]["visit_status"] == "RESCHEDULE_REJECTED"

    # Buyer submits another date/time -> returns to PENDING
    b_new = client.patch(
        f"/api/v1/visits/{visit_id}/buyer-reschedule",
        headers=buyer_headers,
        json={
            "preferred_visit_date": (date.today() + timedelta(days=6)).isoformat(),
            "preferred_visit_time": "11:30",
        },
    )
    assert b_new.status_code == 200
    assert b_new.json()["data"]["visit_status"] == "PENDING"

    # Owner proposes another schedule -> Buyer ACCEPTS -> ACCEPTED
    resched2 = client.patch(
        f"/api/v1/visits/{visit_id}/reschedule",
        headers=owner_headers,
        json={
            "proposed_visit_date": (date.today() + timedelta(days=7)).isoformat(),
            "proposed_visit_time": "12:00",
            "owner_message": "Noon on Sunday confirmed.",
        },
    )
    assert resched2.status_code == 200

    b_acc = client.patch(f"/api/v1/visits/{visit_id}/accept-reschedule", headers=buyer_headers, json={})
    assert b_acc.status_code == 200
    assert b_acc.json()["data"]["visit_status"] == "ACCEPTED"
    assert b_acc.json()["data"]["confirmed_visit_time"] == "12:00"
    assert b_acc.json()["data"]["owner_summary"] is not None

    # Proceed to purchase works once, blocks duplicate for same accepted visit
    pr1 = client.post(
        "/api/v1/purchases",
        headers=buyer_headers,
        json={
            "enquiry_id": visit_id,
            "offered_price": 12000000,
            "payment_method": "FULL_PAYMENT",
            "expected_purchase_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert pr1.status_code == 200
    pr_dup = client.post(
        "/api/v1/purchases",
        headers=buyer_headers,
        json={
            "enquiry_id": visit_id,
            "offered_price": 12100000,
            "payment_method": "FULL_PAYMENT",
            "expected_purchase_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert pr_dup.status_code == 409

    # 3. Direct Accept and Direct Reject test
    v2 = client.post(
        "/api/v1/visits",
        headers=buyer_headers,
        json={"property_id": prop_id, "preferred_visit_date": req_date, "preferred_visit_time": "09:30"},
    ).json()["data"]["id"]
    acc2 = client.patch(f"/api/v1/visits/{v2}/accept", headers=owner_headers, json={})
    assert acc2.status_code == 200 and acc2.json()["data"]["visit_status"] == "ACCEPTED"

    v3 = client.post(
        "/api/v1/visits",
        headers=buyer_headers,
        json={"property_id": prop_id, "preferred_visit_date": req_date, "preferred_visit_time": "17:00"},
    ).json()["data"]["id"]
    rej3 = client.patch(
        f"/api/v1/visits/{v3}/reject",
        headers=owner_headers,
        json={"rejection_reason": "Unavailable at 5 PM"},
    )
    assert rej3.status_code == 200
    assert rej3.json()["data"]["visit_status"] == "REJECTED"
    assert rej3.json()["data"]["rejection_reason"] == "Unavailable at 5 PM"
