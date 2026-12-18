from datetime import datetime, timedelta
import hashlib
import secrets
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.core import (
    EmailVerificationToken,
    Favourite,
    PasswordResetToken,
    RefreshToken,
    RentalContract,
    User,
    UserProfile,
    UserRole,
)
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from app.schemas.user import UserOut
from app.dependencies import get_current_user
from app.utils.security import hash_password, verify_password, create_access_token, create_refresh_token, decode_token
from app.config import get_settings
import jwt

router = APIRouter()
settings = get_settings()
LOGIN_ATTEMPTS: dict[str, list[datetime]] = {}
RESET_ATTEMPTS: dict[str, list[datetime]] = {}


def _check_rate_limit(bucket: dict[str, list[datetime]], key: str, limit: int, window_seconds: int):
    now = datetime.utcnow()
    cutoff = now - timedelta(seconds=window_seconds)
    attempts = [item for item in bucket.get(key, []) if item > cutoff]
    if len(attempts) >= limit:
        raise HTTPException(429, "Too many requests. Please try again later.")
    attempts.append(now)
    bucket[key] = attempts


def build_user_out(user: User, db: Session) -> dict:
    """Serialize user with persistent profile fields, active property, and favourites."""
    data = UserOut.model_validate(user).model_dump()
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    active_contracts = db.scalars(
        select(RentalContract)
        .where(
            RentalContract.tenant_id == user.id,
            RentalContract.contract_status == "ACTIVE",
        )
        .order_by(RentalContract.created_at.desc())
    ).all()
    saved_ids = db.scalars(select(Favourite.property_id).where(Favourite.user_id == user.id)).all()
    data["avatar_url"] = profile.avatar_url if profile else None
    data["address"] = profile.address if profile else None
    data["city"] = profile.city if profile else None
    data["landmark"] = profile.landmark if profile else None
    data["bio"] = profile.bio if profile else None
    data["active_property_id"] = active_contracts[0].property_id if active_contracts else None
    data["active_property_ids"] = [c.property_id for c in active_contracts]
    data["active_rental_count"] = len(active_contracts)
    data["saved_property_ids"] = list(saved_ids)
    return data


def _verification_hash(email: str, otp: str) -> str:
    return hashlib.sha256(f"{email.strip().lower()}:{otp.strip()}".encode()).hexdigest()


def _issue_verification_otp(user: User, db: Session) -> str:
    """Create a fresh single-use 6-digit verification OTP and dispatch email if configured."""
    db.execute(
        EmailVerificationToken.__table__.update()
        .where(EmailVerificationToken.user_id == user.id, EmailVerificationToken.used_at.is_(None))
        .values(used_at=datetime.utcnow())
    )
    otp = f"{secrets.randbelow(900000) + 100000}"
    db.add(
        EmailVerificationToken(
            user_id=user.id,
            token_hash=_verification_hash(user.email, otp),
            expires_at=datetime.utcnow() + timedelta(minutes=15),
        )
    )
    if settings.resend_api_key:
        try:
            httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                json={
                    "from": settings.email_from,
                    "to": [user.email],
                    "subject": "Verify your Rentora account",
                    "html": f"<p>Your Rentora verification code is <strong>{otp}</strong>. It expires in 15 minutes.</p>",
                },
                timeout=10,
            )
        except httpx.HTTPError:
            pass
    return otp


