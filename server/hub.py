"""WebSocket hub: client registry, thread-safe broadcast, and a rolling
history of recent snapshots so a freshly (re)connected display can backfill
its sparklines instantly."""

import asyncio
import json
from collections import deque


class Hub:
    def __init__(self, history_size: int):
        self._clients: set = set()
        self._lock = asyncio.Lock()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.history: deque = deque(maxlen=history_size)
        self.latest: dict | None = None
        self.latest_media: dict | None = None
        self.latest_weather: dict | None = None
        self.hello: dict = {"type": "hello"}

    # -- called from the asyncio side -------------------------------------

    async def register(self, websocket) -> None:
        async with self._lock:
            self._clients.add(websocket)
        await websocket.send_text(json.dumps(self.hello))
        await websocket.send_text(json.dumps({"type": "history", "samples": list(self.history)}))
        if self.latest_media is not None:
            await websocket.send_text(json.dumps(self.latest_media))
        if self.latest_weather is not None:
            await websocket.send_text(json.dumps(self.latest_weather))

    async def unregister(self, websocket) -> None:
        async with self._lock:
            self._clients.discard(websocket)

    async def broadcast(self, message: dict) -> None:
        if message["type"] == "media":
            self.latest_media = message
        elif message["type"] == "weather":
            self.latest_weather = message
        text = json.dumps(message)
        async with self._lock:
            clients = list(self._clients)
        for ws in clients:
            try:
                await ws.send_text(text)
            except Exception:
                await self.unregister(ws)

    # -- called from the sensor thread ------------------------------------

    def publish_stats(self, snap: dict) -> None:
        self.latest = snap
        self.history.append(snap)
        if self.loop is not None and not self.loop.is_closed():
            asyncio.run_coroutine_threadsafe(self.broadcast(snap), self.loop)
