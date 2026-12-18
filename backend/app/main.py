import logging
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from app.config import get_settings
from app.database import engine
from app.exceptions import validation_exception_handler
from app.api.router import router
from app.ai.maintenance.predict import load_model
from app.services.scheduler_service import start_scheduler, shutdown_scheduler
from sqlalchemy import text
from app.database import SessionLocal

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
settings = get_settings()
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # Startup loads the persisted artifact once; no prediction retrains the model.
        try:
            load_model(settings.ai_model_path)
            logger.info("Maintenance AI model loaded")
        except Exception:
            logger.exception("Maintenance AI model failed to load; predictions will return HTTP 503")
        try:
            start_scheduler()
        except Exception:
            logger.exception("Background scheduler failed to start")
        try:
            yield
        finally:
            shutdown_scheduler()

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        docs_url="/docs",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    upload_dir = Path(__file__).resolve().parents[1] / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")
    app.include_router(router, prefix="/api/v1")

    @app.get("/api/health")
    def health():
        return {"success": True, "message": "Backend healthy", "data": {"status": "ok", "database": "configured"}, "meta": None}

    @app.get("/api/health/db")
    def database_health():
        try:
            with SessionLocal() as db:
                db.execute(text("SELECT 1"))
                database_name = "postgresql" if not str(engine.url).startswith("sqlite") else "sqlite"
            return {"status": "connected", "database": database_name}
        except Exception:
            logger.exception("Database health check failed")
            return {"status": "disconnected", "database": "unknown"}

    return app


app = create_app()