@router.post("/register")
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    email = str(data.email).strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Email is already registered")
    role = data.role.upper()
    if role not in {"TENANT", "BUYER", "OWNER"}:
        raise HTTPException(403, "Public registration does not allow this role")
    if not any(char.isupper() for char in data.password) or not any(char.islower() for char in data.password) or not any(char.isdigit() for char in data.password):
        raise HTTPException(422, "Password must contain uppercase, lowercase and numeric characters")
    phone = data.phone.strip() if data.phone else None
    if phone:
        phone = phone.replace("+91", "").replace(" ", "").replace("-", "")
    if phone and (not phone.isdigit() or len(phone) < 10 or len(phone) > 15):
        raise HTTPException(422, "Invalid phone number")
    user = User(
        full_name=data.full_name.strip(),
        email=email,
        phone=phone,
        password_hash=hash_password(data.password),
        role=role,
        is_verified=True,
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(UserProfile(user_id=user.id))
    db.add(UserRole(user_id=user.id, role=role))
    db.commit()
    db.refresh(user)
    return {
        "success": True,
        "message": "Account created successfully. You can now sign in.",
        "data": build_user_out(user, db),
        "meta": {"requires_verification": False},
    }


@router.post("/verify-email")
def verify_email(data: VerifyEmailRequest, db: Session = Depends(get_db)):
    email = str(data.email).strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        raise HTTPException(404, "Account not found")
    if user.is_verified:
        return {"success": True, "message": "Account is already verified.", "data": build_user_out(user, db), "meta": None}
    digest = _verification_hash(email, data.otp)
    token = db.scalar(
        select(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.token_hash == digest,
            EmailVerificationToken.used_at.is_(None),
            EmailVerificationToken.expires_at > datetime.utcnow(),
        )
    )
    if not token:
        raise HTTPException(400, "Invalid or expired verification code")
    token.used_at = datetime.utcnow()
    user.is_verified = True
    db.commit()
    db.refresh(user)
    return {"success": True, "message": "Email verified successfully. You can now sign in.", "data": build_user_out(user, db), "meta": None}


@router.post("/resend-verification")
def resend_verification(data: ResendVerificationRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(RESET_ATTEMPTS, f"verify:{client_ip}", 8, 900)
    email = str(data.email).strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        raise HTTPException(404, "Account not found")
    if user.is_verified:
        return {"success": True, "message": "Account is already verified.", "data": {"verified": True}, "meta": None}
    otp = _issue_verification_otp(user, db)
    db.commit()
    meta = {"requires_verification": True}
    if settings.app_env.lower() != "production" and not settings.resend_api_key:
        meta["dev_otp"] = otp
    return {"success": True, "message": "Verification code sent to your email.", "data": {"sent": True}, "meta": meta}


@router.post("/login")
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    email = str(data.email).strip().lower()
    _check_rate_limit(LOGIN_ATTEMPTS, f"{client_ip}:{email}", 10, 300)
    user = db.scalar(select(User).where(User.email == email))
    demo_emails = {
        "owner.demo@rentora.demo",
        "tenant.demo@rentora.demo",
        "buyer.demo@rentora.demo",
    }
    if user and user.email in demo_emails and not settings.demo_access_enabled:
        raise HTTPException(403, "Demo access is disabled")
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    if not user.is_active:
        raise HTTPException(403, "Account is inactive")
    user.last_login_at = datetime.utcnow()
    access = create_access_token(user.id, user.role)
    refresh, digest, exp = create_refresh_token(user.id)
    db.add(RefreshToken(user_id=user.id, token_hash=digest, expires_at=exp))
    db.commit()
    return {"success": True, "message": "Login successful", "data": TokenResponse(access_token=access, refresh_token=refresh).model_dump(), "meta": None}


@router.post("/refresh")
def refresh(data: RefreshRequest, db: Session = Depends(get_db)):
    try:
        payload = decode_token(data.refresh_token)
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid refresh token")
    if payload.get("type") != "refresh":
        raise HTTPException(401, "Invalid refresh token")
    digest = hashlib.sha256(data.refresh_token.encode()).hexdigest()
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest))
    if not record or record.revoked_at or record.expires_at < datetime.utcnow():
        raise HTTPException(401, "Refresh token revoked or expired")
    record.revoked_at = datetime.utcnow()
    user = db.get(User, record.user_id)
    if not user or not user.is_active:
        db.commit()
        raise HTTPException(401, "Inactive or unknown account")
    access = create_access_token(record.user_id, user.role)
    new_refresh, new_digest, exp = create_refresh_token(record.user_id)
    db.add(RefreshToken(user_id=record.user_id, token_hash=new_digest, expires_at=exp))
    db.commit()
    return {"success": True, "message": "Token refreshed", "data": TokenResponse(access_token=access, refresh_token=new_refresh).model_dump(), "meta": None}


