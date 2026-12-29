from uuid import UUID
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.enums import NotificationType
from app.models.interaction import ReportFollow
from app.models.report import Report


def create_notification(db: Session, *, user_id: UUID, type: NotificationType, title: str, body: str, report_id: UUID | None = None) -> Notification:
    n = Notification(user_id=user_id, type=type, title=title, body=body, report_id=report_id)
    db.add(n)
    return n


def notify_report_followers(db: Session, report: Report, *, title: str, body: str, type: NotificationType = NotificationType.followed_report, exclude_user_id: UUID | None = None):
    follows = db.execute(select(ReportFollow).where(ReportFollow.report_id == report.id)).scalars().all()
    for f in follows:
        if exclude_user_id and f.user_id == exclude_user_id:
            continue
        create_notification(db, user_id=f.user_id, type=type, title=title, body=body, report_id=report.id)
    # also notify owner
    if not exclude_user_id or report.user_id != exclude_user_id:
        create_notification(db, user_id=report.user_id, type=NotificationType.report_status, title=title, body=body, report_id=report.id)
