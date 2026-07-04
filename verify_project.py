"""Setup verification for the UNSC System Monitor.

Run `python verify_project.py` after installing dependencies. Checks files,
imports, config, and which sensor/media capabilities this machine will have.
No admin needed; it reports what would degrade rather than failing."""

import importlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OK, WARN, FAIL = "  [OK]  ", "  [WARN]", "  [FAIL]"
failures = 0


def check(label, passed, warn_only=False, detail=""):
    global failures
    tag = OK if passed else (WARN if warn_only else FAIL)
    if not passed and not warn_only:
        failures += 1
    print(f"{tag} {label}" + (f" — {detail}" if detail and not passed else ""))


print("\n-- Files ------------------------------------------------------")
for rel in [
    "app.py", "config.json", "requirements.txt",
    "server/config.py", "server/hub.py", "server/snapshot.py",
    "server/sensors/__init__.py", "server/media.py", "server/weather.py",
    "templates/index.html", "static/style.css", "static/js/main.js",
    "static/vendor/three/three.module.js",
    "static/vendor/three/addons/loaders/FBXLoader.js",
    "static/fonts/Exo2-latin-var.woff2",
    "static/assets/kiara_9d_dawn_4k.hdr",
    "static/halo-infinite-master-chief-remastered/source/master_chief.fbx",
    "scripts/start_kiosk.ps1", "scripts/install_task.ps1",
]:
    check(rel, (ROOT / rel).exists())

textures = ROOT / "static/halo-infinite-master-chief-remastered/textures"
count = len(list(textures.glob("*.png"))) if textures.exists() else 0
check(f"armor textures ({count}/16)", count == 16)

print("\n-- Config -----------------------------------------------------")
try:
    config = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    check("config.json parses", True)
    for section in ["server", "sensors", "thresholds", "weather", "media", "display", "kiosk"]:
        check(f"config section '{section}'", section in config)
except Exception as exc:
    check("config.json parses", False, detail=str(exc))

print("\n-- Core dependencies ------------------------------------------")
for module in ["fastapi", "uvicorn", "psutil", "httpx", "websockets"]:
    try:
        importlib.import_module(module)
        check(module, True)
    except ImportError:
        check(module, False, detail="pip install -r requirements.txt")

print("\n-- Windows telemetry (optional, degrades gracefully) ----------")
for module, why in [
    ("pynvml", "NVIDIA GPU stats (nvidia-ml-py)"),
    ("HardwareMonitor", "real CPU temperature (needs admin + PawnIO at runtime)"),
]:
    try:
        importlib.import_module(module)
        check(f"{module} — {why}", True)
    except Exception:
        check(f"{module} — {why}", False, warn_only=True, detail="feature will be disabled")

media_ok = False
for module in ("winrt.windows.media.control", "winsdk.windows.media.control"):
    try:
        importlib.import_module(module)
        media_ok = True
        break
    except Exception:
        pass
check("winrt/winsdk — now-playing media bar", media_ok, warn_only=True,
      detail="feature will be disabled")

print("\n-- Result -----------------------------------------------------")
if failures:
    print(f"  {failures} required check(s) failed.\n")
    sys.exit(1)
print("  All required checks passed. Try:  python app.py --mock\n")
