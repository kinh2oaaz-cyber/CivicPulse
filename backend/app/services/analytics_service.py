from datetime import datetime, timedelta, timezone
from sqlalchemy import func, select, case
from sqlalchemy.orm import Session

from app.models.report import Report
from app.models.category import Category
from app.models.enums import ReportStatus
from app.models.moderation_log import ModerationLog


def public_overview(db: Session) -> dict:
    total = db.scalar(select(func.count(Report.id))) or 0
    by_status_rows = db.execute(select(Report.status, func.count(Report.id)).group_by(Report.status)).all()
    by_status = {str(status.value if hasattr(status, "value") else status): count for status, count in by_status_rows}
    for s in ReportStatus:
        by_status.setdefault(s.value, 0)

    by_category_rows = db.execute(
        select(Category.name, func.count(Report.id))
        .join(Report, Report.category_id == Category.id)
        .group_by(Category.name)
        .order_by(func.count(Report.id).desc())
    ).all()

    recent = db.scalar(select(func.count(Report.id)).where(Report.created_at >= datetime.now(timezone.utc) - timedelta(days=30))) or 0

    return {
        "total_reports": total,
        "recent_30d_reports": recent,
        "by_status": by_status,
        "by_category": [{"category": name, "count": count} for name, count in by_category_rows],
        "notes": "Counts are based on citizen-submitted reports and may include demonstration records. Report volume is not a measure of verified incidents.",
    }


def admin_overview(db: Session) -> dict:
    base = public_overview(db)
    awaiting = db.scalar(select(func.count(Report.id)).where(Report.status.in_([ReportStatus.submitted, ReportStatus.under_review]))) or 0
    resolved = db.scalar(select(func.count(Report.id)).where(Report.status == ReportStatus.resolved)) or 0
    moderation_actions_7d = db.scalar(
        select(func.count(ModerationLog.id)).where(ModerationLog.created_at >= datetime.now(timezone.utc) - timedelta(days=7))
    ) or 0
    base.update({
        "awaiting_review": awaiting,
        "resolved_reports": resolved,
        "moderation_actions_7d": moderation_actions_7d,
    })
    return base


def reports_over_time(db: Session, days: int = 30) -> list[dict]:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    rows = db.execute(
        select(func.date(Report.created_at).label("day"), func.count(Report.id))
        .where(Report.created_at >= since)
        .group_by(func.date(Report.created_at))
        .order_by(func.date(Report.created_at))
    ).all()
    return [{"date": str(day), "count": count} for day, count in rows]


def recurring_areas(db: Session, days: int = 90, min_reports: int = 2) -> list[dict]:
    """
    Deterministic area grouping by rounded geocell (~1.1km lat / ~1.1km lng near equator).
    Transparent and SQL-based; not a claim of verified incidents.
    """
    since = datetime.now(timezone.utc) - timedelta(days=days)
    # Round to 2 decimals for coarse area grouping
    lat_cell = func.round(Report.latitude, 2)
    lng_cell = func.round(Report.longitude, 2)
    rows = db.execute(
        select(
            lat_cell.label("lat_cell"),
            lng_cell.label("lng_cell"),
            Category.name.label("category"),
            func.count(Report.id).label("count"),
        )
        .join(Category, Category.id == Report.category_id)
        .where(Report.created_at >= since)
        .group_by(lat_cell, lng_cell, Category.name)
        .having(func.count(Report.id) >= min_reports)
        .order_by(func.count(Report.id).desc())
        .limit(20)
    ).all()
    return [
        {
            "lat_cell": float(lat),
            "lng_cell": float(lng),
            "category": category,
            "report_count": count,
            "window_days": days,
            "note": "Coarse area grouping based on nearby coordinates and category. Deterministic SQL aggregation.",
        }
        for lat, lng, category, count in rows
    ]
