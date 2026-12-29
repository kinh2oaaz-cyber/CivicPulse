import json
from uuid import UUID
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.models.report import Report
from app.models.report_relation import ReportRelation
from app.models.enums import RelationReviewStatus
from app.utils.geo import haversine_km
from app.utils.text import keyword_overlap_score


def _pair(a: UUID, b: UUID) -> tuple[UUID, UUID]:
    return (a, b) if str(a) < str(b) else (b, a)


def score_relation(source: Report, candidate: Report) -> dict | None:
    if source.id == candidate.id:
        return None
    distance_km = haversine_km(source.latitude, source.longitude, candidate.latitude, candidate.longitude)

    # Distance score: 0-35
    if distance_km <= 0.1:
        geo_score = 35.0
        distance_label = "same spot (<=0.1 km)"
    elif distance_km <= 0.5:
        geo_score = 28.0
        distance_label = "very near (<=0.5 km)"
    elif distance_km <= 2.0:
        geo_score = 20.0
        distance_label = "near (<=2 km)"
    elif distance_km <= 5.0:
        geo_score = 10.0
        distance_label = "nearby (<=5 km)"
    elif distance_km <= 10.0:
        geo_score = 4.0
        distance_label = "same area (<=10 km)"
    else:
        geo_score = 0.0
        distance_label = f"far ({distance_km:.2f} km)"

    # Category score: 0-25
    same_category = source.category_id == candidate.category_id
    category_score = 25.0 if same_category else 0.0

    # Keyword overlap: 0-40
    text_score, overlap = keyword_overlap_score(
        f"{source.title} {source.description}",
        f"{candidate.title} {candidate.description}",
    )

    total = round(min(100.0, geo_score + category_score + text_score), 2)

    # Threshold: require some meaningful signal
    if total < 25.0:
        return None
    if not same_category and geo_score == 0.0:
        return None

    reasons = []
    if same_category:
        reasons.append("same category")
    if geo_score > 0:
        reasons.append(distance_label)
    if overlap:
        reasons.append("shared keywords: " + ", ".join(overlap[:6]))

    return {
        "similarity_score": total,
        "breakdown": {
            "distance_km": round(distance_km, 3),
            "geo_score": geo_score,
            "category_score": category_score,
            "text_score": text_score,
            "total": total,
            "matched_keywords": overlap[:10],
            "same_category": same_category,
        },
        "reason_text": "; ".join(reasons),
    }


def refresh_related_reports(db: Session, report: Report, limit: int = 8) -> list[ReportRelation]:
    """Compute and upsert deterministic related-report suggestions for a report."""
    # Prefilter by rough bbox (~10km) to avoid scanning whole table.
    lat_delta = 10.0 / 111.0
    lng_delta = 10.0 / 111.0
    candidates = db.execute(
        select(Report).where(
            Report.id != report.id,
            Report.latitude.between(report.latitude - lat_delta, report.latitude + lat_delta),
            Report.longitude.between(report.longitude - lng_delta, report.longitude + lng_delta),
        ).limit(200)
    ).scalars().all()

    scored: list[tuple[Report, dict]] = []
    for cand in candidates:
        result = score_relation(report, cand)
        if result:
            scored.append((cand, result))
    scored.sort(key=lambda x: x[1]["similarity_score"], reverse=True)
    scored = scored[:limit]

    relations: list[ReportRelation] = []
    for cand, result in scored:
        a, b = _pair(report.id, cand.id)
        existing = db.execute(
            select(ReportRelation).where(ReportRelation.report_a_id == a, ReportRelation.report_b_id == b)
        ).scalar_one_or_none()
        if existing:
            # Don't overwrite moderator decision.
            if existing.review_status == RelationReviewStatus.pending:
                existing.similarity_score = result["similarity_score"]
                existing.reason = json.dumps(result)
            rel = existing
        else:
            rel = ReportRelation(
                report_a_id=a,
                report_b_id=b,
                similarity_score=result["similarity_score"],
                reason=json.dumps(result),
                review_status=RelationReviewStatus.pending,
            )
            db.add(rel)
        relations.append(rel)

    db.commit()
    # refresh
    for r in relations:
        db.refresh(r)
    return relations


def get_related_for_report(db: Session, report_id: UUID, include_dismissed: bool = False) -> list[tuple[ReportRelation, Report]]:
    rels = db.execute(
        select(ReportRelation).where(
            or_(ReportRelation.report_a_id == report_id, ReportRelation.report_b_id == report_id)
        ).order_by(ReportRelation.similarity_score.desc())
    ).scalars().all()

    out = []
    for rel in rels:
        if not include_dismissed and rel.review_status == RelationReviewStatus.dismissed:
            continue
        other_id = rel.report_b_id if rel.report_a_id == report_id else rel.report_a_id
        other = db.get(Report, other_id)
        if other:
            out.append((rel, other))
    return out
