from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Rentora"
    app_env: str = "development"
    debug: bool = True
    database_url: str = "sqlite:///./property.db"
    direct_url: str = ""
    test_database_url: str = "sqlite:///./test.db"
    jwt_secret_key: str = "development-only-change-me-32chars"
    jwt_access_token_expire_minutes: int = 30
    jwt_refresh_token_expire_days: int = 7
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,https://rentora-smart-property-management.vercel.app"
    resend_api_key: str = ""
    email_from: str = "Rentora <onboarding@resend.dev>"
    demo_access_enabled: bool = True
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "private-documents"
    supabase_bucket_property_images: str = "property-images"
    supabase_bucket_owner_upi_qr: str = "owner-upi-qr"
    supabase_bucket_property_documents: str = "property-documents"
    supabase_bucket_agreement_documents: str = "agreement-documents"
    supabase_bucket_payment_proofs: str = "payment-proofs"
    supabase_bucket_maintenance_images: str = "maintenance-images"
    supabase_bucket_profile_images: str = "profile-images"
    firebase_credentials_path: str = ""
    firebase_project_id: str = ""
    firebase_vapid_key: str = ""
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_storage_bucket: str = ""
    firebase_messaging_sender_id: str = ""
    firebase_app_id: str = ""
    firebase_measurement_id: str = ""
    private_signature_dir: str = "./private_signatures"
    geocoding_user_agent: str = "Rentora/1.0"
    storage_quota_mb: int = 10240
    ai_model_path: str = "./ml_models/maintenance"
    ollama_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "llama3.2"
    app_timezone: str = "Asia/Kolkata"
    scheduler_enabled: bool = True
    scheduler_daily_hour: int = 8
    scheduler_daily_minute: int = 0
    agreement_expiry_reminder_days: int = 30
    renewal_activation_mode: str = "ON_START_DATE"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        origins: list[str] = []
        candidates = [
            *(x.strip().rstrip("/") for x in self.cors_origins.split(",") if x.strip()),
            self.frontend_url.strip().rstrip("/"),
            "https://rentora-smart-property-management.vercel.app",
        ]
        for origin in candidates:
            if origin and origin.startswith(("http://", "https://")) and origin not in origins:
                origins.append(origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
