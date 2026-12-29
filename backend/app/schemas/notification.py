from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel
from app.models.enums import NotificationType


class NotificationOut(BaseModel):
    id: UUID
    type: NotificationType
    title: str
    body: str
    report_id: Optional[UUID] = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}
