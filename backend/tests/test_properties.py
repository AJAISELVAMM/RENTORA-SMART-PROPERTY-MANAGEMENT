from fastapi.testclient import TestClient
from tests.test_auth import client, TestingSession
from app.models.core import Property, User
from app.utils.security import hash_password

def test_owner_property_create_and_search():
    admin = User(
        full_name="Property Test Admin",
        email="property-admin@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="ADMIN",
        is_verified=True,
    )
    db = TestingSession()
    db.add(admin)
    db.commit()
    reg=client.post("/api/v1/auth/register",json={"full_name":"Owner","email":"owner2@example.com","password":"StrongPass123!","role":"TENANT"})
    assert reg.status_code==200
    assert reg.json()["data"]["is_verified"] is True
    admin_login=client.post("/api/v1/auth/login",json={"email":admin.email,"password":"StrongPass123!"})
    admin_token=admin_login.json()["data"]["access_token"]
    elevated=client.put(
        f"/api/v1/admin/users/{reg.json()['data']['id']}/role",
        headers={"Authorization":f"Bearer {admin_token}"},
        json={"role":"OWNER"},
    )
    assert elevated.status_code==200
    login=client.post("/api/v1/auth/login",json={"email":"owner2@example.com","password":"StrongPass123!"})
    token=login.json()["data"]["access_token"]
    headers={"Authorization":f"Bearer {token}"}
    created=client.post("/api/v1/properties",headers=headers,json={
        "title":"Test Flat","purpose":"RENT","city":"Pune","monthly_rent":20000,
        "address":"123 Sample Road, Pune","full_address":"123 Sample Road, Pune, Maharashtra, India",
        "locality":"Sample Nagar","district":"Pune","state":"Maharashtra","country":"India",
        "pincode":"411001","latitude":18.5204,"longitude":73.8567,
    })
    assert created.status_code==200
    pid=created.json()["data"]["id"]
    assert created.json()["data"]["full_address"] == "123 Sample Road, Pune, Maharashtra, India"
    assert created.json()["data"]["locality"] == "Sample Nagar"
    assert created.json()["data"]["district"] == "Pune"
    assert created.json()["data"]["country"] == "India"
    assert client.get(f"/api/v1/properties/{pid}").status_code==404
    assert client.put(f"/api/v1/properties/{pid}",headers={"Authorization":"Bearer invalid"},json={"title":"Changed"}).status_code==401
    property_row = db.get(Property, pid)
    property_row.approval_status = "APPROVED"
    db.commit()
    public_property = client.get(f"/api/v1/properties/{pid}").json()["data"]
    assert not {"owner_id", "address", "full_address", "pincode", "latitude", "longitude"} & public_property.keys()
    public_location = client.get(f"/api/v1/locations/property/{pid}").json()["data"]
    assert public_location["latitude"] == 18.52
    assert "pincode" not in public_location
    owner_location = client.get(
        f"/api/v1/locations/property/{pid}",
        headers=headers,
    ).json()["data"]
    assert owner_location["latitude"] == 18.5204
    db.close()


