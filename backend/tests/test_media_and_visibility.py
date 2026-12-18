import io
import uuid
from PIL import Image
from tests.test_auth import client, TestingSession
from app.models.core import Property, PropertyImage, Document, User
from app.utils.security import hash_password


def _make_png_bytes(color=(30, 120, 210)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="PNG")
    return buf.getvalue()


def _make_jpg_bytes(color=(210, 80, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="JPEG")
    return buf.getvalue()


def _create_user_and_token(role: str) -> tuple[str, dict[str, str]]:
    email = f"media-{role.lower()}-{uuid.uuid4().hex[:8]}@example.com"
    db = TestingSession()
    try:
        user = User(
            full_name=f"Media {role.title()}",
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

    login = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert login.status_code == 200
    token = login.json()["data"]["access_token"]
    return uid, {"Authorization": f"Bearer {token}"}


def test_property_images_cover_reorder_delete_and_admin_approval_search():
    _, owner_headers = _create_user_and_token("OWNER")
    _, other_owner_headers = _create_user_and_token("OWNER")
    _, admin_headers = _create_user_and_token("ADMIN")

    # 1. Create Sale property with amenities & landmark
    created = client.post(
        "/api/v1/properties",
        headers=owner_headers,
        json={
            "title": "Verified Garden Villa Salem",
            "category": "Residential",
            "property_type": "Villa",
            "purpose": "SALE",
            "bedrooms": 3,
            "bathrooms": 3,
            "area_sqft": 2100,
            "selling_price": 8500000,
            "address": "14 Fairlands Main Road, Salem",
            "city": "Salem",
            "state": "Tamil Nadu",
            "pincode": "636016",
            "landmark": "Near Five Roads",
            "latitude": 11.674,
            "longitude": 78.146,
            "amenities": ["Lift", "24x7 Security", "Car Parking"],
            "intent": "submit",
        },
    )
    assert created.status_code == 200
    prop = created.json()["data"]
    pid = prop["id"]
    assert prop["approval_status"] == "PENDING"
    assert prop["landmark"] == "Near Five Roads"
    assert set(prop["amenities"]) == {"Lift", "24x7 Security", "Car Parking"}

    # Pending listing must NOT be publicly visible before Admin approval
    before_search = client.get("/api/v1/properties", params={"search": "Garden Villa Salem"})
    assert before_search.status_code == 200
    assert all(p["id"] != pid for p in before_search.json()["data"])

    # 2. Upload two property images (PNG cover + JPG kitchen) and reject invalid content
    bad_upload = client.post(
        f"/api/v1/properties/{pid}/images",
        headers=owner_headers,
        data={"room_category": "Exterior", "is_cover": "true"},
        files={"file": ("bad.txt", b"not-an-image", "text/plain")},
    )
    assert bad_upload.status_code == 415

    img1 = client.post(
        f"/api/v1/properties/{pid}/images",
        headers=owner_headers,
        data={"room_category": "Exterior", "is_cover": "true", "display_order": "0"},
        files={"file": ("exterior.png", _make_png_bytes((20, 90, 200)), "image/png")},
    )
    assert img1.status_code == 200
    img1_data = img1.json()["data"]
    assert img1_data["url"].startswith(f"/uploads/property-images/{pid}/")
    assert img1_data["isCover"] is True

    img2 = client.post(
        f"/api/v1/properties/{pid}/images",
        headers=owner_headers,
        data={"room_category": "Kitchen", "is_cover": "false", "display_order": "1"},
        files={"file": ("kitchen.jpg", _make_jpg_bytes((220, 120, 40)), "image/jpeg")},
    )
    assert img2.status_code == 200
    img2_data = img2.json()["data"]
    assert img2_data["isCover"] is False

    # Other owner must be denied image mutation
    forbid = client.delete(f"/api/v1/properties/{pid}/images/{img2_data['id']}", headers=other_owner_headers)
    assert forbid.status_code == 403

    # 3. Reorder and swap cover image to img2
    reorder = client.put(
        f"/api/v1/properties/{pid}/images/reorder",
        headers=owner_headers,
        json={
            "items": [
                {"id": img2_data["id"], "room_category": "Living Room", "is_cover": True, "display_order": 0},
                {"id": img1_data["id"], "room_category": "Exterior", "is_cover": False, "display_order": 1},
            ]
        },
    )
    assert reorder.status_code == 200
    imgs = reorder.json()["data"]
    assert imgs[0]["id"] == img2_data["id"]
    assert imgs[0]["isCover"] is True
    assert imgs[0]["room"] == "Living Room"
    assert imgs[1]["isCover"] is False

    # 4. Admin sees pending listing in /admin/properties & approves it
    admin_list = client.get("/api/v1/admin/properties", headers=admin_headers)
    assert admin_list.status_code == 200
    matching_admin = [p for p in admin_list.json()["data"] if p["id"] == pid]
    assert len(matching_admin) == 1
    assert len(matching_admin[0]["images"]) == 2

    approved = client.post(f"/api/v1/properties/{pid}/approve", headers=admin_headers)
    assert approved.status_code == 200
    assert approved.json()["data"]["approval_status"] == "APPROVED"

    # 5. Approved property now appears in Buyer/public search with the updated cover image
    after_search = client.get("/api/v1/properties", params={"city": "Salem", "purpose": "SALE", "min_price": 8000000})
    assert after_search.status_code == 200
    found = [p for p in after_search.json()["data"] if p["id"] == pid]
    assert len(found) == 1
    assert found[0]["images"][0]["id"] == img2_data["id"]
    assert found[0]["images"][0]["isCover"] is True
    assert found[0]["images"][0]["url"] == img2_data["url"]

    # Deleting cover image promotes remaining image cleanly
    deleted_img = client.delete(f"/api/v1/properties/{pid}/images/{img2_data['id']}", headers=owner_headers)
    assert deleted_img.status_code == 200
    remaining = deleted_img.json()["data"]
    assert len(remaining) == 1
    assert remaining[0]["id"] == img1_data["id"]
    assert remaining[0]["isCover"] is True


def test_private_document_upload_pdf_and_scanned_image_download_replace_and_isolation():
    _, owner_headers = _create_user_and_token("OWNER")
    _, other_headers = _create_user_and_token("BUYER")

    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
    up_pdf = client.post(
        "/api/v1/documents/upload",
        headers=owner_headers,
        data={"document_type": "Ownership Proof", "is_private": "true", "document_name": "Tax Receipt.pdf"},
        files={"file": ("tax.pdf", pdf_bytes, "application/pdf")},
    )
    assert up_pdf.status_code == 200
    doc_id = up_pdf.json()["data"]["id"]
    assert len(up_pdf.json()["data"]["versions"]) == 1

    # Owner downloads exact bytes
    dl = client.get(f"/api/v1/documents/{doc_id}/download", headers=owner_headers)
    assert dl.status_code == 200
    assert dl.content == pdf_bytes

    # Unauthorized user cannot access private document
    denied = client.get(f"/api/v1/documents/{doc_id}/download", headers=other_headers)
    assert denied.status_code == 404

    # Replace with a scanned PNG image document
    png_bytes = _make_png_bytes((15, 160, 90))
    replaced = client.post(
        f"/api/v1/documents/{doc_id}/replace",
        headers=owner_headers,
        files={"file": ("scanned-receipt.png", png_bytes, "image/png")},
    )
    assert replaced.status_code == 200
    assert len(replaced.json()["data"]["versions"]) == 2
    assert replaced.json()["data"]["mime_type"] == "image/png"

    dl_new = client.get(f"/api/v1/documents/{doc_id}/download", headers=owner_headers)
    assert dl_new.status_code == 200
    assert dl_new.content == png_bytes

    del_res = client.delete(f"/api/v1/documents/{doc_id}", headers=owner_headers)
    assert del_res.status_code == 200