@router.post("/logout")
def logout(data: RefreshRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    digest = hashlib.sha256(data.refresh_token.encode()).hexdigest()
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest, RefreshToken.user_id == user.id))
    if record:
        record.revoked_at = datetime.utcnow()
        db.commit()
    return {"success": True, "message": "Logged out", "data": None, "meta": None}


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"success": True, "message": "Current user", "data": build_user_out(user, db), "meta": None}


@router.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    email = str(data.email).strip().lower()
    _check_rate_limit(RESET_ATTEMPTS, f"ip:{client_ip}", 8, 900)
    _check_rate_limit(RESET_ATTEMPTS, f"email:{email}", 5, 900)

    is_dev_demo = settings.app_env.lower() in {"development", "dev", "demo"}
    user = db.scalar(select(User).where(User.email == email))

    if is_dev_demo:
        if not user or not user.is_active:
            raise HTTPException(404, "No active account was found with that email address.")
        now = datetime.utcnow()
        db.execute(
            PasswordResetToken.__table__.update()
            .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
            .values(used_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
        expires_at = now + timedelta(minutes=15)
        db.add(PasswordResetToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))
        db.commit()
        return {
            "success": True,
            "message": "Account verified. Continue to set your new password.",
            "data": {"can_reset": True, "reset_token": raw_token},
            "meta": {"mode": settings.app_env.lower()},
        }

    if not settings.resend_api_key or not settings.email_from:
        raise HTTPException(
            403,
            "Direct email-only password reset is not permitted in production. Verified identity delivery is required.",
        )

    if user and user.is_active:
        now = datetime.utcnow()
        db.execute(
            PasswordResetToken.__table__.update()
            .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
            .values(used_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
        expires_at = now + timedelta(minutes=15)
        db.add(PasswordResetToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))
        db.flush()

        reset_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token={raw_token}"
        html = f"""
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;padding:28px;color:#0f172a;background:#ffffff">
          <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a">Rentora - Password Reset Request</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155">
            Click below to reset your password. This link expires in 15 minutes and can be used once.
          </p>
          <p style="margin:24px 0">
            <a href="{reset_url}" style="display:inline-block;background:#0f766e;color:#ffffff;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;text-decoration:none">Reset Password</a>
          </p>
        </div>
        """
        try:
            with httpx.Client(timeout=10) as client:
                response = client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {settings.resend_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": settings.email_from,
                        "to": [email],
                        "subject": "Rentora - Password Reset Request",
                        "html": html,
                    },
                )
            if response.status_code >= 300:
                db.rollback()
                raise HTTPException(502, f"Unable to deliver reset email (HTTP {response.status_code}).")
        except HTTPException:
            raise
        except httpx.HTTPError:
            db.rollback()
            raise HTTPException(502, "Failed to reach email verification service.")
        db.commit()

    return {
        "success": True,
        "message": "If an account exists for that email address, reset instructions will be sent.",
        "data": None,
        "meta": None,
    }


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    if data.password != data.confirm_password:
        raise HTTPException(422, "Passwords do not match")
    token_hash = hashlib.sha256(data.token.encode()).hexdigest()
    record = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash))
    if not record:
        raise HTTPException(400, "Reset link is invalid.")
    if record.used_at is not None:
        raise HTTPException(400, "This password reset token has already been used.")
    if record.expires_at < datetime.utcnow():
        raise HTTPException(400, "This password reset token has expired. Please try again.")
    user = db.get(User, record.user_id)
    if not user or not user.is_active:
        raise HTTPException(400, "Reset link is invalid.")
    now = datetime.utcnow()
    user.password_hash = hash_password(data.password)
    record.used_at = now
    db.execute(
        PasswordResetToken.__table__.update()
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    db.execute(
        RefreshToken.__table__.update()
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.commit()
    return {
        "success": True,
        "message": "Password reset successful. Please login with your new password.",
        "data": None,
        "meta": None,
    }


@router.post("/change-password")
def change_password(data: ChangePasswordRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if data.new_password != data.confirm_password:
        raise HTTPException(422, "Passwords do not match")
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(401, "Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    db.execute(
        RefreshToken.__table__.update()
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.utcnow())
    )
    db.commit()
    return {"success": True, "message": "Password changed successfully", "data": None, "meta": None}
