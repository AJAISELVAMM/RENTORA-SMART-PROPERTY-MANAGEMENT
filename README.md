# RENTORA – SMART PROPERTY MANAGEMENT

Rentora is a full-stack smart property management platform designed for property owners, tenants, buyers, and platform administrators. It combines listing discovery, rental lifecycle management, purchase and sale workflows, digital agreements and e-signatures, UPI/payment verification with PDF receipts, maintenance tracking, private document vaults, push notifications, and AI-assisted analytics in a single unified workspace.

---

## 1. Project Overview

Rentora consists of a modern **React + Vite + Tailwind CSS** single-page application paired with a **FastAPI + SQLAlchemy + Alembic** backend API. It supports both **PostgreSQL** (including Supabase PostgreSQL with Row-Level Security) and **SQLite** for local development, **Supabase Storage** (with local filesystem fallback in development) for public media and private documents, **Firebase Cloud Messaging (FCM)** for browser push notifications, **Resend** for transactional verification/reset emails, and integrated **scikit-learn / PyMuPDF / OpenCV / Ollama** AI capabilities.

---

## 2. Problem Statement

Managing residential, commercial, and land properties typically involves fragmented spreadsheets, disconnected chat threads, manual rent tracking, unverified payment screenshots, and static PDF contracts. Rentora unifies the entire lifecycle—from property listing approval and tenant/buyer enquiries to digital agreements, scheduled rent billing, maintenance resolution, and property sale handovers—with role-based access control and auditable workflows.

---

## 3. Key Features

- **Property Listings & GPS Discovery**: Multi-category listings (Residential, Commercial, Empty Land/Plots), room-by-room photo uploads, interactive Leaflet map picker, and Nominatim geocoding/reverse-geocoding.
- **Rental Lifecycle Management**: Occupancy-validated rental enquiries, rental requests, active contracts, automated rent schedules, billing cycle tracking, expiry reminders, and renewal workflows.
- **Property Purchase Workflow**: Scheduled property visits with confirmations, purchase offers, price negotiations, sale agreements, dual-party e-signatures, advance/balance payment tracking, registration records, and possession handover.
- **Digital Agreements & PDF Generation**: Versioned rental and sale agreements, canvas e-signature capture, and server-side ReportLab PDF generation for agreements and payment receipts.
- **Payments & Verification**: Owner UPI ID and private QR code settings, tenant payment proof uploads, owner verification queue, and PDF payment receipts.
- **Maintenance & Inspections**: Tenant complaint tickets, contractor/owner assignment, expense tracking, and before/after photo comparisons.
- **Private Document Vault & Storage Quotas**: Categorized document storage backed by private Supabase Storage buckets with short-lived signed URLs and admin storage quota monitoring.
- **AI-Assisted Modules** (see `backend/README_AI.md`):
  - Random Forest maintenance risk & category prediction (`scikit-learn` + `joblib`)
  - Agreement PDF text/OCR field extraction (`PyMuPDF` + optional `pytesseract`)
  - Before/after maintenance photo comparison (`OpenCV` ECC alignment + `scikit-image` SSIM)
  - Optional property-scoped `Ollama` assistant
- **Notifications**: In-app notifications, user notification preferences, and Web Push via Firebase Cloud Messaging (`public/firebase-messaging-sw.js`).

---

## 4. User Roles

- **Owner**: Publishes and edits properties, configures UPI payment details, reviews rental/purchase enquiries and visits, issues rental/sale agreements, verifies incoming payments, manages maintenance, and tracks income/expenses.
- **Tenant**: Discovers approved listings, submits occupancy-validated enquiries and rental requests, reviews and signs agreements, submits rent payments with proofs, downloads approved PDF receipts, and raises maintenance requests.
- **Buyer**: Browses properties for sale, schedules visits, submits purchase offers and negotiations, signs sale agreements, uploads purchase payment proofs, and tracks registration and handover milestones.
- **Admin**: Verifies user accounts, approves/rejects property listings, monitors platform payments and user reports, manages storage quotas, triggers ML model retraining, and views platform analytics.

