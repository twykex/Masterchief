"""Ambient weather via the keyless Open-Meteo API. Refreshes every
`weather.refresh_minutes`; failures back off (1 -> 2 -> 5 min) and never
crash — the HUD simply hides the chip when data goes stale."""

import asyncio
import time

import httpx

API_URL = "https://api.open-meteo.com/v1/forecast"
BACKOFF_SECONDS = [60, 120, 300]


async def weather_task(hub, config: dict) -> None:
    cfg = config["weather"]
    refresh = float(cfg.get("refresh_minutes", 15)) * 60
    params = {
        "latitude": cfg["latitude"],
        "longitude": cfg["longitude"],
        "current": "temperature_2m,weather_code,wind_speed_10m,is_day",
    }
    failures = 0
    print(f"[weather] Open-Meteo polling online ({cfg['latitude']}, {cfg['longitude']})")
    async with httpx.AsyncClient(timeout=10) as client:
        while True:
            try:
                response = await client.get(API_URL, params=params)
                response.raise_for_status()
                current = response.json()["current"]
                failures = 0
                await hub.broadcast({
                    "type": "weather",
                    "temp_c": current["temperature_2m"],
                    "code": current["weather_code"],
                    "wind_kmh": current["wind_speed_10m"],
                    "is_day": current["is_day"],
                    "fetched_at": time.time(),
                })
                await asyncio.sleep(refresh)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                delay = BACKOFF_SECONDS[min(failures, len(BACKOFF_SECONDS) - 1)]
                failures += 1
                print(f"[weather] fetch failed ({exc.__class__.__name__}); retrying in {delay}s")
                await asyncio.sleep(delay)
