import json
from datetime import datetime, timezone
from uuid import UUID
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.enums import ReportStatus, UserRole
from app.models.report import Report
from app.models.report_update import ReportUpdate
from app.models.moderation_log import ModerationLog
from app.models.profile import Profile
from app.services.notification_service import notify_report_followers


ALLOWED_TRANSITIONS: dict[ReportStatus, set[ReportStatus]] = {
    ReportStatus.submitted: {ReportStatus.under_review, ReportStatus.rejected},
    ReportStatus.under_review: {ReportStatus.verified, ReportStatus.rejected, ReportStatus.submitted},
    ReportStatus.verified: {ReportStatus.in_progress, ReportStatus.rejected, ReportStatus.under_review},
    ReportStatus.in_progress: {ReportStatus.resolved, ReportStatus.verified},
    ReportStatus.resolved: {ReportStatus.in_progress},
    ReportStatus.rejected: {ReportStatus.under_review},
}


def update_report_status(
    db: Session,
    *,
    report: Report,
    actor: Profile,
    new_status: ReportStatus,
    note_public: str | None = None,
    note_private: str | None = None,
) -> Report:
    if actor.role not in {UserRole.moderator, UserRole.admin}:
        raise HTTPException(status_code=403, detail="Moderator/admin role required")

    old_status = report.status
    if new_status == old_status:
        # allow note-only? no, keep simple
        raise HTTPException(status_code=400, detail="Report is already in this status")

    allowed = ALLOWED_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise HTTPException(status_code=400, detail=f"Invalid status transition: {old_status.value} -> {new_status.value}")

    report.status = new_status
    now = datetime.now(timezone.utc)
    if new_status == ReportStatus.verified:
        report.verified_at = now
    if new_status == ReportStatus.resolved:
        report.resolved_at = now
    if new_status in {ReportStatus.submitted, ReportStatus.under_review, ReportStatus.in_progress}:
        # keep resolved_at as historical? no, clear when reopened
        if old_status == ReportStatus.resolved:
            report.resolved_at = None

    db.add(report)
    db.add(ReportUpdate(
        report_id=report.id,
        actor_id=actor.id,
        status=new_status,
        note_public=note_public.strip() if note_public else None,
    ))
    db.add(ModerationLog(
        actor_id=actor.id,
        report_id=report.id,
        action="report.status_changed",
        previous_value=json.dumps({"status": old_status.value}),
        new_value=json.dumps({"status": new_status.value, "note_public": note_public or None}),
        note_private=note_private.strip() if note_private else None,
    ))

    notify_report_followers(
        db,
        report,
        title=f"Report status updated: {new_status.value.replace('_', ' ').title()}",
        body=f"'{report.title}' changed from {old_status.value.replace('_', ' ')} to {new_status.value.replace('_', ' ')}." + (f" Note: {note_public.strip()}" if note_public else ""),
        exclude_user_id=actor.id,
    )

    db.commit()
    db.refresh(report)
    return report
