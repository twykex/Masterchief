"""The shape of one stats sample. Fields a provider cannot supply stay None
(rendered as "--" by the HUD); nothing is fabricated outside mock mode."""

import time


def new_snapshot() -> dict:
    return {
        "type": "stats",
        "t": time.time(),
        "cpu": {"load": None, "per_core": None, "temp": None, "power": None},
        "gpu": {
            "load": None,
            "temp": None,
            "hotspot": None,
            "vram_used": None,
            "vram_total": None,
            "power": None,
            "fan": None,
        },
        "ram": {"percent": None, "used_gb": None, "total_gb": None},
        "net": {"up_bps": None, "down_bps": None},
        "disk": {"read_bps": None, "write_bps": None, "usage_percent": None},
    }
