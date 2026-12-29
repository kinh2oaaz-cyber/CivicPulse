import json
from datetime import datetime, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.rate_limit import rate_limit
from app.core.security import require_roles
from app.db.session import get_db
from app.models.enums import ReportStatus, UserRole, RelationReviewStatus
from app.models.moderation_log import ModerationLog
from app.models.profile import Profile
from app.models.report import Report
from app.models.report_relation import ReportRelation
from app.schemas.profile import AdminUserUpdate, ProfileOut
from app.schemas.report import RelationReviewIn, ReportStatusUpdate
from app.services.moderation_service import update_report_status
from app.api.v1.endpoints.reports import _report_to_list_out

router = APIRouter(dependencies=[Depends(rate_limit("admin"))])


@router.get("/reports")
def admin_list_reports(
    db: Session = Depends(get_db),
    _=Depends(require_roles(UserRole.admin, UserRole.moderator)),
    status: ReportStatus | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    stmt = select(Report).options(joinedload(Report.category), joinedload(Report.media))
    count_stmt = select(func.count(Report.id))
    filters = []
    if status:
        filters.append(Report.status == status)
    if q:
        qlike = f"%{q.strip().lower()}%"
        filters.append(or_(func.lower(Report.title).like(qlike), func.lower(Report.description).like(qlike)))
    if filters:
        from sqlalchemy import and_
        stmt = stmt.where(and_(*filters))
        count_stmt = count_stmt.where(and_(*filters))
    total = db.scalar(count_stmt) or 0
    items = db.execute(stmt.order_by(Report.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).unique().scalars().all()
    return {"items": [_report_to_list_out(r) for r in items], "pagination": {"page": page, "page_size": page_size, "total": total, "total_pages": max(1, (total + page_size - 1)//page_size)}}


@router.patch("/reports/{report_id}/status")
def admin_update_status(
    report_id: UUID,
    payload: ReportStatusUpdate,
    db: Session = Depends(get_db),
    actor: Profile = Depends(require_roles(UserRole.admin, UserRole.moderator)),
):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    report = update_report_status(db, report=report, actor=actor, new_status=payload.status, note_public=payload.note_public, note_private=payload.note_private)
    return {"ok": True, "report_id": str(report.id), "status": report.status}


@router.get("/moderation-logs")
def moderation_logs(
    db: Session = Depends(get_db),
    _=Depends(require_roles(UserRole.admin, UserRole.moderator)),
    limit: int = Query(100, ge=1, le=500),
):
    rows = db.execute(select(ModerationLog).order_by(ModerationLog.created_at.desc()).limit(limit)).scalars().all()
    return [
        {
            "id": str(r.id),
            "actor_id": str(r.actor_id) if r.actor_id else None,
            "report_id": str(r.report_id) if r.report_id else None,
            "target_user_id": str(r.target_user_id) if r.target_user_id else None,
            "action": r.action,
            "previous_value": json.loads(r.previous_value) if r.previous_value else None,
            "new_value": json.loads(r.new_value) if r.new_value else None,
            "note_private": r.note_private,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.get("/users", response_model=list[ProfileOut])
def list_users(db: Session = Depends(get_db), _=Depends(require_roles(UserRole.admin))):
    return db.execute(select(Profile).order_by(Profile.created_at.desc()).limit(500)).scalars().all()


@router.patch("/users/{user_id}", response_model=ProfileOut)
def update_user(
    user_id: UUID,
    payload: AdminUserUpdate,
    db: Session = Depends(get_db),
    admin: Profile = Depends(require_roles(UserRole.admin)),
):
    user = db.get(Profile, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id and payload.role and payload.role != UserRole.admin:
        raise HTTPException(status_code=400, detail="Admin cannot demote their own account")
    old = {"role": user.role.value, "is_active": user.is_active}
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    db.add(user)
    db.add(ModerationLog(
        actor_id=admin.id,
        target_user_id=user.id,
        action="user.updated",
        previous_value=json.dumps(old),
        new_value=json.dumps({"role": user.role.value, "is_active": user.is_active}),
    ))
    db.commit()
    db.refresh(user)
    return user


@router.get("/relations")
def list_relations(
    db: Session = Depends(get_db),
    _=Depends(require_roles(UserRole.admin, UserRole.moderator)),
    review_status: RelationReviewStatus | None = None,
):
    stmt = select(ReportRelation).order_by(ReportRelation.created_at.desc()).limit(200)
    if review_status:
        stmt = stmt.where(ReportRelation.review_status == review_status)
    rows = db.execute(stmt).scalars().all()
    return [
        {
            "id": str(r.id),
            "report_a_id": str(r.report_a_id),
            "report_b_id": str(r.report_b_id),
            "similarity_score": r.similarity_score,
            "reason": json.loads(r.reason) if r.reason else None,
            "review_status": r.review_status,
            "reviewed_by": str(r.reviewed_by) if r.reviewed_by else None,
            "reviewed_at": r.reviewed_at,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/relations/{relation_id}/review")
def review_relation(
    relation_id: UUID,
    payload: RelationReviewIn,
    db: Session = Depends(get_db),
    actor: Profile = Depends(require_roles(UserRole.admin, UserRole.moderator)),
):
    rel = db.get(ReportRelation, relation_id)
    if not rel:
        raise HTTPException(status_code=404, detail="Relation not found")
    old = rel.review_status.value
    rel.review_status = payload.review_status
    rel.reviewed_by = actor.id
    rel.reviewed_at = datetime.now(timezone.utc)
    db.add(rel)
    db.add(ModerationLog(
        actor_id=actor.id,
        report_id=rel.report_a_id,
        action="relation.reviewed",
        previous_value=json.dumps({"review_status": old, "relation_id": str(rel.id)}),
        new_value=json.dumps({"review_status": rel.review_status.value, "report_b_id": str(rel.report_b_id)}),
    ))
    db.commit()
    return {"ok": True, "relation_id": str(rel.id), "review_status": rel.review_status}