def test_empty_land_plot_lifecycle_and_validation():
    admin = User(
        full_name="Land Test Admin",
        email="land-admin@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="ADMIN",
        is_verified=True,
    )
    owner = User(
        full_name="Land Owner",
        email="land-owner@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="OWNER",
        is_verified=True,
    )
    buyer = User(
        full_name="Land Buyer",
        email="land-buyer@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="BUYER",
        is_verified=True,
    )
    db = TestingSession()
    db.add_all([admin, owner, buyer])
    db.commit()

    owner_token = client.post(
        "/api/v1/auth/login",
        json={"email": "land-owner@example.com", "password": "StrongPass123!"},
    ).json()["data"]["access_token"]
    admin_token = client.post(
        "/api/v1/auth/login",
        json={"email": "land-admin@example.com", "password": "StrongPass123!"},
    ).json()["data"]["access_token"]
    buyer_token = client.post(
        "/api/v1/auth/login",
        json={"email": "land-buyer@example.com", "password": "StrongPass123!"},
    ).json()["data"]["access_token"]

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    buyer_headers = {"Authorization": f"Bearer {buyer_token}"}

    # Validation: buyer cannot create property
    forbid = client.post(
        "/api/v1/properties",
        headers=buyer_headers,
        json={
            "title": "Unauthorized Plot",
            "category": "Empty Land / Plot",
            "purpose": "SALE",
            "land_type": "Residential",
            "land_area": 1200,
            "area_unit": "Sq.ft",
            "selling_price": 1500000,
            "address": "10 Main St",
            "city": "Chennai",
            "state": "Tamil Nadu",
            "pincode": "600042",
        },
    )
    assert forbid.status_code == 403

    # Validation: invalid pincode & missing mandatory land fields
    invalid_land = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={
            "title": "Invalid Plot",
            "category": "Empty Land / Plot",
            "purpose": "SALE",
            "land_type": "Residential",
            "land_area": 0,
            "area_unit": "Sq.ft",
            "selling_price": 0,
            "address": "10 Main St",
            "city": "Chennai",
            "state": "Tamil Nadu",
            "pincode": "123",
        },
    )
    assert invalid_land.status_code == 422

    # Create Residential Empty Land / Plot with all fields
    created = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={
            "title": "Residential Plot",
            "category": "Empty Land / Plot",
            "purpose": "SALE",
            "land_type": "Residential",
            "land_area": 2400,
            "area_unit": "Sq.ft",
            "selling_price": 2500000,
            "description": "Corner residential plot with clear road access.",
            "land_length": 60,
            "land_width": 40,
            "facing": "North",
            "corner_plot": True,
            "road_access": True,
            "road_width": 30,
            "road_type": "Tar Road",
            "address": "Plot 14, OMR Layout",
            "locality": "Sholinganallur",
            "city": "Chennai",
            "district": "Chennai",
            "state": "Tamil Nadu",
            "pincode": "600119",
            "latitude": 12.901,
            "longitude": 80.2279,
            "nearby_main_road": "OMR Main Road",
            "water_availability": "Borewell",
            "electricity_availability": True,
            "drainage_availability": True,
            "boundary_wall": True,
            "fencing": False,
            "street_lights": True,
            "patta_available": True,
            "dtcp_approval": "Approved",
            "cmda_approval": "Not Applicable",
            "ec_available": True,
            "ownership_type": "Individual",
            "legal_dispute": "No",
            "document_availability": "Available",
            "survey_number": "142/3A",
            "sub_division_number": "3A1",
            "layout_approval_number": "DTCP/L/2025/412",
        },
    )
    assert created.status_code == 200, created.text
    plot = created.json()["data"]
    pid = plot["id"]
    assert plot["category"] == "Empty Land / Plot"
    assert plot["purpose"] == "SALE"
    assert plot["land_type"] == "Residential"
    assert float(plot["land_area"]) == 2400.0
    assert plot["area_unit"] == "Sq.ft"
    assert float(plot["area_sqft"]) == 2400.0
    assert plot["facing"] == "North"
    assert plot["corner_plot"] is True
    assert plot["road_access"] is True
    assert plot["patta_available"] is True
    assert plot["dtcp_approval"] == "Approved"
    assert plot["ec_available"] is True
    assert plot["ownership_type"] == "Individual"
    assert plot["legal_dispute"] == "No"
    assert plot["document_availability"] == "Available"
    assert plot["survey_number"] == "142/3A"
    assert plot["sub_division_number"] == "3A1"
    assert plot["layout_approval_number"] == "DTCP/L/2025/412"

    # Approve and verify Buyer search & public view
    approve = client.post(f"/api/v1/properties/{pid}/approve", headers=admin_headers)
    assert approve.status_code == 200

    search_res = client.get(
        "/api/v1/properties",
        params={"category": "Empty Land / Plot", "land_type": "Residential", "city": "Chennai"},
    )
    assert search_res.status_code == 200
    found_ids = [item["id"] for item in search_res.json()["data"]]
    assert pid in found_ids

    public_view = client.get(f"/api/v1/properties/{pid}", headers=buyer_headers).json()["data"]
    assert public_view["dtcp_approval"] == "Approved"
    assert public_view["survey_number"] == "142/3A"
    assert not {"owner_id", "address", "pincode", "latitude", "longitude"} & public_view.keys()

    # Edit survey number, DTCP approval, and sale price
    updated = client.put(
        f"/api/v1/properties/{pid}",
        headers=owner_headers,
        json={
            "survey_number": "142/9B",
            "dtcp_approval": "Not Approved",
            "selling_price": 2750000,
            "layout_approval_number": "",
        },
    )
    assert updated.status_code == 200
    upd_data = updated.json()["data"]
    assert upd_data["survey_number"] == "142/9B"
    assert upd_data["dtcp_approval"] == "Not Approved"
    assert float(upd_data["selling_price"]) == 2750000.0
    assert upd_data["layout_approval_number"] is None

    # Create Agricultural Plot with conditional fields (in Acres -> area_sqft converted)
    agri_created = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={
            "title": "Fertile Agricultural Farmland",
            "category": "Empty Land / Plot",
            "purpose": "SALE",
            "land_type": "Agricultural",
            "land_area": 2,
            "area_unit": "Acre",
            "selling_price": 4200000,
            "address": "Survey 88, Pollachi Road",
            "city": "Coimbatore",
            "state": "Tamil Nadu",
            "pincode": "641021",
            "soil_type": "Red Loamy",
            "irrigation_availability": True,
            "borewell_available": True,
            "open_well_available": False,
            "water_source": "Canal and Borewell",
            "agricultural_access_road": True,
            "electricity_connection": True,
        },
    )
    assert agri_created.status_code == 200, agri_created.text
    agri = agri_created.json()["data"]
    assert agri["land_type"] == "Agricultural"
    assert float(agri["area_sqft"]) == 87120.0
    assert agri["soil_type"] == "Red Loamy"
    assert agri["irrigation_availability"] is True
    assert agri["borewell_available"] is True
    assert agri["open_well_available"] is False
    assert agri["water_source"] == "Canal and Borewell"
    assert agri["agricultural_access_road"] is True
    assert agri["electricity_connection"] is True
    db.close()


