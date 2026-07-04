"""Now-playing media via Windows SMTC (System Media Transport Controls).

Only works in an interactive user session (fails under SYSTEM/service —
which is why the kiosk scheduled task runs as the logged-in user). Any
import or runtime failure disables the feature gracefully."""

import asyncio
import base64

POLL_SECONDS_DEFAULT = 2.0
POSITION_PUSH_SECONDS = 5.0

_IDLE = {"type": "media", "playing": False}


async def media_task(hub, config: dict) -> None:
    try:
        # maintained per-namespace packages (winrt-*)
        from winrt.windows.media.control import (
            GlobalSystemMediaTransportControlsSessionManager as SessionManager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
        )
        from winrt.windows.storage.streams import Buffer, DataReader, InputStreamOptions
    except Exception:
        try:
            # deprecated monolithic fallback
            from winsdk.windows.media.control import (
                GlobalSystemMediaTransportControlsSessionManager as SessionManager,
                GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
            )
            from winsdk.windows.storage.streams import Buffer, DataReader, InputStreamOptions
        except Exception as exc:
            print(f"[media] winrt/winsdk unavailable ({exc.__class__.__name__}); media bar disabled")
            await hub.broadcast({**_IDLE, "available": False})
            return

    poll = float(config["media"].get("poll_seconds", POLL_SECONDS_DEFAULT))
    thumb_cache_key = None
    thumb_cache_data = None
    last_key = None
    last_position_push = 0.0

    async def read_thumbnail(props) -> str | None:
        nonlocal thumb_cache_key, thumb_cache_data
        key = (props.title, props.artist)
        if key == thumb_cache_key:
            return thumb_cache_data
        thumb_cache_key, thumb_cache_data = key, None
        if props.thumbnail is None:
            return None
        stream = await props.thumbnail.open_read_async()
        size = stream.size
        if not size or size > 4_000_000:
            return None
        buffer = Buffer(size)
        await stream.read_async(buffer, size, InputStreamOptions.READ_AHEAD)
        reader = DataReader.from_buffer(buffer)
        raw = bytes(reader.read_bytes(buffer.length))
        mime = "image/png" if raw[:4] == b"\x89PNG" else "image/jpeg"
        thumb_cache_data = f"data:{mime};base64,{base64.b64encode(raw).decode()}"
        return thumb_cache_data

    print("[media] SMTC polling online")
    while True:
        try:
            manager = await SessionManager.request_async()
            session = manager.get_current_session()
            if session is None:
                if last_key is not None:
                    last_key = None
                    await hub.broadcast(dict(_IDLE))
                await asyncio.sleep(poll)
                continue

            props = await session.try_get_media_properties_async()
            playback = session.get_playback_info()
            timeline = session.get_timeline_properties()
            playing = playback.playback_status == PlaybackStatus.PLAYING
            position_s = timeline.position.total_seconds() if timeline.position else 0
            duration_s = timeline.end_time.total_seconds() if timeline.end_time else 0

            key = (props.title, props.artist, playing)
            now = asyncio.get_running_loop().time()
            if key != last_key or (playing and now - last_position_push >= POSITION_PUSH_SECONDS):
                last_key = key
                last_position_push = now
                thumb = None
                try:
                    thumb = await read_thumbnail(props)
                except Exception:
                    pass
                await hub.broadcast({
                    "type": "media",
                    "playing": playing,
                    "title": props.title or "",
                    "artist": props.artist or "",
                    "album": props.album_title or "",
                    "position_s": round(position_s),
                    "duration_s": round(duration_s),
                    "thumb": thumb,
                })
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"[media] poll error: {exc}")
        await asyncio.sleep(poll)
