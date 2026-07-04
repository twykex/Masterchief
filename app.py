"""UNSC System Monitor — FastAPI entrypoint.

Serves the MJOLNIR HUD frontend, streams live telemetry over /ws, and hosts
the media/weather background tasks. Run `python app.py --mock` for simulated
data on any machine."""

import asyncio
import contextlib
import sys
import urllib.request
import webbrowser

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from server.config import PROJECT_ROOT, load_config
from server.hub import Hub
from server.media import media_task
from server.sensors import SensorService
from server.weather import weather_task

config = load_config()
hub = Hub(history_size=int(config["sensors"]["history_size"]))
sensors = SensorService(config, hub)


@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    hub.loop = asyncio.get_running_loop()
    sensors.start()
    hub.hello = {
        "type": "hello",
        "cpu_name": sensors.cpu_name,
        "gpu_name": sensors.gpu_name,
        "cores": sensors.cores,
        "ram_total_gb": sensors.ram_total_gb,
        "tier": sensors.tier,
        "thresholds": config["thresholds"],
        "display": config["display"],
    }
    def _log_crash(name):
        def cb(task):
            if not task.cancelled() and task.exception() is not None:
                print(f"[{name}] background task died: {task.exception()!r}", flush=True)
        return cb

    tasks = []
    if config["media"]["enabled"]:
        task = asyncio.create_task(media_task(hub, config))
        task.add_done_callback(_log_crash("media"))
        tasks.append(task)
    if config["weather"]["enabled"]:
        task = asyncio.create_task(weather_task(hub, config))
        task.add_done_callback(_log_crash("weather"))
        tasks.append(task)
    yield
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    sensors.stop()


app = FastAPI(lifespan=lifespan)
app.mount("/static", StaticFiles(directory=PROJECT_ROOT / "static"), name="static")


@app.get("/")
async def index():
    return FileResponse(PROJECT_ROOT / "templates" / "index.html")


@app.get("/healthz")
async def healthz():
    return {"ok": True, "tier": sensors.tier}


@app.get("/stats")
async def stats():
    return JSONResponse(hub.latest or {})


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    await hub.register(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive; client sends nothing meaningful
    except WebSocketDisconnect:
        pass
    finally:
        await hub.unregister(websocket)


def _already_running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/healthz", timeout=1):
            return True
    except Exception:
        return False


if __name__ == "__main__":
    port = int(config["server"]["port"])
    if _already_running(port):
        print(f"Another instance is already serving on port {port}; exiting.")
        sys.exit(0)
    if config.get("dev"):
        webbrowser.open_new(f"http://127.0.0.1:{port}/")
    print(f"\n>> UNSC SYSTEM MONITOR — http://127.0.0.1:{port}/  (Ctrl+C to stop)\n")
    uvicorn.run(app, host=config["server"]["host"], port=port, log_level="warning")
