from datetime import datetime
from typing import Generic, List, Optional, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")


class Message(BaseModel):
    message: str


class Pagination(BaseModel):
    page: int = 1
    page_size: int = 20
    total: int
    total_pages: int


class Paginated(BaseModel, Generic[T]):
    items: List[T]
    pagination: Pagination