def test_global_role_based_visibility_multi_owner_and_statuses():
    db = TestingSession()
    owner_a = User(
        full_name="Owner A",
        email="vis-owner-a@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="OWNER",
        is_verified=True,
    )
    owner_b = User(
        full_name="Owner B",
        email="vis-owner-b@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="OWNER",
        is_verified=True,
    )
    buyer_a = User(
        full_name="Buyer A",
        email="vis-buyer-a@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="BUYER",
        is_verified=True,
    )
    tenant_a = User(
        full_name="Tenant A",
        email="vis-tenant-a@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="TENANT",
        is_verified=True,
    )
    db.add_all([owner_a, owner_b, buyer_a, tenant_a])
    db.commit()

    def token_for(email):
        res = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
        return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}

    ha = token_for("vis-owner-a@example.com")
    hb = token_for("vis-owner-b@example.com")
    h_buyer = token_for("vis-buyer-a@example.com")
    h_tenant = token_for("vis-tenant-a@example.com")

    # Owner A creates published SALE, RENT, BOTH, DRAFT, and PENDING listings
    sale_a = client.post("/api/v1/properties", headers=ha, json={
        "title": "Owner A Sale Villa", "purpose": "SALE", "selling_price": 7500000,
        "city": "Erode", "district": "Erode", "locality": "Perundurai", "state": "Tamil Nadu", "pincode": "638052",
        "intent": "publish",
    }).json()["data"]
    rent_a = client.post("/api/v1/properties", headers=ha, json={
        "title": "Owner A Rent Flat", "purpose": "RENT", "monthly_rent": 18000,
        "city": "Erode", "district": "Erode", "locality": "Thindal", "state": "Tamil Nadu", "pincode": "638012",
        "intent": "publish",
    }).json()["data"]
    both_a = client.post("/api/v1/properties", headers=ha, json={
        "title": "Owner A Dual Purpose House", "purpose": "SALE & RENT", "selling_price": 5500000, "monthly_rent": 22000,
        "city": "Salem", "district": "Salem", "locality": "Fairlands", "state": "Tamil Nadu", "pincode": "636016",
        "intent": "publish",
    }).json()["data"]
    draft_a = client.post("/api/v1/properties", headers=ha, json={
        "title": "Owner A Draft Listing", "purpose": "SALE", "selling_price": 3000000,
        "city": "Erode", "state": "Tamil Nadu", "pincode": "638001", "intent": "draft",
    }).json()["data"]
    pending_a = client.post("/api/v1/properties", headers=ha, json={
        "title": "Owner A Pending Listing", "purpose": "RENT", "monthly_rent": 14000,
        "city": "Erode", "state": "Tamil Nadu", "pincode": "638001", "intent": "submit",
    }).json()["data"]

    # Owner B creates published SALE & RENT listings
    sale_b = client.post("/api/v1/properties", headers=hb, json={
        "title": "Owner B Sale Home", "purpose": "SALE", "selling_price": 6200000,
        "city": "Erode", "district": "Erode", "locality": "Solar", "state": "Tamil Nadu", "pincode": "638002",
        "intent": "publish",
    }).json()["data"]
    rent_b = client.post("/api/v1/properties", headers=hb, json={
        "title": "Owner B Rent Apartment", "purpose": "RENT", "monthly_rent": 15000,
        "city": "Erode", "district": "Erode", "locality": "Bhavani", "state": "Tamil Nadu", "pincode": "638301",
        "intent": "publish",
    }).json()["data"]

    # Buyer sees SALE + BOTH across Owner A & Owner B; NEVER RENT, DRAFT, or PENDING
    buyer_list = client.get("/api/v1/properties", headers=h_buyer).json()["data"]
    buyer_ids = {p["id"] for p in buyer_list}
    assert {sale_a["id"], sale_b["id"], both_a["id"]} <= buyer_ids
    assert not ({rent_a["id"], rent_b["id"], draft_a["id"], pending_a["id"]} & buyer_ids)

    # Tenant sees RENT + BOTH across Owner A & Owner B; NEVER SALE, DRAFT, or PENDING
    tenant_list = client.get("/api/v1/properties", headers=h_tenant).json()["data"]
    tenant_ids = {p["id"] for p in tenant_list}
    assert {rent_a["id"], rent_b["id"], both_a["id"]} <= tenant_ids
    assert not ({sale_a["id"], sale_b["id"], draft_a["id"], pending_a["id"]} & tenant_ids)

    # Direct get_property enforces role visibility too
    assert client.get(f"/api/v1/properties/{rent_a['id']}", headers=h_buyer).status_code == 404
    assert client.get(f"/api/v1/properties/{sale_a['id']}", headers=h_tenant).status_code == 404
    assert client.get(f"/api/v1/properties/{both_a['id']}", headers=h_buyer).status_code == 200
    assert client.get(f"/api/v1/properties/{both_a['id']}", headers=h_tenant).status_code == 200

    # District filter works
    erode_buyer = client.get("/api/v1/properties", headers=h_buyer, params={"district": "Erode"}).json()["data"]
    erode_ids = {p["id"] for p in erode_buyer}
    assert sale_a["id"] in erode_ids and sale_b["id"] in erode_ids and both_a["id"] not in erode_ids

    # Cross-owner edit/withdraw must be forbidden
    assert client.post(f"/api/v1/properties/{sale_a['id']}/withdraw", headers=hb).status_code == 403

    # Withdraw hides from search; republish brings back
    assert client.post(f"/api/v1/properties/{sale_a['id']}/withdraw", headers=ha).status_code == 200
    after_withdraw = {p["id"] for p in client.get("/api/v1/properties", headers=h_buyer).json()["data"]}
    assert sale_a["id"] not in after_withdraw
    assert client.post(f"/api/v1/properties/{sale_a['id']}/publish", headers=ha).status_code == 200
    after_repub = {p["id"] for p in client.get("/api/v1/properties", headers=h_buyer).json()["data"]}
    assert sale_a["id"] in after_repub

    # Mark SOLD hides from Buyer search; Mark RENTED hides from Tenant search
    assert client.post(f"/api/v1/properties/{sale_b['id']}/mark-sold", headers=ha).status_code == 403
    assert client.post(f"/api/v1/properties/{sale_b['id']}/mark-sold", headers=hb).status_code == 200
    after_sold = {p["id"] for p in client.get("/api/v1/properties", headers=h_buyer).json()["data"]}
    assert sale_b["id"] not in after_sold

    assert client.post(f"/api/v1/properties/{rent_b['id']}/mark-rented", headers=hb).status_code == 200
    after_rented = {p["id"] for p in client.get("/api/v1/properties", headers=h_tenant).json()["data"]}
    assert rent_b["id"] not in after_rented
    db.close()
