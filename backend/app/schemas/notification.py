from pydantic import BaseModel, Field

class DeviceRegistration(BaseModel):
    token: str = Field(min_length=10)
    platform: str | None = None
    device_id: str | None = Field(default=None, max_length=200)


class NotificationPreferences(BaseModel):
    payment_notifications: bool = True
    maintenance_notifications: bool = True
    agreement_notifications: bool = True
    enquiry_notifications: bool = True
    rent_due_reminders: bool = True
    general_updates: bool = True
