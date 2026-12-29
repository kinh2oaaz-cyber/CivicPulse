from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.analytics_service import public_overview, admin_overview, reports_over_time, recurring_areas
from app.core.security import require_roles
from app.models.enums import UserRole

router = APIRouter()


@router.get("/public")
def get_public_analytics(db: Session = Depends(get_db)):
    return public_overview(db)


@router.get("/trends")
def get_trends(db: Session = Depends(get_db), days: int = Query(30, ge=7, le=365)):
    return {"days": days, "series": reports_over_time(db, days=days)}


@router.get("/recurring-areas")
def get_recurring_areas(db: Session = Depends(get_db), days: int = Query(90, ge=7, le=365), min_reports: int = Query(2, ge=2, le=20)):
    return {"items": recurring_areas(db, days=days, min_reports=min_reports)}


@router.get("/admin/overview")
def get_admin_overview(db: Session = Depends(get_db), _=Depends(require_roles(UserRole.admin, UserRole.moderator))):
    return admin_overview(db)