---

## 5. Technology Stack

### Frontend
- **Framework**: React 18, Vite 5, React Router v6
- **Styling & UI**: Tailwind CSS 3, Framer Motion, Lucide Icons, Sonner toasts
- **Forms & Validation**: React Hook Form, Zod, `@hookform/resolvers`
- **Data & Maps**: Axios, Recharts, Leaflet, React-Leaflet, jsPDF, `browser-image-compression`
- **Push & Analytics**: Firebase Web SDK v11 (`firebase/app`, `firebase/messaging`, `firebase/analytics`)

### Backend
- **Framework**: FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`
- **Database & Migrations**: SQLAlchemy 2.0, Alembic, `psycopg[binary]` (PostgreSQL / Supabase), SQLite (local dev/tests)
- **Authentication & Security**: Argon2 (`pwdlib[argon2]`), PyJWT (HS256 access & rotating refresh tokens), `slowapi`
- **Integrations & Background Jobs**: Supabase Python SDK, Firebase Admin SDK, APScheduler, Resend API (via `httpx`), Nominatim Geocoding
- **AI / Media / PDFs**: `scikit-learn`, `pandas`, `numpy`, `joblib`, `opencv-python-headless`, `scikit-image`, `Pillow`, `pymupdf`, `pytesseract`, `reportlab`
- **Testing**: `pytest`, `pytest-asyncio`, Playwright (frontend E2E/responsive scripts)

---

## 6. Frontend Setup

### Prerequisites
- Node.js 18+ and npm

### Installation & Local Run
```powershell
# From the repository root
npm install
copy .env.example .env.local
npm run dev
```

Vite runs by default on `http://localhost:5173` and proxies `/api/v1` and `/uploads` requests to `http://127.0.0.1:8000` (configured in `vite.config.js`).

---

## 7. Backend Setup

### Prerequisites
- Python 3.11+
- PostgreSQL 14+ (or Supabase PostgreSQL) for production; SQLite works out of the box for local development/testing

### Installation & Local Run
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

On Linux/macOS/WSL:
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Update `backend/.env` with your database URL and a strong `JWT_SECRET_KEY`, apply database migrations, and start FastAPI:
```powershell
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Swagger UI: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`
- DB Health Check: `http://localhost:8000/api/health/db`

---

## 8. Database Setup

- **Local Development**: If `DATABASE_URL` is omitted or set to `sqlite:///./property.db`, SQLAlchemy connects to a local SQLite database.
- **PostgreSQL / Supabase**: Set `DATABASE_URL` (pooled or direct connection string with `?sslmode=require`) and `DIRECT_URL` (direct PostgreSQL connection used by Alembic in `backend/migrations/env.py`).
- **Bootstrap Admin & Demo Data**:
  - Create an initial admin account interactively: `python scripts/create_admin.py`
  - Optional development seed data: `python scripts/seed_database.py` (automatically disabled when `APP_ENV=production`)

---

## 9. Environment Configuration

Use the sanitized templates provided in the repository—never commit `.env`, `.env.local`, or service account files:

- **Frontend (`.env.example` -> `.env.local`)**:
  - `VITE_API_BASE_URL` (`/api/v1` for local Vite proxy, or your deployed API URL)
  - `VITE_APP_MODE` (`production` or `demo`)
  - `VITE_FIREBASE_*` and `VITE_FIREBASE_VAPID_KEY` (public Firebase Web SDK client settings)
