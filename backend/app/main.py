from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import settings
from app.db.session import Base, engine
# Import models so metadata is registered
from app import models  # noqa: F401


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Dev convenience: create tables if they don't exist. Production should use Alembic migrations.
    if settings.app_env != "production":
        try:
            Base.metadata.create_all(bind=engine)
        except Exception:
            # DB may not be configured yet; API can still start for health/docs.
            pass
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.api_v1_prefix)

# Local dev-only static serving for uploaded images when Supabase Storage is not configured.
if settings.local_storage_enabled and not settings.is_production:
    uploads_dir = Path(settings.local_storage_dir)
    if not uploads_dir.is_absolute():
        uploads_dir = Path(__file__).resolve().parents[1] / uploads_dir
    uploads_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")


def _frontend_dist() -> Path | None:
    if not settings.serve_frontend:
        return None
    # explicit path wins
    candidates = []
    if settings.frontend_dist_dir:
        candidates.append(Path(settings.frontend_dist_dir))
    # common locations: Docker (/app/frontend_dist) and local repo build
    candidates.append(Path(__file__).resolve().parents[2] / "frontend_dist")
    candidates.append(Path(__file__).resolve().parents[2] / ".." / "frontend" / "dist")
    candidates.append(Path.cwd() / "frontend_dist")
    candidates.append(Path.cwd() / "frontend" / "dist")
    for c in candidates:
        try:
            c = c.resolve()
        except Exception:
            continue
        if c.is_dir() and (c / "index.html").is_file():
            return c
    return None


_frontend_dist_dir = _frontend_dist()
if _frontend_dist_dir:
    assets_dir = _frontend_dist_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/")
    def root():
        return FileResponse(str(_frontend_dist_dir / "index.html"))

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        # Never shadow API/docs/uploads/openapi.
        blocked_prefixes = ("api", "uploads", "docs", "redoc", "openapi.json")
        if full_path.startswith(blocked_prefixes):
            raise HTTPException(status_code=404, detail="Not found")
        target = (_frontend_dist_dir / full_path).resolve()
        # prevent path traversal; serve actual files (favicon, etc.)
        if str(target).startswith(str(_frontend_dist_dir)) and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(_frontend_dist_dir / "index.html"))
else:
    @app.get("/")
    def root():
        return {"name": settings.app_name, "status": "ok", "docs": "/docs", "api": settings.api_v1_prefix}
