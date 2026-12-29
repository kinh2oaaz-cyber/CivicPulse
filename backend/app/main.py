from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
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


@app.get("/")
def root():
    return {"name": settings.app_name, "status": "ok", "docs": "/docs", "api": settings.api_v1_prefix}
