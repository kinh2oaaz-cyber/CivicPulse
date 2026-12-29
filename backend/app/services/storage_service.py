import mimetypes
from uuid import uuid4

from fastapi import HTTPException, UploadFile

from app.core.config import settings

ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}


def _strip_jpeg_exif(content: bytes) -> bytes:
    """Remove JPEG APP1 (EXIF/XMP) segments where appropriate. Lightweight, no external deps."""
    if not content.startswith(b"\xff\xd8"):
        return content
    out = bytearray()
    out += content[:2]  # SOI
    i = 2
    n = len(content)
    while i < n:
        if content[i] != 0xFF:
            # Malformed; return original rather than corrupting.
            return content
        # Skip fill bytes 0xFF
        while i < n and content[i] == 0xFF:
            i += 1
        if i >= n:
            break
        marker = content[i]
        i += 1
        # SOS or EOI: copy rest as-is
        if marker == 0xDA:  # SOS
            out += b"\xFF\xDA" + content[i:]
            return bytes(out)
        if marker == 0xD9:  # EOI
            out += b"\xFF\xD9"
            return bytes(out)
        # Markers without length
        if marker == 0x01 or (0xD0 <= marker <= 0xD7):
            out += b"\xFF" + bytes([marker])
            continue
        if i + 2 > n:
            return content
        seg_len = int.from_bytes(content[i:i + 2], "big")
        if seg_len < 2 or i + seg_len > n:
            return content
        seg_payload = content[i + 2:i + seg_len]
        # Strip APP1 EXIF/XMP metadata segments.
        is_app1 = marker == 0xE1
        is_exif = seg_payload.startswith(b"Exif\x00\x00") or seg_payload.startswith(b"http://ns.adobe.com/xap/1.0/")
        if is_app1 and is_exif:
            i += seg_len
            continue
        out += b"\xFF" + bytes([marker]) + content[i:i + seg_len]
        i += seg_len
    return bytes(out)


def sanitize_image_bytes(content: bytes, mime: str) -> bytes:
    if mime == "image/jpeg":
        stripped = _strip_jpeg_exif(content)
        # Safety: never return empty/broken output.
        return stripped if stripped.startswith(b"\xff\xd8") else content
    return content


def validate_image(file: UploadFile, content: bytes) -> str:
    max_size = settings.storage_max_upload_bytes
    if not content:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(content) > max_size:
        raise HTTPException(status_code=400, detail=f"Image too large (max {max_size // (1024 * 1024)}MB)")
    declared_mime = (file.content_type or mimetypes.guess_type(file.filename or "")[0] or "").lower()
    # Basic signature sniffing (don't trust extension/content-type alone)
    sig = content[:12]
    sniffed = None
    if sig.startswith(b"\xff\xd8\xff"):
        sniffed = "image/jpeg"
    elif sig.startswith(b"\x89PNG\r\n\x1a\n"):
        sniffed = "image/png"
    elif sig[:4] == b"RIFF" and sig[8:12] == b"WEBP":
        sniffed = "image/webp"
    if sniffed not in ALLOWED_MIME:
        raise HTTPException(status_code=400, detail="Unsupported image type. Use JPEG, PNG, or WEBP.")
    # If client declared a specific image type, require it to match the real signature.
    if declared_mime and declared_mime not in {"application/octet-stream", ""}:
        if declared_mime not in ALLOWED_MIME or declared_mime != sniffed:
            raise HTTPException(status_code=400, detail="File content type does not match image signature.")
    return sniffed


def storage_available() -> bool:
    return bool(settings.supabase_url and settings.supabase_service_role_key)


def local_storage_available() -> bool:
    return bool(settings.local_storage_enabled and not settings.is_production)


def upload_report_image(file: UploadFile, content: bytes, report_id: str) -> dict:
    """
    Uploads to Supabase Storage when configured.
    Returns {storage_path, public_url, mime_type, size_bytes}.
    If not configured, raises a clear 503 (frontend can still create report without image in dev).
    """
    mime = validate_image(file, content)
    safe_content = sanitize_image_bytes(content, mime)
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[mime]
    path = f"reports/{report_id}/{uuid4().hex}.{ext}"

    if storage_available():
        import httpx

        bucket = settings.supabase_storage_bucket
        base = settings.supabase_url.rstrip("/")
        upload_url = f"{base}/storage/v1/object/{bucket}/{path}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "apikey": settings.supabase_service_role_key,
            "Content-Type": mime,
            "x-upsert": "false",
        }
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.post(upload_url, headers=headers, content=safe_content)
            if resp.status_code >= 400:
                # Don't leak internals; include status for debugging.
                raise HTTPException(status_code=502, detail=f"Storage upload failed ({resp.status_code})")
            public_url = f"{base}/storage/v1/object/public/{bucket}/{path}"
        except HTTPException:
            raise
        except Exception as e:
            # Do not leak internal credentials/keys; return a safe message.
            raise HTTPException(status_code=502, detail=f"Storage upload failed: {type(e).__name__}")
        return {"storage_path": path, "public_url": public_url, "mime_type": mime, "size_bytes": len(safe_content)}

    # Local dev fallback (explicitly non-production). Keeps report workflow usable without Supabase.
    if local_storage_available():
        from pathlib import Path

        base = Path(settings.local_storage_dir)
        if not base.is_absolute():
            # backend/ relative
            base = Path(__file__).resolve().parents[2] / base
        target = base / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(safe_content)
        public_url = settings.local_storage_public_base_url.rstrip("/") + "/" + path
        return {"storage_path": path, "public_url": public_url, "mime_type": mime, "size_bytes": len(safe_content)}

    raise HTTPException(
        status_code=503,
        detail="Image storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or enable local storage for development.",
    )
