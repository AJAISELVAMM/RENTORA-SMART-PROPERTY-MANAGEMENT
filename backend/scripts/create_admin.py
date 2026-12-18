import getpass
from sqlalchemy import select
from app.database import SessionLocal
from app.models.core import User
from app.utils.security import hash_password

email=input("Admin email: ").strip().lower()
password=getpass.getpass("Admin password: ")
if len(password)<12:
    raise SystemExit("Admin password must be at least 12 characters")
db=SessionLocal()
if db.scalar(select(User).where(User.email==email)):
    raise SystemExit("User already exists")
user=User(full_name="Platform Administrator",email=email,password_hash=hash_password(password),role="ADMIN",is_verified=True,is_active=True)
db.add(user);db.commit()
print("Admin created")
