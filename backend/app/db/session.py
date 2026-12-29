from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from app.core.config import settings


class Base(DeclarativeBase):
    pass


def _normalize_database_url(url: str) -> str:
    # Supabase often provides postgres:// or postgresql://; SQLAlchemy+psycopg expects postgresql+psycopg://
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://") and "+" not in url.split("://", 1)[0]:
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _make_engine():
    url = _normalize_database_url(settings.database_url)
    kwargs = dict(pool_pre_ping=True, future=True)
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        # Supabase transaction pooler (pgbouncer) compatibility.
        kwargs["connect_args"] = {"prepare_threshold": None}
    return create_engine(url, **kwargs)


try:
    engine = _make_engine()
except Exception:
    if settings.is_production:
        raise
    # Import-time fallback for local/test environments where the configured DB driver is unavailable.
    engine = create_engine("sqlite+pysqlite:///:memory:", future=True)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
