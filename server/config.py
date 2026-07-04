"""Configuration loading: built-in defaults, deep-merged with config.json, then CLI flags."""

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CONFIG_FILE = PROJECT_ROOT / "config.json"

DEFAULTS = {
    "server": {"host": "127.0.0.1", "port": 5050},
    "sensors": {"interval_seconds": 1.0, "force_mock": False, "history_size": 120},
    "thresholds": {"cpu_warn_c": 85, "cpu_crit_c": 95, "gpu_warn_c": 80, "gpu_crit_c": 90},
    "weather": {"enabled": True, "latitude": 51.5, "longitude": -0.12, "refresh_minutes": 15},
    "media": {"enabled": True, "poll_seconds": 2.0},
    "display": {"render_scale": 1.0, "max_fps": 60},
    "kiosk": {
        "browser_path": "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "window_x": 2560,
        "window_y": 0,
        "window_w": 1100,
        "window_h": 3840,
    },
}


def _deep_merge(base: dict, override: dict) -> dict:
    merged = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def load_config(argv=None) -> dict:
    parser = argparse.ArgumentParser(description="UNSC System Monitor server")
    parser.add_argument("--mock", action="store_true", help="force simulated sensor data")
    parser.add_argument("--dev", action="store_true", help="open a browser tab after startup")
    parser.add_argument("--port", type=int, default=None, help="override server port")
    parser.add_argument("--host", type=str, default=None, help="override server host")
    args = parser.parse_args(argv if argv is not None else sys.argv[1:])

    config = DEFAULTS
    if CONFIG_FILE.exists():
        try:
            config = _deep_merge(DEFAULTS, json.loads(CONFIG_FILE.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, OSError) as exc:
            print(f"[config] WARNING: could not read {CONFIG_FILE.name} ({exc}); using defaults")

    if args.mock:
        config["sensors"]["force_mock"] = True
    if args.port is not None:
        config["server"]["port"] = args.port
    if args.host is not None:
        config["server"]["host"] = args.host
    config["dev"] = args.dev
    return config
