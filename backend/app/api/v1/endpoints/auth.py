from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session, joinedload

from app.core.rate_limit import rate_limit
from app.core.security import get_current_profile
from app.db.session import get_db
from app.schemas.profile import ProfileOut, ProfileUpdate
from app.models.profile import Profile
from app.models.report import Report

router = APIRouter(dependencies=[Depends(rate_limit("auth"))])


@router.get("/me", response_model=ProfileOut)
def me(profile: Profile = Depends(get_current_profile)):
    return profile


@router.patch("/me", response_model=ProfileOut)
def update_me(payload: ProfileUpdate, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    if payload.full_name is not None:
        profile.full_name = payload.full_name.strip() or profile.full_name
    if payload.avatar_url is not None:
        profile.avatar_url = payload.avatar_url.strip() or None
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/me/reports")
def my_reports(db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile), page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    stmt = select(Report).options(joinedload(Report.category), joinedload(Report.media)).where(Report.user_id == profile.id).order_by(Report.created_at.desc())
    total = db.scalar(select(func.count(Report.id)).where(Report.user_id == profile.id)) or 0
    items = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).unique().scalars().all()
    from app.api.v1.endpoints.reports import _report_to_list_out
    return {"items": [_report_to_list_out(r) for r in items], "pagination": {"page": page, "page_size": page_size, "total": total, "total_pages": max(1, (total + page_size - 1)//page_size)}}
