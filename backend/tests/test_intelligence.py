import uuid
from datetime import datetime, timezone

from app.models.report import Report
from app.models.enums import ReportStatus
from app.services.related_service import score_relation
from app.utils.geo import haversine_km
from app.utils.text import keyword_overlap_score


def make_report(**kwargs):
    defaults = dict(
        id=uuid.uuid4(),
        user_id=uuid.uuid4(),
        category_id=uuid.uuid4(),
        title="Pothole on road",
        description="Large pothole near school gate causing traffic",
        status=ReportStatus.submitted,
        latitude=23.7465,
        longitude=90.3760,
        location_label="Dhanmondi",
        is_demo=False,
        support_count=0,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )
    defaults.update(kwargs)
    return Report(**defaults)


def test_haversine_same_point():
    assert haversine_km(23.7465, 90.3760, 23.7465, 90.3760) == 0.0


def test_haversine_known_distance():
    # Dhaka to Chittagong approx ~211km; allow tolerance
    d = haversine_km(23.8103, 90.4125, 22.3569, 91.7832)
    assert 200 < d < 230


def test_keyword_overlap():
    score, overlap = keyword_overlap_score(
        "Large pothole near school gate",
        "Deep pothole near school entrance road"
    )
    assert score > 0
    assert "pothol" in overlap or "school" in overlap


def test_related_score_same_category_nearby():
    cat = uuid.uuid4()
    a = make_report(category_id=cat, title="Large pothole near school gate", description="Deep pothole near school entrance")
    b = make_report(category_id=cat, title="Pothole near school road", description="Another pothole near the same school entrance", latitude=23.7466, longitude=90.3761)
    result = score_relation(a, b)
    assert result is not None
    assert result["similarity_score"] >= 60
    assert result["breakdown"]["category_score"] == 25.0
    assert result["breakdown"]["geo_score"] > 0


def test_related_score_far_different_category_low():
    a = make_report(category_id=uuid.uuid4(), title="Broken streetlight", description="Dark intersection at night")
    b = make_report(category_id=uuid.uuid4(), title="Garbage pile", description="Waste overflowing near market", latitude=22.3569, longitude=91.7832)
    result = score_relation(a, b)
    assert result is None
