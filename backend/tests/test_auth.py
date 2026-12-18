from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.database import Base, get_db
from app.main import app
from app.models.core import User
from app.utils.security import hash_password

engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
TestingSession=sessionmaker(bind=engine,expire_on_commit=False)
Base.metadata.create_all(bind=engine)
def override_db():
    db=TestingSession()
    try: yield db
    finally: db.close()
app.dependency_overrides[get_db]=override_db
client=TestClient(app)

def test_register_login_me_and_unauthorized():
    for role in ("TENANT", "BUYER", "OWNER"):
        email = f"reg-{role.lower()}@example.com"
        r = client.post(
            "/api/v1/auth/register",
            json={"full_name": f"Test {role}", "email": email, "password": "StrongPass123!", "role": role},
        )
        assert r.status_code == 200 and r.json()["success"]
        assert r.json()["data"]["is_verified"] is True
        assert r.json()["data"]["role"] == role
        login = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
        assert login.status_code == 200
        token = login.json()["data"]["access_token"]
        me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200 and me.json()["data"]["is_verified"] is True

    assert client.get("/api/v1/auth/me").status_code == 401

    # Existing valid user with is_verified=False can still log in; inactive user remains blocked
    db = TestingSession()
    db.add(User(full_name="Legacy Unverified", email="legacy-unverified@example.com", password_hash=hash_password("StrongPass123!"), role="OWNER", is_verified=False, is_active=True))
    db.add(User(full_name="Inactive User", email="inactive-blocked@example.com", password_hash=hash_password("StrongPass123!"), role="BUYER", is_verified=True, is_active=False))
    db.commit()
    db.close()
    assert client.post("/api/v1/auth/login", json={"email": "legacy-unverified@example.com", "password": "StrongPass123!"}).status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "inactive-blocked@example.com", "password": "StrongPass123!"}).status_code == 403

def test_public_registration_cannot_assign_privileged_roles():
    response = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Role Test",
            "email": "admin-role-test-blocked@example.com",
            "password": "StrongPass123!",
            "role": "ADMIN",
        },
    )
    assert response.status_code == 422

    owner_reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Owner Verify Test",
            "email": "owner-verify-test@example.com",
            "password": "StrongPass123!",
            "role": "OWNER",
        },
    )
    assert owner_reg.status_code == 200
    assert owner_reg.json()["data"]["is_verified"] is True

def test_admin_can_provision_owner_role():
    admin = User(
        full_name="Admin User",
        email="admin-role-test@example.com",
        password_hash=hash_password("StrongPass123!"),
        role="ADMIN",
        is_verified=True,
    )
    db = TestingSession()
    db.add(admin)
    db.commit()
    db.refresh(admin)

    target = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Owner Candidate",
            "email": "owner-candidate@example.com",
            "password": "StrongPass123!",
            "role": "TENANT",
        },
    )
    assert target.status_code == 200
    target_id = target.json()["data"]["id"]
    login = client.post(
        "/api/v1/auth/login",
        json={"email": admin.email, "password": "StrongPass123!"},
    )
    assert login.status_code == 200
    token = login.json()["data"]["access_token"]
    response = client.put(
        f"/api/v1/admin/users/{target_id}/role",
        json={"role": "OWNER"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert response.json()["data"]["role"] == "OWNER"
    db.close()
