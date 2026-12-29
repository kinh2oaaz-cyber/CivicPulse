from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.security import get_current_profile
from app.db.session import get_db
from app.models.notification import Notification
from app.models.profile import Profile
from app.schemas.notification import NotificationOut

router = APIRouter()


@router.get("", response_model=list[NotificationOut])
def list_notifications(db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile), unread_only: bool = False):
    stmt = select(Notification).where(Notification.user_id == profile.id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    stmt = stmt.order_by(Notification.created_at.desc()).limit(100)
    return db.execute(stmt).scalars().all()


@router.post("/{notification_id}/read")
def mark_read(notification_id: UUID, db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != profile.id:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.add(n)
    db.commit()
    return {"ok": True}


@router.post("/read-all")
def mark_all_read(db: Session = Depends(get_db), profile: Profile = Depends(get_current_profile)):
    db.execute(update(Notification).where(Notification.user_id == profile.id, Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return {"ok": True}
