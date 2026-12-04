import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI(title="Kisan Saathi API", version="0.1.0")

origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"app": "Kisan Saathi API", "docs": "/docs"}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": app.version,
        "env": os.getenv("APP_ENV", "development"),
        "providers": {
            "weather": os.getenv("WEATHER_PROVIDER", "mock"),
            "disease_model": os.getenv("DISEASE_MODEL", "mock"),
            "otp": os.getenv("OTP_PROVIDER", "mock"),
        },
    }
