from datetime import datetime, timedelta
import hashlib
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import select

from app.api.v1 import auth as auth_api
from app.models.core import PasswordResetToken, User
from app.utils.security import hash_password
from tests.test_auth import TestingSession, client


class _MockResendClient:
    def __init__(self, status_code=200):
        self.status_code = status_code

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def post(self, url, headers=None, json=None):
        return SimpleNamespace(status_code=self.status_code)


def _create_user(email: str, password: str = "OldPass123!", is_active: bool = True):
    db = TestingSession()
    user = User(
        full_name="Reset Tester",
        email=email,
        password_hash=hash_password(password),
        role="BUYER",
        is_verified=True,
        is_active=is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    uid = user.id
    db.close()
    return uid


def test_dev_no_email_password_reset_flow(monkeypatch):
    auth_api.RESET_ATTEMPTS.clear()
    email = "dev-reset@example.com"
    uid = _create_user(email, "InitialPass123!")

    monkeypatch.setattr(auth_api.settings, "app_env", "development")
    monkeypatch.setattr(auth_api.settings, "resend_api_key", "")

    login1 = client.post("/api/v1/auth/login", json={"email": email, "password": "InitialPass123!"})
    assert login1.status_code == 200
    old_refresh = login1.json()["data"]["refresh_token"]

    missing = client.post("/api/v1/auth/forgot-password", json={"email": "not-registered@example.com"})
    assert missing.status_code == 404

    req = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert req.status_code == 200
    raw_token = req.json()["data"]["reset_token"]
    assert raw_token

    db = TestingSession()
    rec = db.scalar(select(PasswordResetToken).where(PasswordResetToken.user_id == uid, PasswordResetToken.used_at.is_(None)))
    assert rec is not None and rec.token_hash != raw_token
    assert rec.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
    db.close()

    mismatch = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "password": "NewStrong99!", "confirm_password": "Different99!"},
    )
    assert mismatch.status_code == 422

    ok = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "password": "NewStrong99!", "confirm_password": "NewStrong99!"},
    )
    assert ok.status_code == 200
    assert "Password reset successful. Please login with your new password." in ok.json()["message"]

    assert client.post("/api/v1/auth/login", json={"email": email, "password": "InitialPass123!"}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "NewStrong99!"}).status_code == 200
    assert (
        client.post(
            "/api/v1/auth/reset-password",
            json={"token": raw_token, "password": "Another99!A", "confirm_password": "Another99!A"},
        ).status_code
        == 400
    )

    db = TestingSession()
    exp_raw = "expired_token_" + ("b" * 32)
    db.add(
        PasswordResetToken(
            user_id=uid,
            token_hash=hashlib.sha256(exp_raw.encode()).hexdigest(),
            expires_at=datetime.utcnow() - timedelta(minutes=1),
        )
    )
    db.commit()
    db.close()
    assert (
        client.post(
            "/api/v1/auth/reset-password",
            json={"token": exp_raw, "password": "NewStrong99!", "confirm_password": "NewStrong99!"},
        ).status_code
        == 400
    )


def test_production_mode_blocks_email_only_reset_and_never_leaks(monkeypatch):
    auth_api.RESET_ATTEMPTS.clear()
    _create_user("prod-reset@example.com", "ProdPass123!")

    monkeypatch.setattr(auth_api.settings, "app_env", "production")
    monkeypatch.setattr(auth_api.settings, "resend_api_key", "")

    blocked_known = client.post("/api/v1/auth/forgot-password", json={"email": "prod-reset@example.com"})
    blocked_unknown = client.post("/api/v1/auth/forgot-password", json={"email": "unknown-prod@example.com"})
    assert blocked_known.status_code == 403
    assert blocked_unknown.status_code == 403

    monkeypatch.setattr(auth_api.settings, "resend_api_key", "re_live_dummy")
    with patch("app.api.v1.auth.httpx.Client", return_value=_MockResendClient(status_code=200)):
        r1 = client.post("/api/v1/auth/forgot-password", json={"email": "prod-reset@example.com"})
        r2 = client.post("/api/v1/auth/forgot-password", json={"email": "unknown-prod@example.com"})
    assert r1.status_code == 200 and r1.json()["data"] is None
    assert r2.status_code == 200 and r2.json()["data"] is None
    assert r1.json()["message"] == r2.json()["message"]
