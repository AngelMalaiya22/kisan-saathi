"""Weather adapter. Stage 2 uses typical monthly values for the farmer's area (mock).
Stage 3 adds the real OpenWeather call behind WEATHER_PROVIDER=openweather."""
import os
from datetime import datetime

# Typical (average) values for central Uttar Pradesh, used only until live weather is connected
TEMP = {1: 15, 2: 18, 3: 24, 4: 30, 5: 34, 6: 33, 7: 29, 8: 28, 9: 28, 10: 25, 11: 20, 12: 16}
HUMIDITY = {1: 60, 2: 50, 3: 40, 4: 30, 5: 30, 6: 45, 7: 75, 8: 80, 9: 75, 10: 55, 11: 55, 12: 60}


def current(lat: float, lng: float) -> dict:
    provider = os.getenv("WEATHER_PROVIDER", "mock")
    m = datetime.now().month
    # provider == "openweather" is added in Stage 3
    return {"temp": TEMP[m], "humidity": HUMIDITY[m], "source": "mock", "provider": provider}
