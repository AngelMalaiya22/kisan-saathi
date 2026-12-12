import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import settings
from auth_routes import router as auth_router
from crop_routes import router as crop_router
from fertilizer_routes import router as fert_router
from market_routes import router as market_router
from risk_routes import router as risk_router
from schemes_routes import router as schemes_router
from scan_routes import router as scan_router
from me_routes import router as me_router
from model_service import model_status

app = FastAPI(title="Kisan Saathi API", version="0.6.0")

origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(me_router)
app.include_router(crop_router)
app.include_router(fert_router)
app.include_router(scan_router)
app.include_router(risk_router)
app.include_router(market_router)
app.include_router(schemes_router)


@app.get("/")
def root():
    return {"app": "Kisan Saathi API", "docs": "/docs"}


@app.get("/health")
def health():
    missing = settings.check_config()
    return {
        "status": "ok" if not missing else "needs_setup",
        "missing_settings": missing,
        "version": app.version,
        "env": settings.APP_ENV,
        "model": model_status(),
        "providers": {
            "weather": os.getenv("WEATHER_PROVIDER", "openmeteo"),
            "market": os.getenv("MARKET_PROVIDER", "mock"),
            "disease_model": os.getenv("DISEASE_MODEL", "mock"),
            "otp": settings.OTP_PROVIDER,
        },
    }
