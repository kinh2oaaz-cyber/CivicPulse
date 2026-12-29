import io

import pytest
from fastapi import HTTPException
from starlette.datastructures import UploadFile

from app.core.config import Settings
from app.core.rate_limit import InMemoryRateLimiter
from app.services.storage_service import sanitize_image_bytes, validate_image


def _jpeg_with_exif() -> bytes:
    # Minimal JPEG with APP1 EXIF segment then SOI/EOI structure.
    exif_payload = b"Exif\x00\x00" + b"FAKEEXIFDATA"
    app1_len = (2 + len(exif_payload)).to_bytes(2, "big")
    # SOI + APP1 + APP0 minimal + EOI
    app0_payload = b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    app0_len = (2 + len(app0_payload)).to_bytes(2, "big")
    return b"\xff\xd8" + b"\xff\xe1" + app1_len + exif_payload + b"\xff\xe0" + app0_len + app0_payload + b"\xff\xd9"


def test_validate_jpeg_signature_ok(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.storage_max_upload_bytes", 1024 * 1024)
    content = b"\xff\xd8\xff\xe0" + b"0" * 100 + b"\xff\xd9"
    f = UploadFile(filename="x.jpg", file=io.BytesIO(content), headers={"content-type": "image/jpeg"})
    assert validate_image(f, content) == "image/jpeg"


def test_validate_png_signature_ok(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.storage_max_upload_bytes", 1024 * 1024)
    content = b"\x89PNG\r\n\x1a\n" + b"0" * 100
    f = UploadFile(filename="x.png", file=io.BytesIO(content), headers={"content-type": "image/png"})
    assert validate_image(f, content) == "image/png"


def test_reject_mismatched_signature(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.storage_max_upload_bytes", 1024 * 1024)
    content = b"not-an-image"
    f = UploadFile(filename="x.png", file=io.BytesIO(content), headers={"content-type": "image/png"})
    with pytest.raises(HTTPException) as exc:
        validate_image(f, content)
    assert exc.value.status_code == 400


def test_reject_oversized(monkeypatch):
    monkeypatch.setattr("app.services.storage_service.settings.storage_max_upload_bytes", 10)
    content = b"\xff\xd8\xff\xe0" + b"0" * 100
    f = UploadFile(filename="x.jpg", file=io.BytesIO(content), headers={"content-type": "image/jpeg"})
    with pytest.raises(HTTPException) as exc:
        validate_image(f, content)
    assert exc.value.status_code == 400


def test_strip_jpeg_exif_removes_app1():
    original = _jpeg_with_exif()
    stripped = sanitize_image_bytes(original, "image/jpeg")
    assert stripped.startswith(b"\xff\xd8")
    assert b"FAKEEXIFDATA" not in stripped
    assert b"Exif\x00\x00" not in stripped


def test_rate_limiter_blocks_after_limit():
    rl = InMemoryRateLimiter()
    for _ in range(3):
        rl.check("k", limit=3, window_seconds=60)
    with pytest.raises(HTTPException) as exc:
        rl.check("k", limit=3, window_seconds=60)
    assert exc.value.status_code == 429


def test_production_config_rejects_dev_bypass():
    with pytest.raises(Exception):
        Settings(
            app_env="production",
            debug=False,
            auth_dev_bypass=True,
            supabase_jwt_secret="x",
            database_url="postgresql+psycopg://user:pass@db.example.com:5432/postgres",
            cors_origins="https://app.example.com",
        )


def test_production_config_requires_auth_verification():
    with pytest.raises(Exception):
        Settings(
            app_env="production",
            debug=False,
            auth_dev_bypass=False,
            supabase_jwt_secret="",
            supabase_jwt_jwks_url="",
            database_url="postgresql+psycopg://user:pass@db.example.com:5432/postgres",
            cors_origins="https://app.example.com",
        )


def test_production_config_accepts_secure_settings():
    s = Settings(
        app_env="production",
        debug=False,
        auth_dev_bypass=False,
        supabase_jwt_secret="secret",
        database_url="postgresql+psycopg://user:pass@db.example.com:5432/postgres",
        cors_origins="https://app.example.com",
    )
    assert s.is_production is True
