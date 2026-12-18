# AI features

These features are backend-only and reuse the existing FastAPI router, JWT
authentication, SQLAlchemy session, and `ai_predictions` table. All AI endpoints
are under `/api/v1/ai`; no frontend changes are required.

## Architecture and data handling

- **Maintenance:** two scikit-learn Random Forest classifiers (risk level and
  predicted category), with categorical encoding and numeric preprocessing.
  The model is loaded once in the FastAPI lifespan and prediction requests never
  retrain it. A CSV training operation is restricted to `ADMIN`.
- **Agreement analyzer:** PyMuPDF text extraction plus labeled-field regular
  expressions. If embedded text is absent it tries optional Tesseract OCR.
  Extracted values are observations, not legal advice or legal validity checks.
- **Photo inspection:** OpenCV ECC alignment where possible and scikit-image
  SSIM. Comparison output is a visual aid, not proof of damage or responsibility.
- **Ollama assistant:** optional localhost-only integration. It receives only
  property, rental, payment, and maintenance fields the authenticated owner or
  active tenant is authorized to see. It does not retrieve agreement documents.
- Prediction summaries, extracted fields, comparison metrics, hashes, and a
  small difference preview are saved in the existing `ai_predictions` table.
  Original PDFs and input photos are processed in memory and are not stored or
  placed in public storage. Results are private to the creator, except a result
  linked to a property/agreement can be read by an authorized owner/tenant.
- No migration is needed: the existing `AIPrediction` schema is reused.

## Install and run

Windows PowerShell:

```powershell
cd D:\property\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Configure DATABASE_URL and JWT_SECRET_KEY in .env
alembic upgrade head
python scripts\train_maintenance.py --write-synthetic-csv
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Linux/WSL:

```bash
cd /path/to/property/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Configure DATABASE_URL and JWT_SECRET_KEY in .env
alembic upgrade head
python scripts/train_maintenance.py --write-synthetic-csv
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The trainer writes `ml_models/maintenance/model.joblib` and
`ml_models/maintenance/evaluation_report.json`. With `--write-synthetic-csv`,
the reproducible, explicitly synthetic sample dataset is also written to
`ml_models/datasets/synthetic_maintenance.csv`. Tesseract OCR is attempted only
when the Python `pytesseract` package and the system Tesseract executable are
available; OCR is bounded to the first 10 pages with a capped render size. If
the system executable is unavailable, the response marks scanned input and
reports the limitation.

## Training dataset

CSV columns (all feature columns and `risk_level` are required):

| Column | Meaning |
|---|---|
| `property_type` | Categorical property type |
| `property_age` | Age in years, non-negative |
| `maintenance_category` | Most recent/known issue category |
| `previous_maintenance_count` | Historical maintenance count |
| `previous_complaint_count` | Historical complaint count |
| `days_since_last_maintenance` | Days since last recorded service |
| `issue_frequency` | Numeric recorded issue frequency |
| `priority` | `LOW`, `MEDIUM`, or `HIGH` |
| `equipment_age` | Equipment age in years; use 0 if unknown |
| `previous_repair_cost` | Numeric cost in the dataset's currency |
| `risk_level` | Labeled target: `LOW`, `MODERATE`, or `HIGH` |
| `target_category` | Optional labeled category target; defaults to `maintenance_category` |

The validation pipeline rejects missing/invalid feature values and invalid
labels. It uses a reproducible stratified 80/20 holdout, three-fold grid search over two bounded Random Forest configurations,
median imputation, and categorical one-hot encoding. The search uses only the
training split; final metrics are measured once on the held-out split.

Train on supplied historical data:

```powershell
python scripts\train_maintenance.py --csv D:\data\maintenance.csv --dataset-version maintenance-2026-q4
python scripts\evaluate_models.py
```

```bash
python scripts/train_maintenance.py --csv ./data/maintenance.csv --dataset-version maintenance-2026-q4
python scripts/evaluate_models.py
```

The authenticated `ADMIN` endpoint `POST /api/v1/ai/maintenance/train` accepts
a CSV file up to 10 MB and also saves/loads the new version. The report records
the dataset version, training timestamp, model version, sample split, accuracy,
weighted precision/recall/F1, confusion matrix, and category accuracy. Back up
the existing artifacts before retraining if you need rollback; the model file
and report are replaced together by each training run.