- **Backend (`backend/.env.example` -> `backend/.env`)**:
  - `APP_NAME`, `APP_ENV`, `DEBUG`, `APP_TIMEZONE`
  - `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`
  - `JWT_SECRET_KEY`, `JWT_ACCESS_TOKEN_EXPIRE_MINUTES`, `JWT_REFRESH_TOKEN_EXPIRE_DAYS`
  - `FRONTEND_URL`, `CORS_ORIGINS`, `DEMO_ACCESS_ENABLED`
  - `RESEND_API_KEY`, `EMAIL_FROM`
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_BUCKET_*` variables
  - `FIREBASE_CREDENTIALS_PATH` and `FIREBASE_*` web config variables
  - `AI_MODEL_PATH`, `OLLAMA_URL`, `OLLAMA_MODEL`, `SCHEDULER_ENABLED`, `SCHEDULER_DAILY_HOUR`, `SCHEDULER_DAILY_MINUTE`

---

## 10. Supabase Storage Configuration

Rentora supports Supabase Storage for public property/profile media and private agreement, payment proof, UPI QR, and property documents:

1. Create a Supabase project and configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.
2. Ensure the logical bucket names configured in `backend/.env` match your Supabase Storage buckets (`property-images`, `profile-images`, `owner-upi-qr`, `property-documents`, `agreement-documents`, `payment-proofs`, `maintenance-images`).
3. Private files are streamed through authorized backend endpoints or served via short-lived signed URLs. When Supabase Storage is not configured in local development, the backend falls back to local `backend/uploads/` and `backend/private_documents/` directories (both gitignored).

---

## 11. Authentication Setup

- **JWT Authentication**: Password hashing uses Argon2 (`pwdlib`), and sessions issue HS256 access tokens (`JWT_ACCESS_TOKEN_EXPIRE_MINUTES`, default 30m) plus rotating SHA-256-hashed refresh tokens (`JWT_REFRESH_TOKEN_EXPIRE_DAYS`, default 7d).
- **Email Verification & Password Reset**: Powered by Resend (`RESEND_API_KEY` and `EMAIL_FROM`). In non-production mode without `RESEND_API_KEY`, dev OTP/reset flows remain testable locally.
- **Role-Based Access Control (RBAC)**: Enforced at both FastAPI dependency level (`require_role`) and PostgreSQL Row-Level Security policies (Alembic migrations `0010` and `0011`).
- **Push Notifications (Optional)**: Place your Firebase Admin service account JSON at the path specified by `FIREBASE_CREDENTIALS_PATH` (never commit it) and set `FIREBASE_*` + `VITE_FIREBASE_VAPID_KEY`.

---

## 12. API Documentation

- Full endpoint table and request/response conventions: [backend/API_DOCUMENTATION.md](backend/API_DOCUMENTATION.md)
- Backend overview: [backend/README.md](backend/README.md)
- AI endpoints, training format, and limitations: [backend/README_AI.md](backend/README_AI.md)
- Interactive OpenAPI / Swagger UI (when backend is running): `http://localhost:8000/docs`

---

## 13. Database Migration Instructions

Migrations are managed with **Alembic** (`backend/alembic.ini` and `backend/migrations/versions/0001` through `0020`):

```powershell
cd backend
# Apply all migrations up to head
alembic upgrade head

# Check current migration revision
alembic current

# Create a new migration after model changes
alembic revision --autogenerate -m "describe_change"
```

---

## 14. Development Commands

### Frontend
```powershell
npm run dev      # Start Vite dev server (0.0.0.0:5173)
npm run build    # Build production bundle into dist/
npm run preview  # Preview production build locally
```

### Backend
```powershell
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pytest -q
python -m compileall -q app scripts migrations
python scripts/train_maintenance.py --write-synthetic-csv
python scripts/evaluate_models.py
```

---

## 15. Deployment Instructions

1. **Backend Container (`backend/Dockerfile`)**:
   ```bash
   cd backend
   docker build -t rentora-backend .
   docker run -p 8000:8000 --env-file .env rentora-backend
   ```
   Run `alembic upgrade head` against your production PostgreSQL/Supabase database prior to or during deployment, and set `APP_ENV=production`, `DEBUG=false`, `DEMO_ACCESS_ENABLED=false`, and a strong `JWT_SECRET_KEY`.

2. **Frontend Static Build**:
   Set production `VITE_API_BASE_URL` and public Firebase web env variables, then run:
   ```bash
   npm ci
   npm run build
   ```
   Deploy the generated `dist/` output to your static host or CDN (Vercel, Netlify, Cloudflare Pages, Nginx, etc.) with SPA fallback routing to `index.html` and API/upload reverse-proxying to the backend service.
