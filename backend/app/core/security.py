from datetime import datetime, timezone
from threading import Lock
from typing import Any, Optional
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.profile import Profile, UserRole

_jwks_cache: dict[str, Any] | None = None
_jwks_lock = Lock()


class AuthUser:
    def __init__(self, user_id: UUID, email: Optional[str], claims: dict[str, Any]):
        self.user_id = user_id
        self.email = email
        self.claims = claims


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing Authorization header")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Authorization header")
    return parts[1].strip()


def _get_jwks() -> dict[str, Any]:
    global _jwks_cache
    if _jwks_cache is None:
        with _jwks_lock:
            if _jwks_cache is None:
                import httpx

                resp = httpx.get(settings.supabase_jwt_jwks_url, timeout=10.0)
                resp.raise_for_status()
                data = resp.json()
                if not isinstance(data, dict) or "keys" not in data:
                    raise ValueError("Invalid JWKS response")
                _jwks_cache = data
    return _jwks_cache


def _get_signing_key(token: str):
    from jose import jwk

    header = jwt.get_unverified_header(token)
    kid = header.get("kid")
    jwks = _get_jwks()
    keys = jwks.get("keys") or []
    if kid:
        for k in keys:
            if k.get("kid") == kid:
                return jwk.construct(k).public_key()
    # fallback: single key
    if len(keys) == 1:
        return jwk.construct(keys[0]).public_key()
    # refresh once on kid miss
    global _jwks_cache
    with _jwks_lock:
        _jwks_cache = None
    jwks = _get_jwks()
    for k in jwks.get("keys") or []:
        if k.get("kid") == kid:
            return jwk.construct(k).public_key()
    raise JWTError("No matching JWKS key")


def _dev_bypass_claims(token: str) -> dict[str, Any] | None:
    # Defense in depth: never allow in production, even if misconfigured.
    if not (settings.auth_dev_bypass and not settings.is_production):
        return None
    if not token.startswith("dev:"):
        return None
    parts = token.split(":", 3)
    # format: dev:<uuid>:<email>:<role>
    uid = parts[1] if len(parts) > 1 else ""
    email = parts[2] if len(parts) > 2 else ""
    role = parts[3] if len(parts) > 3 else "citizen"
    return {"sub": uid, "email": email, "role": "authenticated", "app_role": role or "citizen"}


def verify_supabase_token(token: str) -> dict[str, Any]:
    # Explicit local-dev bypass (guarded by config; config blocks production).
    bypass = _dev_bypass_claims(token)
    if bypass is not None:
        return bypass

    if not settings.auth_verification_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Auth verification is not configured. Set SUPABASE_JWT_JWKS_URL or SUPABASE_JWT_SECRET.",
        )

    decode_options = {
        "verify_aud": bool(settings.supabase_jwt_audience),
        "verify_signature": True,
        "verify_exp": True,
    }
    issuer = settings.supabase_jwt_issuer or None

    try:
        if settings.supabase_jwt_jwks_url:
            signing_key = _get_signing_key(token)
            claims = jwt.decode(
                token,
                signing_key,
                algorithms=settings.jwt_algorithms_list,
                audience=settings.supabase_jwt_audience or None,
                issuer=issuer,
                options=decode_options,
            )
        else:
            claims = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=settings.jwt_algorithms_list,
                audience=settings.supabase_jwt_audience or None,
                issuer=issuer,
                options=decode_options,
            )
        return claims
    except JWTError:
        # Do not leak token/verification internals.
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    except HTTPException:
        raise
    except Exception:
        # JWKS fetch/parse or other unexpected verification error.
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not verify authentication token")


def get_current_auth(authorization: Optional[str] = Header(default=None)) -> AuthUser:
    token = _extract_bearer_token(authorization)
    claims = verify_supabase_token(token)
    sub = claims.get("sub")
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token missing subject")
    try:
        user_id = UUID(str(sub))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")
    return AuthUser(user_id=user_id, email=claims.get("email"), claims=claims)


def get_or_create_profile(db: Session, auth: AuthUser) -> Profile:
    profile = db.get(Profile, auth.user_id)
    if profile:
        # Keep email-derived name fallback untouched; don't overwrite real data.
        if profile.last_sign_in_at is None:
            profile.last_sign_in_at = datetime.now(timezone.utc)
            db.add(profile)
            db.commit()
            db.refresh(profile)
        return profile

    role = UserRole.citizen
    # Allow explicit local-dev bootstrap only (never trust client role in production flow)
    if settings.auth_dev_bypass and settings.app_env != "production":
        claimed = str(auth.claims.get("app_role", "citizen")).lower()
        if claimed in {r.value for r in UserRole}:
            role = UserRole(claimed)

    full_name = None
    if auth.email:
        full_name = auth.email.split("@")[0].replace(".", " ").replace("_", " ").title()
    profile = Profile(
        id=auth.user_id,
        full_name=full_name,
        role=role,
        is_active=True,
        last_sign_in_at=datetime.now(timezone.utc),
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def get_current_profile(
    db: Session = Depends(get_db),
    auth: AuthUser = Depends(get_current_auth),
) -> Profile:
    profile = get_or_create_profile(db, auth)
    if not profile.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive")
    return profile


def require_roles(*roles: UserRole):
    def _dep(profile: Profile = Depends(get_current_profile)) -> Profile:
        if profile.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return profile

    return _dep
