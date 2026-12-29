import json
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.rate_limit import rate_limit
from app.core.security import get_current_profile, require_roles
from app.db.session import get_db
from app.models.category import Category
from app.models.enums import ReportStatus, UserRole
from app.models.profile import Profile
from app.models.report import Report
from app.models.report_media import ReportMedia
from app.models.report_update import ReportUpdate
from app.schemas.common import Paginated, Pagination
from app.schemas.report import ReportCreate, ReportDetailOut, ReportListOut, ReportMediaOut, ReportUpdateOut
from app.services.related_service import refresh_related_reports
from app.services.storage_service import upload_report_image

router = APIRouter()


def _report_to_list_out(r: Report) -> dict:
    primary = None
    if r.media:
        # prefer primary
        m = next((x for x in r.media if x.is_primary), r.media[0])
        primary = m.public_url
    return {
        "id": r.id,
        "title": r.title,
        "description": r.description,
        "category_id": r.category_id,
        "category_name": r.category.name if r.category else None,
        "status": r.status,
        "latitude": r.latitude,
        "longitude": r.longitude,
        "location_label": r.location_label,
        "is_demo": r.is_demo,
        "support_count": r.support_count,
        "created_at": r.created_at,
        "updated_at": r.updated_at,
        "primary_image_url": primary,
    }


@router.post("", response_model=ReportDetailOut, dependencies=[Depends(rate_limit("report_create"))])
def create_report(
    payload: ReportCreate,
    db: Session = Depends(get_db),
    profile: Profile = Depends(get_current_profile),
):
    category = db.get(Category, payload.category_id)
    if not category or not category.is_active:
        raise HTTPException(status_code=400, detail="Invalid category")

    report = Report(
        user_id=profile.id,
        category_id=payload.category_id,
        title=payload.title,
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label,
        status=ReportStatus.submitted,
        is_demo=False,
    )
    db.add(report)
    db.flush()
    db.add(ReportUpdate(
        report_id=report.id,
        actor_id=profile.id,
        status=ReportStatus.submitted,
        note_public="Report submitted.",
    ))
    db.commit()
    db.refresh(report)

    # Deterministic related suggestions (best-effort)
    try:
        refresh_related_reports(db, report)
        db.refresh(report)
    except Exception:
        # Don't fail report creation if suggestion computation fails.
        pass

    return get_report(report.id, db)


@router.get("", response_model=Paginated[ReportListOut])
def list_reports(
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    status: Optional[ReportStatus] = None,
    category_id: Optional[UUID] = None,
    q: Optional[str] = None,
    is_demo: Optional[bool] = None,
    min_lat: Optional[float] = Query(None, ge=-90, le=90),
    max_lat: Optional[float] = Query(None, ge=-90, le=90),
    min_lng: Optional[float] = Query(None, ge=-180, le=180),
    max_lng: Optional[float] = Query(None, ge=-180, le=180),
    sort: str = "newest",
):
    stmt = select(Report).options(joinedload(Report.category), joinedload(Report.media))
    count_stmt = select(func.count(Report.id))

    filters = []
    if status:
        filters.append(Report.status == status)
    if category_id:
        filters.append(Report.category_id == category_id)
    if is_demo is not None:
        filters.append(Report.is_demo == is_demo)
    if q:
        qlike = f"%{q.strip().lower()}%"
        filters.append(or_(func.lower(Report.title).like(qlike), func.lower(Report.description).like(qlike), func.lower(func.coalesce(Report.location_label, "")).like(qlike)))
    if None not in (min_lat, max_lat, min_lng, max_lng):
        filters.append(and_(Report.latitude.between(min_lat, max_lat), Report.longitude.between(min_lng, max_lng)))

    if filters:
        stmt = stmt.where(and_(*filters))
        count_stmt = count_stmt.where(and_(*filters))

    if sort == "oldest":
        stmt = stmt.order_by(Report.created_at.asc())
    elif sort == "most_supported":
        stmt = stmt.order_by(Report.support_count.desc(), Report.created_at.desc())
    else:
        stmt = stmt.order_by(Report.created_at.desc())

    total = db.scalar(count_stmt) or 0
    total_pages = max(1, (total + page_size - 1) // page_size)
    items = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).unique().scalars().all()

    return {
        "items": [_report_to_list_out(r) for r in items],
        "pagination": Pagination(page=page, page_size=page_size, total=total, total_pages=total_pages),
    }


@router.get("/map", response_model=list[ReportListOut])
def map_reports(
    db: Session = Depends(get_db),
    min_lat: float = Query(..., ge=-90, le=90),
    max_lat: float = Query(..., ge=-90, le=90),
    min_lng: float = Query(..., ge=-180, le=180),
    max_lng: float = Query(..., ge=-180, le=180),
    status: Optional[ReportStatus] = None,
    category_id: Optional[UUID] = None,
    limit: int = Query(300, ge=1, le=1000),
):
    stmt = select(Report).options(joinedload(Report.category), joinedload(Report.media)).where(
        Report.latitude.between(min_lat, max_lat),
        Report.longitude.between(min_lng, max_lng),
    )
    if status:
        stmt = stmt.where(Report.status == status)
    if category_id:
        stmt = stmt.where(Report.category_id == category_id)
    stmt = stmt.order_by(Report.created_at.desc()).limit(limit)
    items = db.execute(stmt).unique().scalars().all()
    return [_report_to_list_out(r) for r in items]


@router.get("/{report_id}", response_model=ReportDetailOut)
def get_report(report_id: UUID, db: Session = Depends(get_db)):
    r = db.execute(
        select(Report)
        .options(joinedload(Report.category), joinedload(Report.media), joinedload(Report.owner), joinedload(Report.updates))
        .where(Report.id == report_id)
    ).unique().scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    data = _report_to_list_out(r)
    data.update({
        "user_id": r.user_id,
        "owner_name": r.owner.full_name if r.owner else None,
        "verified_at": r.verified_at,
        "resolved_at": r.resolved_at,
        "media": [ReportMediaOut.model_validate(m) for m in sorted(r.media, key=lambda x: (not x.is_primary, x.created_at))],
        "updates": [ReportUpdateOut.model_validate(u) for u in sorted(r.updates, key=lambda x: x.created_at, reverse=True)],
    })
    return data


@router.post("/{report_id}/media", response_model=ReportMediaOut, dependencies=[Depends(rate_limit("media_upload"))])
async def upload_media(
    report_id: UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    profile: Profile = Depends(get_current_profile),
):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.user_id != profile.id and profile.role not in {UserRole.admin, UserRole.moderator}:
        raise HTTPException(status_code=403, detail="Not allowed to upload media for this report")

    content = await file.read()
    uploaded = upload_report_image(file, content, str(report.id))
    is_first = db.scalar(select(func.count(ReportMedia.id)).where(ReportMedia.report_id == report.id)) == 0
    media = ReportMedia(
        report_id=report.id,
        storage_path=uploaded["storage_path"],
        public_url=uploaded.get("public_url"),
        mime_type=uploaded["mime_type"],
        size_bytes=uploaded["size_bytes"],
        is_primary=is_first,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return media
