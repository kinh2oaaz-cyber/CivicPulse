from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field


class CategoryOut(BaseModel):
    id: UUID
    name: str
    slug: str
    description: Optional[str] = None
    icon_key: Optional[str] = None
    sort_order: int
    is_active: bool

    model_config = {"from_attributes": True}


class CategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=2, max_length=120)
    description: Optional[str] = None
    icon_key: Optional[str] = None
    sort_order: int = 0
    is_active: bool = True
