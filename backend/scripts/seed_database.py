import os
from app.config import get_settings
from app.database import SessionLocal, Base, engine
from app.models.core import User, Property
from app.utils.security import hash_password

if get_settings().app_env=="production":
    raise SystemExit("Seeding is disabled in production")
Base.metadata.create_all(bind=engine)
db=SessionLocal()
if not db.query(User).filter_by(email="owner@example.test").first():
    owner=User(full_name="Demo Owner",email="owner@example.test",password_hash=hash_password("DemoPass123!"),role="OWNER",is_verified=True)
    db.add(owner);db.flush()
    db.add(Property(owner_id=owner.id,title="Demo Apartment",purpose="RENT",category="Residential",property_type="Apartment",city="Pune",monthly_rent=25000,security_deposit=50000,approval_status="APPROVED"))
    db.commit()
print("Development seed complete")
