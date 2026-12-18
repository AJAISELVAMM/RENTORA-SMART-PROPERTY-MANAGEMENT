from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy import select,func
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import Notification,DeviceToken,NotificationPreference,NotificationDeliveryLog
from app.schemas.notification import DeviceRegistration,NotificationPreferences
from app.config import get_settings
from app.integrations.firebase_client import initialize_firebase
router=APIRouter()

@router.get("/firebase-config")
def firebase_config():
    settings=get_settings()
    return {"success":True,"message":"Firebase web configuration",
            "data":{"apiKey":settings.firebase_api_key,"authDomain":settings.firebase_auth_domain,
                    "projectId":settings.firebase_project_id,
                    "storageBucket":settings.firebase_storage_bucket,
                    "messagingSenderId":settings.firebase_messaging_sender_id,
                    "appId":settings.firebase_app_id,
                    "measurementId":settings.firebase_measurement_id},"meta":None}

@router.get("/preferences")
def get_preferences(db:Session=Depends(get_db),user=Depends(get_current_user)):
    prefs=db.scalar(select(NotificationPreference).where(NotificationPreference.user_id==user.id))
    if not prefs:
        prefs=NotificationPreference(user_id=user.id)
        db.add(prefs);db.commit();db.refresh(prefs)
    data={c.name:getattr(prefs,c.name) for c in prefs.__table__.columns if c.name!="id"}
    data.pop("user_id",None);data.pop("created_at",None);data.pop("updated_at",None)
    return {"success":True,"message":"Notification preferences","data":data,"meta":None}

@router.put("/preferences")
def set_preferences(data:NotificationPreferences,db:Session=Depends(get_db),user=Depends(get_current_user)):
    prefs=db.scalar(select(NotificationPreference).where(NotificationPreference.user_id==user.id))
    if not prefs:
        prefs=NotificationPreference(user_id=user.id)
        db.add(prefs)
    for key,value in data.model_dump().items():setattr(prefs,key,value)
    db.commit();db.refresh(prefs)
    data_out={c.name:getattr(prefs,c.name) for c in prefs.__table__.columns if c.name!="id"}
    data_out.pop("user_id",None);data_out.pop("created_at",None);data_out.pop("updated_at",None)
    return {"success":True,"message":"Notification preferences saved","data":data_out,"meta":None}

@router.post("/register-device")
def register(data:DeviceRegistration,db:Session=Depends(get_db),user=Depends(get_current_user)):
    existing=db.scalar(select(DeviceToken).where(DeviceToken.token==data.token))
    if existing:
        if existing.user_id!=user.id:
            raise HTTPException(403,"Device token belongs to another account")
        existing.platform=data.platform
        existing.device_id=data.device_id
        existing.is_active=True
    else:
        db.add(DeviceToken(user_id=user.id,token=data.token,platform=(data.platform or "WEB").upper(),
                           device_id=data.device_id,is_active=True))
    db.commit();return {"success":True,"message":"Device registered","data":None,"meta":None}

@router.delete("/devices/{token}")
def unregister_device(token:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    device=db.scalar(select(DeviceToken).where(DeviceToken.token==token))
    if not device or device.user_id!=user.id:
        raise HTTPException(404,"Device token not found")
    db.delete(device);db.commit()
    return {"success":True,"message":"Device unregistered","data":None,"meta":None}

@router.post("/test-push")
def test_push(db:Session=Depends(get_db),user=Depends(get_current_user)):
    firebase=initialize_firebase()
    if not firebase:
        raise HTTPException(503,"Firebase Admin credentials are not configured")
    devices=db.scalars(select(DeviceToken).where(DeviceToken.user_id==user.id,DeviceToken.is_active==True)).all()
    if not devices:
        raise HTTPException(404,"No registered browser devices")
    from firebase_admin import messaging
    sent=0
    for device in devices:
        try:
            messaging.send(messaging.Message(
                notification=messaging.Notification(title="Rentora push test",
                                                     body="Push delivery is working."),
                data={"link":"/"},
                token=device.token,
            ))
            db.add(NotificationDeliveryLog(user_id=user.id,device_token_id=device.id,
                                            category="general",status="sent"))
            sent+=1
        except messaging.UnregisteredError:
            db.delete(device)
        except Exception as exc:
            db.add(NotificationDeliveryLog(user_id=user.id,device_token_id=device.id,
                                            category="general",status="failed",
                                            error_message=str(exc)[:500]))
    db.commit()
    return {"success":True,"message":"Push test completed","data":{"sent":sent},"meta":None}

@router.get("")
def list_notifications(db:Session=Depends(get_db),user=Depends(get_current_user)):
    rows=db.scalars(select(Notification).where(Notification.user_id==user.id).order_by(Notification.created_at.desc())).all()
    data=[]
    for n in rows:
        item={c.name:getattr(n,c.name) for c in n.__table__.columns}
        if item.get("scheduled_date") is not None:
            item["scheduled_date"]=item["scheduled_date"].isoformat()
        data.append(item)
    return {"success":True,"message":"Notifications","data":data,"meta":None}

@router.get("/unread-count")
def unread(db:Session=Depends(get_db),user=Depends(get_current_user)):
    count=db.scalar(select(func.count(Notification.id)).where(Notification.user_id==user.id,Notification.is_read==False))
    return {"success":True,"message":"Unread count","data":{"count":count},"meta":None}

@router.put("/{notification_id}/read")
def read(notification_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    n=db.get(Notification,notification_id)
    if not n or n.user_id!=user.id:raise HTTPException(404,"Notification not found")
    n.is_read=True;db.commit();return {"success":True,"message":"Notification read","data":None,"meta":None}

@router.put("/read-all")
def read_all(db:Session=Depends(get_db),user=Depends(get_current_user)):
    db.query(Notification).filter(Notification.user_id==user.id).update({Notification.is_read:True})
    db.commit();return {"success":True,"message":"All notifications read","data":None,"meta":None}

@router.delete("/{notification_id}")
def delete(notification_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    n=db.get(Notification,notification_id)
    if not n or n.user_id!=user.id:raise HTTPException(404,"Notification not found")
    db.delete(n);db.commit();return {"success":True,"message":"Notification deleted","data":None,"meta":None}
