import os

from dotenv import load_dotenv

load_dotenv()


def env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


APP_ENV = env("APP_ENV", "development")
SUPABASE_URL = env("SUPABASE_URL")
SUPABASE_SERVICE_KEY = env("SUPABASE_SERVICE_KEY")
JWT_SECRET = env("JWT_SECRET")
OTP_PROVIDER = env("OTP_PROVIDER", "mock")
DOCS_BUCKET = "farmer-docs"

TOKEN_HOURS = 24          # farmer logs in with PIN once a day
OTP_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
PIN_MAX_ATTEMPTS = 5
LOCK_MINUTES = 15
MAX_UPLOAD_MB = 5
MOCK_OTP = "123456"


def check_config() -> list[str]:
    """Return a list of missing settings (shown by /health)."""
    missing = []
    if not SUPABASE_URL:
        missing.append("SUPABASE_URL")
    if not SUPABASE_SERVICE_KEY:
        missing.append("SUPABASE_SERVICE_KEY")
    if len(JWT_SECRET) < 32:
        missing.append("JWT_SECRET (needs 32+ characters)")
    return missing
