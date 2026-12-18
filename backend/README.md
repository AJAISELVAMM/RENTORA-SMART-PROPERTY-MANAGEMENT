# Smart Property Management Backend

FastAPI backend for the existing React application.

## Requirements
- Python 3.11+
- PostgreSQL 14+ (Supabase PostgreSQL is supported)

## Setup
```powershell
cd D:\property\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Set `DATABASE_URL` to a PostgreSQL URL. Supabase direct/pooled connection examples:
- Direct: `postgresql+psycopg://postgres:<password>@db.<project>.supabase.co:5432/postgres`
- Transaction pooler: use the Supabase pooler URL with `psycopg`.

Never commit `.env` or Firebase credentials.

## Run migrations
```powershell
alembic upgrade head
```
The startup lifecycle also creates tables in development, but Alembic is the production source of schema truth.

## Run
```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- API base: `http://localhost:8000/api/v1`
- Health: `http://localhost:8000/api/health`
- Swagger: `http://localhost:8000/docs`

## Tests
```powershell
pytest -q
python -m compileall -q app scripts migrations
```

## Integrations
Supabase Storage, Firebase FCM, and Nominatim are optional. Configure their environment variables before production use. Private file delivery should use short-lived Supabase signed URLs. AI modules expose interfaces and do not claim validated model accuracy.

The first administrator must be created with `python scripts/create_admin.py`; credentials are entered interactively.
For development seed data only: `python scripts/seed_database.py`.
