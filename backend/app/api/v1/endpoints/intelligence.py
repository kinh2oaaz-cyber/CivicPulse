import json
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.report import Report
from app.schemas.report import RelatedReportOut
from app.services.related_service import get_related_for_report, refresh_related_reports
from app.api.v1.endpoints.reports import _report_to_list_out

router = APIRouter()


@router.get("/reports/{report_id}/related", response_model=list[RelatedReportOut])
def related_reports(report_id: UUID, db: Session = Depends(get_db), refresh: bool = False):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if refresh:
        refresh_related_reports(db, report)
    pairs = get_related_for_report(db, report_id)
    out = []
    for rel, other in pairs:
        try:
            payload = json.loads(rel.reason)
        except Exception:
            payload = {"breakdown": {}, "reason_text": rel.reason}
        out.append({
            "relation_id": rel.id,
            "report": _report_to_list_out(other),
            "similarity_score": rel.similarity_score,
            "score_breakdown": payload.get("breakdown", {}),
            "reason_text": payload.get("reason_text", rel.reason),
            "review_status": rel.review_status,
        })
    return out


@router.post("/reports/{report_id}/related/refresh")
def refresh_related(report_id: UUID, db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    rels = refresh_related_reports(db, report)
    return {"ok": True, "suggestions": len(rels), "method": "deterministic_rule_based", "note": "No AI used. Score = geo + category + keyword overlap."}
