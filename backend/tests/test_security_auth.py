import time
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi import HTTPException
from jose import jwt

from app.core.config import Settings
from app.core import security
from app.core.security import verify_supabase_token


def _token(secret: str, *, sub: str | None = None, aud: str = "authenticated", iss: str | None = None, exp_delta: int = 3600, extra: dict | None = None):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub or str(uuid4()),
        "aud": aud,
        "exp": now + timedelta(seconds=exp_delta),
        "iat": now,
        "email": "user@example.com",
        "role": "authenticated",
    }
    if iss:
        payload["iss"] = iss
    if extra:
        payload.update(extra)
    return jwt.encode(payload, secret, algorithm="HS256")


def test_valid_token(monkeypatch):
    secret = "test-secret"
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", secret)
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_audience", "authenticated")
    monkeypatch.setattr(security.settings, "supabase_jwt_issuer", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_algorithms", "HS256")
    token = _token(secret)
    claims = verify_supabase_token(token)
    assert claims["email"] == "user@example.com"
    assert "sub" in claims


def test_expired_token_rejected(monkeypatch):
    secret = "test-secret"
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", secret)
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_audience", "authenticated")
    monkeypatch.setattr(security.settings, "supabase_jwt_issuer", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_algorithms", "HS256")
    token = _token(secret, exp_delta=-10)
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token)
    assert exc.value.status_code == 401


def test_invalid_signature_rejected(monkeypatch):
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", "right-secret")
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_audience", "authenticated")
    monkeypatch.setattr(security.settings, "supabase_jwt_algorithms", "HS256")
    token = _token("wrong-secret")
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token)
    assert exc.value.status_code == 401


def test_invalid_audience_rejected(monkeypatch):
    secret = "test-secret"
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", secret)
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_audience", "authenticated")
    monkeypatch.setattr(security.settings, "supabase_jwt_algorithms", "HS256")
    token = _token(secret, aud="wrong-aud")
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token)
    assert exc.value.status_code == 401


def test_invalid_issuer_rejected(monkeypatch):
    secret = "test-secret"
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", secret)
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_audience", "authenticated")
    monkeypatch.setattr(security.settings, "supabase_jwt_issuer", "https://expected.supabase.co/auth/v1")
    monkeypatch.setattr(security.settings, "supabase_jwt_algorithms", "HS256")
    token = _token(secret, iss="https://wrong.supabase.co/auth/v1")
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token)
    assert exc.value.status_code == 401


def test_dev_bypass_disabled_in_production(monkeypatch):
    monkeypatch.setattr(security.settings, "app_env", "production")
    monkeypatch.setattr(security.settings, "auth_dev_bypass", True)
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    token = f"dev:{uuid4()}:admin@civicpulse.local:admin"
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(token)
    assert exc.value.status_code == 503


def test_dev_bypass_works_only_when_explicitly_enabled_in_non_prod(monkeypatch):
    monkeypatch.setattr(security.settings, "app_env", "development")
    monkeypatch.setattr(security.settings, "auth_dev_bypass", True)
    monkeypatch.setattr(security.settings, "supabase_jwt_secret", "")
    monkeypatch.setattr(security.settings, "supabase_jwt_jwks_url", "")
    uid = str(uuid4())
    token = f"dev:{uid}:admin@civicpulse.local:admin"
    claims = verify_supabase_token(token)
    assert claims["sub"] == uid
    assert claims["app_role"] == "admin"
