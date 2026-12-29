from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limit
from app.core.security import get_current_profile
from app.db.session import get_db
from app.models.interaction import ReportFollow, ReportSupport
from app.models.profile import Profile
from app.models.report import Report

router = APIRouter(dependencies=[Depends(rate_limit("interaction"))])


def _get_report_or_404(db: Session, report_id: UUID) -> Report:
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


@router.post("/reports/{report_id}/support")
def toggle_support(report_id: UUID, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    report = _get_report_or_404(db, report_id)
    existing = db.execute(select(ReportSupport).where(ReportSupport.report_id == report_id, ReportSupport.user_id == profile.id)).scalar_one_or_none()
    if existing:
        db.delete(existing)
        report.support_count = max(0, (report.support_count or 0) - 1)
        db.add(report)
        db.commit()
        return {"supported": False, "support_count": report.support_count}
    db.add(ReportSupport(report_id=report_id, user_id=profile.id))
    report.support_count = (report.support_count or 0) + 1
    db.add(report)
    try:
        db.commit()
    except Exception:
        db.rollback()
        # Unique constraint race safety
        db.refresh(report)
        return {"supported": True, "support_count": report.support_count}
    return {"supported": True, "support_count": report.support_count}


@router.get("/reports/{report_id}/support")
def get_support_status(report_id: UUID, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    _get_report_or_404(db, report_id)
    existing = db.execute(select(ReportSupport).where(ReportSupport.report_id == report_id, ReportSupport.user_id == profile.id)).scalar_one_or_none()
    count = db.scalar(select(func.count(ReportSupport.id)).where(ReportSupport.report_id == report_id)) or 0
    return {"supported": existing is not None, "support_count": count}


@router.post("/reports/{report_id}/follow")
def follow_report(report_id: UUID, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    _get_report_or_404(db, report_id)
    existing = db.execute(select(ReportFollow).where(ReportFollow.report_id == report_id, ReportFollow.user_id == profile.id)).scalar_one_or_none()
    if existing:
        return {"following": True}
    db.add(ReportFollow(report_id=report_id, user_id=profile.id))
    try:
        db.commit()
    except Exception:
        db.rollback()
    return {"following": True}


@router.delete("/reports/{report_id}/follow")
def unfollow_report(report_id: UUID, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    existing = db.execute(select(ReportFollow).where(ReportFollow.report_id == report_id, ReportFollow.user_id == profile.id)).scalar_one_or_none()
    if existing:
        db.delete(existing)
        db.commit()
    return {"following": False}


@router.get("/me/follows")
def my_follows(db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    rows = db.execute(select(ReportFollow.report_id).where(ReportFollow.user_id == profile.id).order_by(ReportFollow.created_at.desc())).all()
    return {"report_ids": [str(r[0]) for r in rows]}
