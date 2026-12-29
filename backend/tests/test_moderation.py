from app.models.enums import ReportStatus
from app.services.moderation_service import ALLOWED_TRANSITIONS


def test_status_transitions_defined():
    assert ReportStatus.submitted in ALLOWED_TRANSITIONS
    assert ReportStatus.under_review in ALLOWED_TRANSITIONS[ReportStatus.submitted]


def test_resolved_cannot_jump_to_submitted():
    assert ReportStatus.submitted not in ALLOWED_TRANSITIONS[ReportStatus.resolved]


def test_verified_can_progress():
    assert ReportStatus.in_progress in ALLOWED_TRANSITIONS[ReportStatus.verified]
