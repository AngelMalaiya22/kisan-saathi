from functools import lru_cache

from supabase import Client, create_client

import settings


@lru_cache(maxsize=1)
def get_db() -> Client:
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
        raise RuntimeError("Supabase settings are missing")
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
