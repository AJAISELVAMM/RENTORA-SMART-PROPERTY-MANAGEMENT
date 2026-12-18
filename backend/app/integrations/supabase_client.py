import logging
from functools import lru_cache
from app.config import get_settings

logger = logging.getLogger(__name__)


def is_supabase_storage_configured() -> bool:
    settings = get_settings()
    return bool(settings.supabase_url.strip() and settings.supabase_service_role_key.strip())


@lru_cache
def _cached_client(url: str, key: str):
    from supabase import create_client
    return create_client(url, key)


def create_supabase_client():
    settings = get_settings()
    url = settings.supabase_url.strip()
    key = settings.supabase_service_role_key.strip()
    if not url or not key:
        return None
    try:
        return _cached_client(url, key)
    except Exception:
        logger.exception("Failed to initialize Supabase client")
        return None
