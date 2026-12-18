from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import Favourite,Property
router=APIRouter()

@router.post("/{property_id}")
def save(property_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    if not db.get(Property,property_id):raise HTTPException(404,"Property not found")
    existing=db.scalar(select(Favourite).where(Favourite.user_id==user.id,Favourite.property_id==property_id))
    if not existing:db.add(Favourite(user_id=user.id,property_id=property_id));db.commit()
    return {"success":True,"message":"Property saved","data":{"property_id":property_id},"meta":None}

@router.get("")
def list_saved(db:Session=Depends(get_db),user=Depends(get_current_user)):
    rows=db.scalars(select(Favourite).where(Favourite.user_id==user.id)).all()
    return {"success":True,"message":"Saved properties","data":[r.property_id for r in rows],"meta":None}

@router.delete("/{property_id}")
def remove(property_id:str,db:Session=Depends(get_db),user=Depends(get_current_user)):
    r=db.scalar(select(Favourite).where(Favourite.user_id==user.id,Favourite.property_id==property_id))
    if r:db.delete(r);db.commit()
    return {"success":True,"message":"Favourite removed","data":None,"meta":None}
