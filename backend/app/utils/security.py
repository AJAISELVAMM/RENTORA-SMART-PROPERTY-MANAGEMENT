import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from pwdlib import PasswordHash
import jwt
from app.config import get_settings

settings = get_settings()
password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return password_hasher.verify(password, password_hash)


def create_access_token(subject: str, role: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_access_token_expire_minutes)
    return jwt.encode({"sub": subject, "role": role, "exp": exp, "type": "access"}, settings.jwt_secret_key, algorithm="HS256")


def create_refresh_token(subject: str) -> tuple[str, str, datetime]:
    exp = datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_token_expire_days)
    token = jwt.encode(
        {"sub": subject, "exp": exp, "type": "refresh", "jti": uuid.uuid4().hex},
        settings.jwt_secret_key,
        algorithm="HS256",
    )
    digest = hashlib.sha256(token.encode()).hexdigest()
    return token, digest, exp.replace(tzinfo=None)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.jwt_secret_key, algorithms=["HS256"])
