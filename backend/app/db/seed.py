import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal, Base, engine
from app.models import Category, Profile, Report, ReportUpdate
from app.models.enums import ReportStatus, UserRole
from app.services.related_service import refresh_related_reports


DEMO_USER_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
DEMO_MOD_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")

CATEGORIES = [
    {"name": "Road Damage", "slug": "road-damage", "description": "Potholes, broken roads, unsafe surfaces", "icon_key": "road", "sort_order": 1},
    {"name": "Garbage and Waste", "slug": "garbage-waste", "description": "Overflowing garbage, illegal dumping, waste buildup", "icon_key": "trash", "sort_order": 2},
    {"name": "Street Lighting", "slug": "street-lighting", "description": "Broken or missing street lights", "icon_key": "lightbulb", "sort_order": 3},
    {"name": "Waterlogging and Drainage", "slug": "waterlogging-drainage", "description": "Blocked drains, standing water, flooding risk", "icon_key": "droplets", "sort_order": 4},
    {"name": "Public Safety Infrastructure", "slug": "public-safety-infrastructure", "description": "Damaged railings, unsafe crossings, exposed hazards", "icon_key": "shield", "sort_order": 5},
    {"name": "Damaged Public Facilities", "slug": "damaged-public-facilities", "description": "Broken benches, playgrounds, public toilets, signs", "icon_key": "building", "sort_order": 6},
    {"name": "Other Civic Issues", "slug": "other-civic-issues", "description": "Other local infrastructure/community issues", "icon_key": "circle", "sort_order": 99},
]

DEMO_REPORTS = [
    {
        "title": "Large pothole near school gate",
        "description": "A deep pothole has formed near the school entrance on Road 27. Vehicles slow down suddenly and water collects after rain, making it hard for pedestrians to pass safely.",
        "category_slug": "road-damage",
        "status": ReportStatus.under_review,
        "lat": 23.7465, "lng": 90.3760, "label": "Dhanmondi 27, Dhaka",
        "days_ago": 5,
    },
    {
        "title": "Garbage pile beside market lane",
        "description": "Waste has been accumulating beside the market lane for several days. The pile is spreading onto the walking path and causing a strong odor.",
        "category_slug": "garbage-waste",
        "status": ReportStatus.submitted,
        "lat": 23.8041, "lng": 90.3667, "label": "Mirpur 10, Dhaka",
        "days_ago": 2,
    },
    {
        "title": "Streetlight not working at intersection",
        "description": "The streetlight at the small intersection has not been working for over a week. The area becomes very dark at night and feels unsafe for pedestrians.",
        "category_slug": "street-lighting",
        "status": ReportStatus.verified,
        "lat": 23.7808, "lng": 90.4070, "label": "Gulshan 1, Dhaka",
        "days_ago": 9,
    },
    {
        "title": "Waterlogging after rain on residential road",
        "description": "After moderate rain, water stays on the road for hours due to poor drainage. Residents have to walk through standing water to reach the main road.",
        "category_slug": "waterlogging-drainage",
        "status": ReportStatus.submitted,
        "lat": 23.7654, "lng": 90.3589, "label": "Mohammadpur, Dhaka",
        "days_ago": 1,
    },
    {
        "title": "Broken bench in neighborhood park",
        "description": "A public bench in the park has broken slats and exposed nails. It is unsafe to sit on and should be repaired or replaced.",
        "category_slug": "damaged-public-facilities",
        "status": ReportStatus.in_progress,
        "lat": 23.8759, "lng": 90.3795, "label": "Uttara Sector 7, Dhaka",
        "days_ago": 12,
    },
    {
        "title": "Open drain cover near footpath",
        "description": "A drain cover near the footpath appears missing/open. This is a pedestrian hazard, especially at night and during rain.",
        "category_slug": "public-safety-infrastructure",
        "status": ReportStatus.verified,
        "lat": 23.7469, "lng": 90.3746, "label": "Dhanmondi 15, Dhaka",
        "days_ago": 7,
    },
    {
        "title": "Multiple potholes on bus route",
        "description": "Several potholes are spread across the bus route, causing traffic to swerve. The road surface looks worn and uneven over a long stretch.",
        "category_slug": "road-damage",
        "status": ReportStatus.submitted,
        "lat": 23.8005, "lng": 90.3533, "label": "Mirpur 2, Dhaka",
        "days_ago": 3,
    },
]


def seed():
    if not settings.demo_seed_enabled and settings.app_env == "production":
        print("Demo seed disabled.")
        return

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Profiles
        demo_user = db.get(Profile, DEMO_USER_ID)
        if not demo_user:
            demo_user = Profile(id=DEMO_USER_ID, full_name="Demo Citizen (Sample)", role=UserRole.citizen, is_active=True)
            db.add(demo_user)
        demo_mod = db.get(Profile, DEMO_MOD_ID)
        if not demo_mod:
            demo_mod = Profile(id=DEMO_MOD_ID, full_name="Demo Moderator (Sample)", role=UserRole.moderator, is_active=True)
            db.add(demo_mod)

        # Categories
        for c in CATEGORIES:
            existing = db.execute(select(Category).where(Category.slug == c["slug"])).scalar_one_or_none()
            if not existing:
                db.add(Category(id=uuid.uuid4(), **c))
        db.commit()

        cat_by_slug = {c.slug: c for c in db.execute(select(Category)).scalars().all()}

        # Reports
        existing_demo = db.execute(select(Report).where(Report.is_demo.is_(True))).scalars().first()
        if existing_demo and not settings.demo_seed_reset:
            print("Demo data already exists. Set DEMO_SEED_RESET=true to recreate.")
            return

        if settings.demo_seed_reset:
            # only delete demo reports
            demos = db.execute(select(Report).where(Report.is_demo.is_(True))).scalars().all()
            for d in demos:
                db.delete(d)
            db.commit()

        created = []
        for item in DEMO_REPORTS:
            cat = cat_by_slug[item["category_slug"]]
            created_at = datetime.now(timezone.utc) - timedelta(days=item["days_ago"])
            r = Report(
                id=uuid.uuid4(),
                user_id=DEMO_USER_ID,
                category_id=cat.id,
                title=item["title"],
                description=item["description"],
                status=item["status"],
                latitude=item["lat"],
                longitude=item["lng"],
                location_label=item["label"],
                is_demo=True,
                support_count=0,
                created_at=created_at,
                updated_at=created_at,
                verified_at=created_at + timedelta(days=1) if item["status"] in {ReportStatus.verified, ReportStatus.in_progress, ReportStatus.resolved} else None,
                resolved_at=created_at + timedelta(days=3) if item["status"] == ReportStatus.resolved else None,
            )
            db.add(r)
            db.flush()
            db.add(ReportUpdate(report_id=r.id, actor_id=DEMO_USER_ID, status=ReportStatus.submitted, note_public="Report submitted (demo record).", created_at=created_at))
            if r.status != ReportStatus.submitted:
                db.add(ReportUpdate(report_id=r.id, actor_id=DEMO_MOD_ID, status=r.status, note_public="Status updated for demonstration.", created_at=created_at + timedelta(hours=6)))
            created.append(r)

        db.commit()
        for r in created:
            try:
                refresh_related_reports(db, r)
            except Exception:
                pass
        print(f"Seeded {len(created)} demo reports and {len(CATEGORIES)} categories.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
