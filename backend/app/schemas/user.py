from datetime import datetime
from pydantic import BaseModel, Field


class UserOut(BaseModel):
    id: str
    full_name: str
    email: str
    phone: str | None = None
    role: str
    is_verified: bool
    is_active: bool
    created_at: datetime | None = None
    avatar_url: str | None = None
    address: str | None = None
    city: str | None = None
    landmark: str | None = None
    bio: str | None = None
    active_property_id: str | None = None
    active_property_ids: list[str] = Field(default_factory=list)
    active_rental_count: int = 0
    saved_property_ids: list[str] = Field(default_factory=list)
    model_config = {"from_attributes": True}
