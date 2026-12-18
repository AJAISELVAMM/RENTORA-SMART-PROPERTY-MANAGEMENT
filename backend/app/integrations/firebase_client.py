from app.config import get_settings
import os
import logging

logger=logging.getLogger(__name__)

def initialize_firebase():
    settings=get_settings()
    if not settings.firebase_credentials_path:
        return None
    credential_path=os.path.abspath(settings.firebase_credentials_path)
    if not os.path.isfile(credential_path):
        logger.warning("Firebase service account credential file is not available")
        return None
    try:
        import firebase_admin
        from firebase_admin import credentials
        if not firebase_admin._apps:
            firebase_admin.initialize_app(credentials.Certificate(credential_path),
                                          options={"projectId":settings.firebase_project_id})
        return firebase_admin
    except Exception:
        return None


def send_push_notification(db, user_id: str, category: str, title: str, body: str, link: str = "/"):
    """Send Firebase push only when the recipient enabled this category and has active devices."""
    from sqlalchemy import select
    from firebase_admin import messaging
    from app.models.core import DeviceToken, NotificationPreference, NotificationDeliveryLog

    firebase = initialize_firebase()
    if not firebase:
        return 0
    prefs = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user_id))
    category_key = {
        "PAYMENT": "payment_notifications",
        "MAINTENANCE": "maintenance_notifications",
        "AGREEMENT": "agreement_notifications",
        "ENQUIRY": "enquiry_notifications",
        "RENT_DUE": "rent_due_reminders",
        "GENERAL": "general_updates",
    }.get(category.upper())
    if prefs and category_key and not getattr(prefs, category_key, True):
        return 0

    devices = db.scalars(select(DeviceToken).where(
        DeviceToken.user_id == user_id,
        DeviceToken.is_active == True,
    )).all()
    sent = 0
    for device in devices:
        try:
            messaging.send(messaging.Message(
                notification=messaging.Notification(title=title, body=body),
                data={"link": link, "category": category.lower()},
                token=device.token,
            ))
            db.add(NotificationDeliveryLog(
                user_id=user_id,
                device_token_id=device.id,
                category=category.lower(),
                status="sent",
            ))
            sent += 1
        except messaging.UnregisteredError:
            device.is_active = False
            db.add(NotificationDeliveryLog(
                user_id=user_id,
                device_token_id=device.id,
                category=category.lower(),
                status="invalid_token",
            ))
        except Exception as exc:
            db.add(NotificationDeliveryLog(
                user_id=user_id,
                device_token_id=device.id,
                category=category.lower(),
                status="failed",
                error_message=str(exc)[:500],
            ))
    db.commit()
    return sent
