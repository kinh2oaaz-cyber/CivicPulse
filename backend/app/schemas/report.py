from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, Field, field_validator

from app.models.enums import ReportStatus, RelationReviewStatus


class ReportMediaOut(BaseModel):
    id: UUID
    storage_path: str
    public_url: Optional[str] = None
    mime_type: str
    size_bytes: int
    is_primary: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ReportUpdateOut(BaseModel):
    id: UUID
    report_id: UUID
    actor_id: Optional[UUID] = None
    status: ReportStatus
    note_public: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ReportCreate(BaseModel):
    title: str = Field(min_length=5, max_length=160)
    description: str = Field(min_length=20, max_length=5000)
    category_id: UUID
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    location_label: Optional[str] = Field(default=None, max_length=200)

    @field_validator("title", "description")
    @classmethod
    def strip_text(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Field cannot be empty")
        return v


class ReportListOut(BaseModel):
    id: UUID
    title: str
    description: str
    category_id: UUID
    category_name: Optional[str] = None
    status: ReportStatus
    latitude: float
    longitude: float
    location_label: Optional[str] = None
    is_demo: bool
    support_count: int
    created_at: datetime
    updated_at: datetime
    primary_image_url: Optional[str] = None

    model_config = {"from_attributes": True}


class ReportDetailOut(ReportListOut):
    user_id: UUID
    owner_name: Optional[str] = None
    verified_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    media: List[ReportMediaOut] = []
    updates: List[ReportUpdateOut] = []


class ReportStatusUpdate(BaseModel):
    status: ReportStatus
    note_public: Optional[str] = Field(default=None, max_length=1000)
    note_private: Optional[str] = Field(default=None, max_length=1000)


class RelatedReportOut(BaseModel):
    relation_id: UUID
    report: ReportListOut
    similarity_score: float
    score_breakdown: dict
    reason_text: str
    review_status: RelationReviewStatus


class RelationReviewIn(BaseModel):
    review_status: RelationReviewStatus