## API reference

All endpoints require `Authorization: Bearer <access-token>` except none;
the training endpoint additionally requires role `ADMIN`. File uploads are
multipart/form-data. Property-linked operations require an owner or active
tenant of the property. Analysis linked to a rental agreement requires one of
its owner/tenant participants.

| Method and path | Description |
|---|---|
| `POST /api/v1/ai/maintenance/predict` | Validate features, predict risk/category, save result |
| `POST /api/v1/ai/maintenance/train` | Admin-only CSV training and model reload |
| `GET /api/v1/ai/maintenance/model-performance` | Persisted holdout evaluation report |
| `GET /api/v1/ai/maintenance/history` | Caller-owned maintenance predictions |
| `POST /api/v1/ai/agreement/analyze` | Analyze `file` PDF; optional `agreement_id` form field |
| `GET /api/v1/ai/agreement/{agreement_id}/analysis` | Get analysis by saved `analysis_id` or linked agreement ID |
| `GET /api/v1/ai/agreement/{agreement_id}/summary` | Get informational summary and missing fields |
| `POST /api/v1/ai/inspection/compare` | Compare `before`/`after` image; optional `property_id` |
| `GET /api/v1/ai/inspection/{inspection_id}/result` | Get a caller-authorized saved comparison and diff preview |
| `GET /api/v1/ai/inspection/history` | Caller-owned photo comparisons |
| `POST /api/v1/ai/assistant/ask` | Optional property-scoped Ollama assistant |

Maintenance request example:

```json
{
  "property_id": "optional-property-uuid",
  "property_type": "Apartment",
  "property_age": 14,
  "maintenance_category": "PLUMBING",
  "previous_maintenance_count": 2,
  "previous_complaint_count": 1,
  "days_since_last_maintenance": 200,
  "issue_frequency": 0.8,
  "priority": "MEDIUM",
  "equipment_age": 6,
  "previous_repair_cost": 12000
}
```

The response contains the estimated `risk_score` (0–100), `risk_level`,
`predicted_category`, per-class probabilities, model version, and a
`prediction_id`. The model performance endpoint returns the report as recorded;
it does not recalculate or invent metrics.

Example PowerShell upload:

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/v1/ai/agreement/analyze `
  -H "Authorization: Bearer <access-token>" `
  -F "file=@D:\documents\agreement.pdf;type=application/pdf"
```

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/v1/ai/inspection/compare `
  -H "Authorization: Bearer <access-token>" `
  -F "before=@D:\photos\before.jpg;type=image/jpeg" `
  -F "after=@D:\photos\after.jpg;type=image/jpeg"
```

Equivalent Linux/WSL uploads use `curl -F 'file=@./agreement.pdf;type=application/pdf'`
and `curl -F 'before=@./before.jpg;type=image/jpeg' -F 'after=@./after.jpg;type=image/jpeg'`.

For the optional assistant set `OLLAMA_URL` (defaults to
`http://127.0.0.1:11434`) and `OLLAMA_MODEL` (defaults to `llama3.2`) in the
environment. If Ollama is stopped, the endpoint responds with
`status: "unavailable"`; other AI endpoints remain independent.

## Evaluation and limitations

Example evaluation from the bundled synthetic run:

- Samples: 2,400 (1,920 train / 480 holdout)
- Risk accuracy: 0.8375
- Weighted precision: 0.8385
- Weighted recall: 0.8375
- Weighted F1: 0.8378
- Predicted-category accuracy: 0.6146

These are actual metrics from the generated synthetic labels and holdout split,
not evidence of real-world maintenance performance. Replace the sample with
representative, quality-controlled historical labels and evaluate on an
independent time-based/representative dataset before operational use. The API
and report label synthetic data explicitly.

Agreement extraction uses conservative labeled regex patterns; layouts,
handwriting, languages other than English, and ambiguous dates may be missed.
OCR requires a separately installed Tesseract executable. Image similarity is
sensitive to lighting, angle, occlusion, and alignment; all flagged results
require human review. Rate limits are in-memory and per process, so production
multi-worker deployments should enforce shared limits at the gateway.

## Validation

```powershell
python -m compileall -q app scripts migrations
pytest -q
```

```bash
python -m compileall -q app scripts migrations
pytest -q
```
