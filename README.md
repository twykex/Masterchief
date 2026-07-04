# UNSC System Monitor — Master Chief Edition (v2)

A Halo MJOLNIR-HUD hardware monitor built for the **HYTE Y70 Touch** vertical
display (1100×3840 portrait), designed to run 24/7. A fully textured Master
Chief stands on a rotating holographic ring while live telemetry streams in
around him — and the whole scene *reacts* to the PC:

- **Energy shield bar** drains as CPU/GPU load rises (with recharge shimmer)
- **Accent color** sweeps cyan → amber → red as temperatures climb, across the
  entire HUD *and* the 3D scene (rim light, holo ring, particles, shield shell)
- **Thermal banners** — "MJOLNIR THERMAL WARNING" / "CRITICAL · THERMAL LIMIT"
  with hysteresis so they never flicker
- **A fresnel energy-shield shell** fades in over the armor and pulses as heat rises

## What it shows

| Zone | Content |
|---|---|
| Header | UNSC strip, sensor-link status, big clock, date, weather chip |
| Shield | Segmented Halo energy-shield bar tied to system load |
| Center | Master Chief (PBR textures, HDRI lighting, bloom + depth of field) |
| Telemetry | CPU (load/temp/power, per-core bars, 2-min sparkline) · GPU (load/temp/hotspot, VRAM, power, fan, sparkline) · RAM · Network ▼▲ graph · Disk R/W |
| Footer | Now-playing media bar (album art, title, progress) — slides away when idle |

Data streams over a **WebSocket at 1 Hz** (no polling); on reconnect the server
replays the last 2 minutes so sparklines backfill instantly. If the server dies,
the HUD dims and shows "UPLINK LOST — RECONNECTING", then recovers on its own.

## Architecture

```
app.py                  FastAPI entrypoint: /, /static, /ws, /healthz, /stats
config.json             all user settings (thresholds, weather coords, kiosk window)
server/
  sensors/              provider ladder: LibreHardwareMonitor -> NVML -> psutil -> mock
  hub.py                WebSocket broadcast + 120-sample history
  media.py              Windows SMTC now-playing (winsdk)
  weather.py            Open-Meteo (no API key)
static/js/              plain ES modules, no build step
  scene/                three.js r160 (vendored locally — boots with zero internet)
  hud/                  clock, shield, stats, media, weather, alerts
scripts/                kiosk launcher + scheduled-task installer
```

Sensor sources degrade gracefully: no admin → no CPU temp (shows `--`);
no NVIDIA → GPU fields blank; nothing installed → still runs. The header shows
`LINK: FULL / PARTIAL / SIMULATED` so you always know what you're looking at.

## Setup (display PC, Windows 11)

> Tested end-to-end on Windows 11 + Python 3.13 + an NVIDIA RTX GPU.
> Every step below is checked again automatically by the installer's preflight.

1. **Install Python 3.11+** from [python.org](https://www.python.org/downloads/windows/)
   — check **"Add Python to PATH"** during install.

2. **Install dependencies** (from a terminal in this folder):
   ```
   pip install -r requirements.txt
   ```
   This includes the Windows extras: `HardwareMonitor` (real CPU temp),
   `nvidia-ml-py` (GPU), `winrt-*` (now-playing media).

3. **Install the PawnIO driver** (LibreHardwareMonitor needs it for CPU/motherboard sensors):
   ```
   winget install PawnIO
   ```
   (The installer in step 6 offers to do this for you if you skip it.)

4. **Verify**:
   ```
   python verify_project.py
   ```

5. **Configure** `config.json`:
   - `weather.latitude` / `longitude` — your coordinates (for the weather chip)
   - `thresholds` — warning/critical temperatures if the defaults don't fit
   - `kiosk.window_x` / `window_y` — where the Y70 screen sits in the desktop
     layout (the installer in step 6 prints all monitor positions)

6. **Install the auto-start kiosk** (elevated PowerShell):
   ```
   powershell -ExecutionPolicy Bypass -File scripts\install_task.ps1
   ```
   The script first runs preflight checks (Python, packages, PawnIO, config),
   then registers a scheduled task that runs at logon **as you, elevated** —
   required because LibreHardwareMonitor needs admin and Windows media info
   doesn't work from services. It starts the server, waits for it to be
   healthy, launches Edge fullscreen on the Y70, and restarts either one if
   they ever die. Remove with `scripts\uninstall_task.ps1`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| CPU temp shows `--` and header says `LINK: PARTIAL` | Run elevated (the scheduled task does this) and install PawnIO: `winget install PawnIO` |
| GPU fields show `--` | NVIDIA driver missing or non-NVIDIA GPU — `nvidia-ml-py` only covers NVIDIA |
| Media bar never appears | Play something in Spotify/YouTube/etc. first; media info requires `winrt-*` packages and an interactive session (don't run the server as SYSTEM/service) |
| No weather chip | Check `weather.latitude/longitude` in config.json; the chip also hides itself if the last successful fetch is >1h old (offline) |
| Kiosk opens on the wrong monitor | Set `kiosk.window_x/window_y` to the Y70's coordinates — `scripts\install_task.ps1` prints every monitor's position |
| Something crashed | Look in `logs\server.log`, `logs\server.err.log`, and `logs\watchdog.log` |
| Screen shows "UPLINK LOST — RECONNECTING" | The server died; the watchdog restarts it within ~15s and the page reconnects itself |

### Trying it without any of that

```
python app.py --mock
```
then open http://127.0.0.1:5050/ — simulated telemetry sweeps
nominal → warning → critical every 2 minutes so you can watch the shield
drain, the HUD shift color, and the alert banners fire.

Useful dev extras:
- `?dev=1` on the URL enables orbit controls (drag to spin the camera;
  production locks the camera so touches can't fling it)
- `/stats` returns the latest snapshot as plain JSON
- DevTools device emulation at **1100×3840** previews the exact Y70 layout;
  a normal landscape window falls back to a side-by-side dev layout

## Tuning

- **Model framing** — `static/js/scene/chief.js` (`cameraZ`, `targetY`)
- **Background/lighting** — `static/js/scene/environment.js` (HDR intensities)
- **Bloom / depth of field** — `static/js/scene/effects.js`
- **Colors & typography** — CSS variables at the top of `static/style.css`
- **Swap the backdrop** — drop any `.hdr` from [Poly Haven](https://polyhaven.com/hdris)
  into `static/assets/` and update the path in `environment.js`

## Credits

Master Chief model & textures: "Halo Infinite Master Chief Remastered"
(bundled in `static/halo-infinite-master-chief-remastered/`).
HDRI: Poly Haven. Font: Exo 2 (vendored).
